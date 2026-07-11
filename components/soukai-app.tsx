"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { FileText, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SmartPromptBox } from "@/components/smart-prompt-box"
import {
  ACTIVE_PERSONA_IDS,
  loadPersonas,
  makeId,
  savePersona,
  type Attachment,
  type MarketItem,
  type Persona,
} from "@/lib/soukai-store"
import { formatPrice, parsePrice, round2 } from "@/lib/price-parser"
import { computeMatchScore, scoreColorClass } from "@/lib/match-score"
import { isNonCompliant } from "@/lib/ethical-filter"

const COMPLIANCE_WARNING =
  "Notice: Certain items in your submission do not comply with SoukAI permissible exchange protocols and were excluded from matchmaking."

type MatchItem = {
  key: string
  otherName: string
  rawText: string
  attachments: Attachment[]
  optimalPrice: number
  gain: number
  score: number
}

// Bundling rule: if attachments exist, the whole entry is ONE locked bundle
// anchored to those files. Otherwise split each non-empty text line into a
// standalone market item.
//
// Every candidate item is screened INDEPENDENTLY against the ethical blacklist.
// Compliant (halal) items are kept; non-compliant items are stripped out and
// never reach the marketplace pool. `excluded` reports how many were removed so
// the UI can surface the compliance warning.
function buildItems(
  text: string,
  attachments: Attachment[],
): { items: MarketItem[]; excluded: number } {
  const candidates: MarketItem[] =
    attachments.length > 0
      ? [{ id: makeId("item"), text: text.trim(), attachments }]
      : text
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => ({ id: makeId("item"), text: line, attachments: [] }))

  const items: MarketItem[] = []
  let excluded = 0
  for (const item of candidates) {
    if (isNonCompliant(item.text)) {
      excluded += 1
      continue
    }
    items.push(item)
  }
  return { items, excluded }
}

// Sorting priority:
//   1. Attachment-backed cards (PNG/PDF) float to the absolute top.
//   2. Within each tier, highest Match Score first.
//   3. Then highest Gain Created surplus.
function sortMatches(a: MatchItem, b: MatchItem): number {
  const aHas = a.attachments.length > 0 ? 1 : 0
  const bHas = b.attachments.length > 0 ? 1 : 0
  if (aHas !== bHas) return bHas - aHas
  if (b.score !== a.score) return b.score - a.score
  return b.gain - a.gain
}

export default function SoukAiApp() {
  const [personas, setPersonas] = useState<Record<string, Persona>>({})
  const [activeId, setActiveId] = useState<string>(ACTIVE_PERSONA_IDS[0])
  const [displayName, setDisplayName] = useState("")
  const [modalPrice, setModalPrice] = useState<number | null>(null)
  const [supplyWarning, setSupplyWarning] = useState(false)
  const [demandWarning, setDemandWarning] = useState(false)

  useEffect(() => {
    const all = loadPersonas()
    setPersonas(all)
    setDisplayName(all[ACTIVE_PERSONA_IDS[0]]?.displayName ?? "")
  }, [])

  const switchPersona = useCallback((id: string) => {
    const all = loadPersonas()
    setPersonas(all)
    setActiveId(id)
    setDisplayName(all[id]?.displayName ?? "")
  }, [])

  const active = personas[activeId]

  const persist = useCallback((next: Persona) => {
    const all = savePersona(next)
    setPersonas(all)
  }, [])

  const handleSaveName = useCallback(() => {
    if (!active) return
    persist({ ...active, displayName: displayName.trim() || active.displayName })
  }, [active, displayName, persist])

  const submitSupply = useCallback(
    (text: string, attachments: Attachment[]) => {
      if (!active) return
      persist({
        ...active,
        supplyItems: [...active.supplyItems, ...buildItems(text, attachments)],
      })
    },
    [active, persist],
  )

  const submitDemand = useCallback(
    (text: string, attachments: Attachment[]) => {
      if (!active) return
      persist({
        ...active,
        demandItems: [...active.demandItems, ...buildItems(text, attachments)],
      })
    },
    [active, persist],
  )

  const removeItem = useCallback(
    (kind: "supply" | "demand", itemId: string) => {
      if (!active) return
      if (kind === "supply") {
        persist({
          ...active,
          supplyItems: active.supplyItems.filter((i) => i.id !== itemId),
        })
      } else {
        persist({
          ...active,
          demandItems: active.demandItems.filter((i) => i.id !== itemId),
        })
      }
    },
    [active, persist],
  )

  // Matching engine (item-by-item across every other persona).
  const { demandsMatchingSupply, suppliesMatchingDemand } = useMemo(() => {
    const demandsMatchingSupply: MatchItem[] = []
    const suppliesMatchingDemand: MatchItem[] = []
    const me = personas[activeId]
    if (!me) return { demandsMatchingSupply, suppliesMatchingDemand }

    for (const other of Object.values(personas)) {
      if (other.id === me.id) continue

      // I am the SELLER: other people's demands my supply can satisfy.
      for (const mine of me.supplyItems) {
        const myMin = parsePrice(mine.text)
        if (myMin == null) continue
        for (const theirs of other.demandItems) {
          const theirMax = parsePrice(theirs.text)
          if (theirMax == null || theirMax < myMin) continue
          const optimalPrice = round2((theirMax + myMin) / 2)
          demandsMatchingSupply.push({
            key: `${mine.id}->${theirs.id}`,
            otherName: other.displayName,
            rawText: theirs.text,
            attachments: theirs.attachments,
            optimalPrice,
            gain: round2(optimalPrice - myMin),
            score: computeMatchScore(mine.text, theirs.text),
          })
        }
      }

      // I am the BUYER: other people's supplies my demand can afford.
      for (const mine of me.demandItems) {
        const myMax = parsePrice(mine.text)
        if (myMax == null) continue
        for (const theirs of other.supplyItems) {
          const theirMin = parsePrice(theirs.text)
          if (theirMin == null || myMax < theirMin) continue
          const optimalPrice = round2((myMax + theirMin) / 2)
          suppliesMatchingDemand.push({
            key: `${mine.id}<-${theirs.id}`,
            otherName: other.displayName,
            rawText: theirs.text,
            attachments: theirs.attachments,
            optimalPrice,
            gain: round2(myMax - optimalPrice),
            score: computeMatchScore(theirs.text, mine.text),
          })
        }
      }
    }

    demandsMatchingSupply.sort(sortMatches)
    suppliesMatchingDemand.sort(sortMatches)
    return { demandsMatchingSupply, suppliesMatchingDemand }
  }, [personas, activeId])

  if (!active) return null

  // Strict gate: no cards render until the active persona has submitted at
  // least one supply or demand item.
  const hasInventory =
    active.supplyItems.length > 0 || active.demandItems.length > 0

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto max-w-5xl px-6 py-5">
          <h1 className="text-2xl font-bold tracking-tight">SoukAI</h1>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        {/* Persona switcher */}
        <div className="mb-6">
          <label htmlFor="persona-switch" className="mb-2 block text-sm font-medium">
            Switch Active Persona
          </label>
          <select
            id="persona-switch"
            value={activeId}
            onChange={(e) => switchPersona(e.target.value)}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm md:w-64"
          >
            {ACTIVE_PERSONA_IDS.map((id) => (
              <option key={id} value={id}>
                {personas[id]?.displayName ?? id}
              </option>
            ))}
          </select>
        </div>

        {/* Profile editor */}
        <section className="grid gap-6 rounded-lg border border-border bg-card p-5">
          <div>
            <label htmlFor="displayName" className="mb-2 block text-sm font-medium">
              Display Name
            </label>
            <div className="flex gap-2">
              <input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <Button onClick={handleSaveName} variant="secondary" className="shrink-0">
                Save
              </Button>
            </div>
          </div>

          <SmartPromptBox
            label="Supply"
            hint="Describe what you're offering and the MINIMUM price you'll accept. Attach a PNG or PDF to lock the entry as a single bundle, or add one line per item."
            placeholder="e.g. Type: Mechanical Keyboard | Brand: Keychron | Color: Carbon Gray | Price: £80 | Qty: 1"
            actionLabel="Submit Supply Item"
            onSubmit={submitSupply}
          />
          <ItemList
            items={active.supplyItems}
            onRemove={(id) => removeItem("supply", id)}
          />

          <SmartPromptBox
            label="Demand"
            hint="Describe what you want and the MAXIMUM price you'll pay. Add one line per requirement."
            placeholder="e.g. Type: Python Coding & Architecture Mentorship | Max Price: £75/hour | Qty: 4 hours"
            actionLabel="Submit Demand Item"
            onSubmit={submitDemand}
            textOnly
          />
          <ItemList
            items={active.demandItems}
            onRemove={(id) => removeItem("demand", id)}
          />
        </section>

        {/* Matches */}
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-bold">Matches for You</h2>
          {hasInventory ? (
            <div className="grid gap-6 md:grid-cols-2">
              <MatchList
                title="Demands Matching Your Supply"
                items={demandsMatchingSupply}
                onExecute={(p) => setModalPrice(p)}
              />
              <MatchList
                title="Supplies Matching Your Demand"
                items={suppliesMatchingDemand}
                onExecute={(p) => setModalPrice(p)}
              />
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-border px-6 py-16 text-center text-sm leading-relaxed text-muted-foreground text-pretty">
              Awaiting your input. Submit a supply or demand item above to initialize
              real-time algorithmic matching.
            </p>
          )}
        </section>
      </main>

      {modalPrice != null && (
        <TransactionModal price={modalPrice} onClose={() => setModalPrice(null)} />
      )}
    </div>
  )
}

function ItemList({
  items,
  onRemove,
}: {
  items: MarketItem[]
  onRemove: (id: string) => void
}) {
  if (items.length === 0) return null
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-start gap-3 rounded-md border border-border bg-background px-3 py-2 text-sm"
        >
          {item.attachments[0]?.kind === "image" && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={item.attachments[0].src || "/placeholder.svg"}
              alt={item.attachments[0].name}
              className="h-10 w-10 shrink-0 rounded object-cover"
            />
          )}
          {item.attachments[0]?.kind === "pdf" && (
            <span className="mt-0.5 flex shrink-0 items-center gap-1 rounded bg-card px-2 py-1 text-xs">
              <FileText className="h-3.5 w-3.5" />
              {item.attachments[0].name}
            </span>
          )}
          <span className="flex-1 leading-relaxed text-pretty">{item.text}</span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label="Remove item"
            className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </li>
      ))}
    </ul>
  )
}

function MatchList({
  title,
  items,
  onExecute,
}: {
  title: string
  items: MatchItem[]
  onExecute: (price: number) => void
}) {
  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-muted-foreground">{title}</h3>
      <div className="grid gap-3">
        {items.length === 0 && (
          <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
            No matches yet.
          </p>
        )}
        {items.map((item) => (
          <article
            key={item.key}
            className="grid gap-3 rounded-lg border border-border bg-card p-4"
          >
            <div>
              <p className="font-semibold">{item.otherName}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground text-pretty">
                {item.rawText}
              </p>
            </div>

            {/* Attachment rendering: image preview or PDF chip. */}
            {item.attachments.map((att) =>
              att.kind === "image" ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={att.id}
                  src={att.src || "/placeholder.svg"}
                  alt={att.name}
                  className="max-h-44 w-full rounded-md border border-border object-cover"
                />
              ) : (
                <a
                  key={att.id}
                  href={att.src}
                  download={att.name}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 self-start rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
                >
                  <FileText className="h-4 w-4" />
                  {att.name}
                </a>
              ),
            )}

            <p className={`text-sm font-semibold ${scoreColorClass(item.score)}`}>
              Match Score: {item.score}%
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex rounded-md bg-primary px-2.5 py-1 text-sm font-bold text-primary-foreground">
                AI Optimal Price: £{formatPrice(item.optimalPrice)}
              </span>
            </div>
            <p className="text-sm font-medium text-emerald-700">
              Gain Created: You get £{formatPrice(Math.max(0, item.gain))} extra value!
            </p>
            <Button
              onClick={() => onExecute(item.optimalPrice)}
              className="w-full bg-emerald-700 font-semibold text-white hover:bg-emerald-800"
            >
              EXECUTE TRANSACTION
            </Button>
          </article>
        ))}
      </div>
    </div>
  )
}

function TransactionModal({
  price,
  onClose,
}: {
  price: number
  onClose: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-xl font-bold">Transaction Finalized!</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Deal legally locked at the optimal price of £{formatPrice(price)}. Stated
          boundaries met. No discussion needed.
        </p>
        <Button onClick={onClose} className="mt-6 w-full font-semibold">
          Close
        </Button>
      </div>
    </div>
  )
}

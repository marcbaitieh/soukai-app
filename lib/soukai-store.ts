// LocalStorage-backed store for SoukAI personas.

export type Attachment = {
  id: string
  name: string
  kind: "image" | "pdf"
  // Either a base64 data URL (user uploads) or a public path (seed data).
  // Works directly as an <img src> or download href.
  src: string
}

export type MarketItem = {
  id: string
  text: string // free-text spec, contains the price phrasing
  attachments: Attachment[]
}

export type Persona = {
  id: string
  displayName: string
  supplyItems: MarketItem[] // things offered (each carries a MINIMUM price)
  demandItems: MarketItem[] // things wanted (each carries a MAXIMUM price)
}

const STORAGE_KEY = "soukai:personas:v3"

// Personas that can be actively controlled via the switcher.
export const ACTIVE_PERSONA_IDS = ["userA", "userB"] as const

let idCounter = 0
export function makeId(prefix = "item"): string {
  idCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`
}

function textItem(id: string, text: string): MarketItem {
  return { id, text, attachments: [] }
}

const SEED: Record<string, Persona> = {
  // Active personas start EMPTY. Matches only appear after the user submits an
  // item, which is then evaluated against the background seed pool below.
  userA: {
    id: "userA",
    displayName: "User A",
    supplyItems: [],
    demandItems: [],
  },
  userB: {
    id: "userB",
    displayName: "User B",
    supplyItems: [],
    demandItems: [],
  },
  // Nadia: physical electronics supply backed by a mock PNG image.
  nadia: {
    id: "nadia",
    displayName: "Nadia",
    supplyItems: [
      {
        id: "seed-nadia-s1",
        text: "Type: Mechanical Keyboard | Brand: Keychron | Color: Carbon Gray | Price: £80 | Qty: 1 | Purchased: 2025 | Weight: 900g | Defects: None",
        attachments: [
          {
            id: "seed-nadia-att1",
            name: "keychron-keyboard.png",
            kind: "image",
            src: "/images/keychron-keyboard.png",
          },
        ],
      },
    ],
    demandItems: [
      textItem(
        "seed-nadia-d1",
        "Type: Mechanical Keyboard | Brand: Keychron | Color: Carbon Gray | Max Price: £110 | Qty: 1",
      ),
    ],
  },
  // Omar: digital / intangible service listing (text only).
  omar: {
    id: "omar",
    displayName: "Omar",
    supplyItems: [
      textItem(
        "seed-omar-s1",
        "Type: Python Coding & Architecture Mentorship | Price: £50/hour | Qty: 4 hours | Brand/Color/Weight: N/A | Defects: None",
      ),
    ],
    demandItems: [
      textItem(
        "seed-omar-d1",
        "Type: Python Coding & Architecture Mentorship | Max Price: £75/hour | Qty: 4 hours",
      ),
    ],
  },
  // Priya: high-value multi-item bundle asset backed by a mock PDF document.
  priya: {
    id: "priya",
    displayName: "Priya",
    supplyItems: [
      {
        id: "seed-priya-s1",
        text: "Type: Freelance Photography Starter Kit Bundle (Includes 1 Sony Alpha Camera Body, 1 50mm Prime Lens, 1 Vintage Leather Strap) | Price: £900 total | Condition: Light scratches on camera base | Year: 2024",
        attachments: [
          {
            id: "seed-priya-att1",
            name: "photography-bundle-spec.pdf",
            kind: "pdf",
            src: "/docs/photography-bundle-spec.pdf",
          },
        ],
      },
    ],
    demandItems: [
      textItem(
        "seed-priya-d1",
        "Type: Freelance Photography Starter Kit Bundle (Sony Alpha Body, 50mm Prime Lens, Leather Strap) | Max Price: £1200 total | Year: 2024",
      ),
    ],
  },
}

export function loadPersonas(): Record<string, Persona> {
  if (typeof window === "undefined") return structuredClone(SEED)
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED))
      return structuredClone(SEED)
    }
    const parsed = JSON.parse(raw) as Record<string, Persona>
    // Ensure seed users always exist, but let stored copies win.
    return { ...structuredClone(SEED), ...parsed }
  } catch {
    return structuredClone(SEED)
  }
}

export function savePersona(persona: Persona): Record<string, Persona> {
  const all = loadPersonas()
  all[persona.id] = persona
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  }
  return all
}

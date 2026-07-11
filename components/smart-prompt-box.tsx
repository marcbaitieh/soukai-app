"use client"

import { useCallback, useRef, useState } from "react"
import { Paperclip, X, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { type Attachment, makeId } from "@/lib/soukai-store"

const ACCEPTED = ["image/png", "image/jpeg", "application/pdf"]

function fileToAttachment(file: File): Promise<Attachment | null> {
  return new Promise((resolve) => {
    if (!ACCEPTED.includes(file.type)) {
      resolve(null)
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      resolve({
        id: makeId("att"),
        name: file.name,
        kind: file.type === "application/pdf" ? "pdf" : "image",
        src: String(reader.result), // base64 data URL
      })
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

export function SmartPromptBox({
  label,
  hint,
  placeholder,
  actionLabel,
  onSubmit,
  textOnly = false,
}: {
  label: string
  hint: string
  placeholder: string
  actionLabel: string
  onSubmit: (text: string, attachments: Attachment[]) => void
  textOnly?: boolean
}) {
  const [text, setText] = useState("")
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const addFiles = useCallback(async (files: FileList | null) => {
    if (!files) return
    const results = await Promise.all(Array.from(files).map(fileToAttachment))
    const valid = results.filter((a): a is Attachment => a !== null)
    if (valid.length) setAttachments((prev) => [...prev, ...valid])
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragging(false)
      void addFiles(e.dataTransfer.files)
    },
    [addFiles],
  )

  const removeAttachment = (id: string) =>
    setAttachments((prev) => prev.filter((a) => a.id !== id))

  const canSubmit = textOnly
    ? text.trim().length > 0
    : text.trim().length > 0 || attachments.length > 0

  const submit = () => {
    if (!canSubmit) return
    // In text-only mode, never pass attachments along.
    onSubmit(text, textOnly ? [] : attachments)
    setText("")
    setAttachments([])
  }

  return (
    <div>
      <p className="mb-1 text-sm font-medium">{label}</p>
      <p className="mb-2 text-xs leading-relaxed text-muted-foreground">{hint}</p>

      <div
        onDragOver={
          textOnly
            ? undefined
            : (e) => {
                e.preventDefault()
                setDragging(true)
              }
        }
        onDragLeave={textOnly ? undefined : () => setDragging(false)}
        onDrop={textOnly ? undefined : handleDrop}
        className={`rounded-2xl border bg-background p-2 transition-colors ${
          dragging
            ? "border-primary bg-accent ring-2 ring-primary/30"
            : "border-input"
        }`}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="w-full resize-y bg-transparent px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
        />

        {!textOnly && attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-2 pb-2 pt-1">
            {attachments.map((att) =>
              att.kind === "image" ? (
                <div
                  key={att.id}
                  className="relative h-16 w-16 overflow-hidden rounded-lg border border-border"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.src || "/placeholder.svg"}
                    alt={att.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-foreground/80 text-background"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ) : (
                <div
                  key={att.id}
                  className="flex items-center gap-2 rounded-lg border border-border bg-card py-1.5 pl-2 pr-1.5"
                >
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="max-w-[10rem] truncate text-xs font-medium">
                    {att.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="flex h-4 w-4 items-center justify-center rounded-full bg-foreground/80 text-background"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ),
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 px-1 pb-1 pt-1">
          {textOnly ? (
            <span />
          ) : (
            <>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                aria-label="Attach files"
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Paperclip className="h-5 w-5" />
              </button>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                className="hidden"
                onChange={(e) => {
                  void addFiles(e.target.files)
                  e.target.value = ""
                }}
              />
            </>
          )}
          <Button
            onClick={submit}
            disabled={!canSubmit}
            className="rounded-full bg-foreground font-semibold text-background hover:bg-foreground/90"
          >
            {actionLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

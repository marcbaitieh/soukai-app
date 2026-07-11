// Flexible natural-language price parser.
// Scans a free-text string and normalizes the first price it finds into a
// standard decimal number of pounds (e.g. "50 cents" -> 0.50, "1USD" -> 1.00).

export function parsePrice(input: string): number | null {
  if (!input) return null
  const text = input.toLowerCase()

  // 1. Cents / pence / ¢  ->  value / 100
  const centsMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:cents?|pence|¢)/)
  if (centsMatch) {
    return round2(Number.parseFloat(centsMatch[1]) / 100)
  }

  // 2. Explicit currency (symbol prefix OR unit suffix)
  const currencyMatch = text.match(
    /(?:£|\$|€)\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:usd|gbp|eur|dollars?|pounds?|£|\$|€)/,
  )
  if (currencyMatch) {
    const value = currencyMatch[1] ?? currencyMatch[2]
    return round2(Number.parseFloat(value))
  }

  // 3. Raw number fallback (e.g. "2", "1.20 per bar")
  const rawMatch = text.match(/(\d+(?:\.\d+)?)/)
  if (rawMatch) {
    return round2(Number.parseFloat(rawMatch[1]))
  }

  return null
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function formatPrice(n: number): string {
  return n.toFixed(2)
}

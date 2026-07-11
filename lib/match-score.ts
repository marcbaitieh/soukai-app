// Lightweight text-similarity scorer for SoukAI match quality.
// Produces a 0-100 "Match Score" between a supply text block and a demand
// text block. 60% of the weight goes to how well the core product/service
// type overlaps, and 40% to broader descriptive keyword overlap.

// Common filler words plus price/direction noise that should not count as
// meaningful product keywords.
const STOP_WORDS = new Set([
  // articles / prepositions / conjunctions
  "a", "an", "the", "to", "for", "of", "and", "or", "at", "in", "on", "with",
  "my", "i", "you", "is", "are", "be", "will", "can", "each", "per", "up",
  // trading direction verbs
  "selling", "sell", "supplying", "supply", "offering", "offer",
  "buying", "buy", "looking", "want", "wanting", "need", "needing", "seeking",
  // price nouns / bounds
  "price", "prices", "minimum", "maximum", "min", "max", "budget", "lowest",
  "cheapest", "accept", "pay", "paying", "cost", "costs", "value",
  // currency units
  "cents", "cent", "pence", "usd", "gbp", "eur", "dollar", "dollars",
  "pound", "pounds", "euro", "euros",
])

// A token is meaningful if it is not a stop word, not purely numeric, and not
// a bare currency symbol.
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .filter((w) => !STOP_WORDS.has(w))
    .filter((w) => !/^\d+(?:\.\d+)?$/.test(w))
}

// Two tokens match on an exact hit, or a partial (prefix) hit for stems of
// length >= 3 (e.g. "bar" <-> "bars").
function tokensMatch(a: string, b: string): boolean {
  if (a === b) return true
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) {
    return true
  }
  return false
}

export function computeMatchScore(supplyText: string, demandText: string): number {
  const supplyTokens = Array.from(new Set(tokenize(supplyText)))
  const demandTokens = Array.from(new Set(tokenize(demandText)))
  if (supplyTokens.length === 0 || demandTokens.length === 0) return 0

  // Count demand keywords that find a match in the supply keywords.
  let overlap = 0
  for (const dt of demandTokens) {
    if (supplyTokens.some((st) => tokensMatch(st, dt))) overlap += 1
  }

  // Type score: how much of the smaller (core) keyword set is covered.
  const typeScore = overlap / Math.min(supplyTokens.length, demandTokens.length)
  // Descriptive score: overlap across the broader combined set.
  const descriptiveScore = overlap / Math.max(supplyTokens.length, demandTokens.length)

  const score = 60 * typeScore + 40 * descriptiveScore
  return Math.max(0, Math.min(100, Math.round(score)))
}

// Tailwind text-color class for a score, keeping the minimalist dark look.
export function scoreColorClass(score: number): string {
  if (score >= 80) return "text-emerald-500"
  if (score >= 50) return "text-amber-500"
  return "text-muted-foreground"
}

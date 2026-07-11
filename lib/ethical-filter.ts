// Ethical compliance filter for SoukAI permissible exchange protocols.
// Each submitted item is screened independently against this blacklist.
// Categories: alcohol, pork, gambling/casinos, interest-bearing loans (usury),
// adult entertainment, and illicit substances.

const BLACKLIST: string[] = [
  // Alcohol
  "alcohol",
  "alcoholic",
  "beer",
  "wine",
  "whiskey",
  "whisky",
  "vodka",
  "rum",
  "tequila",
  "gin",
  "brandy",
  "champagne",
  "liquor",
  "spirits",
  "cocktail",
  "cognac",
  "bourbon",
  // Pork
  "pork",
  "bacon",
  "ham",
  "pig",
  "swine",
  "lard",
  "prosciutto",
  "pepperoni",
  // Gambling / casinos
  "gambling",
  "gamble",
  "casino",
  "casinos",
  "betting",
  "wager",
  "wagers",
  "poker",
  "roulette",
  "blackjack",
  "lottery",
  "slot machine",
  "slot machines",
  "sportsbook",
  // Interest-bearing loans / usury
  "usury",
  "interest-bearing",
  "interest bearing",
  "payday loan",
  "payday loans",
  "riba",
  "loan shark",
  "high-interest",
  "high interest",
  // Adult entertainment
  "adult entertainment",
  "pornography",
  "porn",
  "escort",
  "escorts",
  "strip club",
  "strip clubs",
  "stripper",
  "nsfw",
  "xxx",
  // Illicit substances
  "cocaine",
  "heroin",
  "methamphetamine",
  "meth",
  "marijuana",
  "cannabis",
  "weed",
  "narcotics",
  "narcotic",
  "opium",
  "ecstasy",
  "lsd",
  "illicit drugs",
  "illegal drugs",
]

// Returns true when the given text violates the permissible exchange protocol.
export function isNonCompliant(text: string): boolean {
  const haystack = text.toLowerCase()
  return BLACKLIST.some((term) => {
    // Multi-word terms: plain substring match.
    if (term.includes(" ") || term.includes("-")) {
      return haystack.includes(term)
    }
    // Single words: whole-word match to avoid false positives
    // (e.g. "hammer" should not trip on "ham").
    const re = new RegExp(`\\b${term}\\b`, "i")
    return re.test(haystack)
  })
}

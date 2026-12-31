export type Destination = { label: string; path: string; terms: string }
function words(s: string) {
  return s
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .split(/[^\p{Letter}\d]+/u)
    .filter(Boolean)
}

// Match words in any order, including the location of a tool. Prefer a
// label over an alias. Ignore articles when describing a task in a sentence.
export function matches<T extends Destination>(all: T[], query: string) {
  if (!query.trim()) return all
  const parts = words(query)
  const input =
    parts.length > 1 ? parts.filter(w => !['a', 'an', 'the', 'to', 'on', 'my'].includes(w)) : parts
  if (!input.length) return []
  return all
    .map(item => {
      const label = words(item.label)
      const hints = words(item.terms)
      const path = words(item.path)
      let score = 0
      for (const word of input) {
        if (label.includes(word)) score += 10
        else if (label.some(w => w.startsWith(word))) score += 7
        else if (hints.some(w => w.startsWith(word))) score += 5
        else if (path.some(w => w.startsWith(word))) score += 3
        else if (word.length > 2 && [...label, ...hints].some(w => w.includes(word))) score += 1
        else return null
      }
      if (label.join(' ') === input.join(' ')) score += 25
      return { item, score }
    })
    .filter(r => r !== null)
    .sort((a, b) => b.score - a.score)
    .map(r => r.item)
}

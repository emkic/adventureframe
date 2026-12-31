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
    parts.length > 1 ? parts.filter(w => !['a', 'an', 'the', 'to', 'on', 'my', 'by'].includes(w)) : parts
  if (!input.length) return []
  const phrase = input.join(' ')
  return all
    .map(item => {
      const label = words(item.label)
      const hints = words(item.terms)
      const path = words(item.path)
      let score = 0
      for (const word of input) {
        const singular = word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word
        if (label.includes(word)) score += 10
        else if (label.includes(singular)) score += 9
        else if (label.some(w => w.startsWith(word))) score += 7
        else if (hints.some(w => w.startsWith(word) || w === singular)) score += 5
        else if (path.some(w => w.startsWith(word))) score += 3
        else if (word.length > 2 && [...label, ...hints].some(w => w.includes(word))) score += 1
        else return null
      }
      // A printed control name such as Ruler or Audio beats a passing
      // mention of the same word in a different tool's description.
      if (label.join(' ') === phrase) score += 25
      else if (words(item.path.slice(item.path.lastIndexOf('›') + 1)).join(' ') === phrase) score += 5
      return { item, score }
    })
    .filter(r => r !== null)
    .sort((a, b) => b.score - a.score)
    .map(r => r.item)
}

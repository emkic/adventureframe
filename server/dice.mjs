// Shared by the browser for offline play and by the relay for public rolls.
// Dice notation is parsed with a small, bounded grammar. No code evaluation.
export function throwDie(sides) {
  if (!Number.isInteger(sides) || sides < 2 || sides > 10000) throw Error('Use dice with 2–10,000 sides.')
  const max = Math.floor(4294967296 / sides) * sides
  const a = new Uint32Array(1)
  do {
    crypto.getRandomValues(a)
  } while (a[0] >= max)
  return (a[0] % sides) + 1
}

export function rollDice(expression, random = throwDie) {
  const formula = String(expression).toLowerCase().replace(/\s/g, '').replace(/d%/g, 'd100')
  if (
    !formula ||
    formula.length > 90 ||
    !/^[+-]?(?:\d*d\d+(?:k[hl]\d+)?|\d+)(?:[+-](?:\d*d\d+(?:k[hl]\d+)?|\d+))*$/.test(formula)
  ) {
    throw Error('Try a roll like 2d6+3, d20 or 4d6kh3.')
  }
  let total = 0,
    count = 0,
    critical = ''
  const details = []
  for (const part of formula.match(/[+-]?[^+-]+/g) || []) {
    const sign = part.startsWith('-') ? -1 : 1
    const raw = part.replace(/^[+-]/, '')
    const die = /^(\d*)d(\d+)(?:k([hl])(\d+))?$/.exec(raw)
    let detail = raw
    if (die) {
      const n = Number(die[1] || 1),
        sides = Number(die[2]),
        keep = Number(die[4] || n)
      if (n < 1 || keep < 1 || keep > n || (count += n) > 100)
        throw Error('Roll up to 100 dice and keep at least one.')
      if (sides < 2 || sides > 10000) throw Error('Use dice with 2–10,000 sides.')
      const all = Array.from({ length: n }, () => random(sides))
      const rolls = die[3] ? [...all].sort((a, b) => (die[3] === 'h' ? b - a : a - b)).slice(0, keep) : all
      detail = '[' + all.join(', ') + ']' + (keep < n ? ' → ' + rolls.join(', ') : '')
      total += sign * rolls.reduce((a, b) => a + b, 0)
      if (sides === 20 && keep === 1)
        critical = rolls[0] === 20 ? 'Natural 20' : rolls[0] === 1 ? 'Natural 1' : ''
    } else {
      if (Number(raw) > 100000) throw Error('Modifier too large.')
      total += sign * Number(raw)
    }
    details.push((sign < 0 ? '− ' : details.length ? '+ ' : '') + detail)
  }
  if (!count) throw Error('Include a die such as d20.')
  return { formula, total, detail: details.join(' '), critical }
}

import { rollDice } from './dice.mjs'

// These small shared operations keep player requests and the GM sheet consistent.
// Only the GM can grant new slots, restore a lost spell or award inspiration.
export function setHealth(actor, hp) {
  actor.hp = Math.max(0, Math.min(hp, actor.max))
  if (actor.hp > 0) actor.successes = actor.failures = 0
}
// Damage consumes a meal's temporary HP before reducing normal HP.
// Direct HP edits and healing never replenish or remove the meal.
export function adjustHealth(actor, delta) {
  const used = Math.min(actor.tempHP || 0, Math.max(0, -delta))
  if (used) actor.tempHP -= used
  setHealth(actor, actor.hp + delta + used)
}
export function deathSave(actor, total) {
  if (total === 20) setHealth(actor, 1)
  else if (total >= 10) actor.successes = Math.min(3, actor.successes + 1)
  else actor.failures = Math.min(3, actor.failures + (total === 1 ? 2 : 1))
}
export function spellFailed(result, tier) {
  return result.critical === 'Natural 1' || (result.critical !== 'Natural 20' && result.total < 10 + tier)
}
export const castingStat = (actor, system) =>
  system === 'shadow' && actor.casting !== 'WIS' ? 'INT' : actor.casting

// Events carry a constrained action. Arbitrary changes to a sheet are never accepted.
export function applyResource(actor, system, event) {
  if (system !== event.system) return false
  const i = event.index
  if (event.resource === 'luck' && actor.luck && ['5e', 'shadow'].includes(system)) {
    actor.luck = false
  } else if (
    event.resource === 'slot' &&
    system === '5e' &&
    Number.isInteger(i) &&
    i >= 0 &&
    i < 9 &&
    actor.spent[i] < actor.slots[i]
  ) {
    actor.spent[i]++
  } else if (
    event.resource === 'death' &&
    system === '5e' &&
    actor.hp === 0 &&
    Math.max(actor.successes, actor.failures) < 3
  ) {
    deathSave(actor, event.roll.total)
  } else if (
    event.resource === 'cast' &&
    system === 'shadow' &&
    Number.isInteger(i) &&
    actor.spells[i]?.name === event.spell &&
    actor.spells[i] &&
    !actor.spells[i].lost
  ) {
    actor.spells[i].lost = spellFailed(event.roll, actor.spells[i].tier)
  } else return false
  return true
}
export function resourceRequest(control, request) {
  const actor = control.character,
    system = control.rules.id
  const event = { resource: request.resource, system }
  const index = request.index
  if (event.resource === 'cast') {
    if (!Number.isInteger(index) || !actor.spells[index]) return
    event.index = index
    event.spell = actor.spells[index].name
    const check = request.mode === 'high' ? '2d20kh1' : request.mode === 'low' ? '2d20kl1' : '1d20'
    const stat = actor.attributes[castingStat(actor, system)] ?? 10
    const bonus = Math.floor((stat - 10) / 2)
    event.roll = rollDice(check + (bonus < 0 ? '' : '+') + bonus)
  } else if (event.resource === 'death') event.roll = rollDice('1d20')
  else if (event.resource === 'slot') event.index = index
  if (!applyResource(actor, system, event)) return
  let title = system === 'shadow' ? 'Spent luck' : 'Spent inspiration'
  if (event.resource === 'death') title = 'Death save'
  if (event.resource === 'slot') title = 'Spent level ' + (index + 1) + ' slot'
  if (event.resource === 'cast') {
    const spell = actor.spells[index]
    title = event.spell + ' · DC ' + (10 + spell.tier) + (spell.lost ? ' · Lost' : ' · Success')
  }
  return { event, entry: { text: actor.name + ' · ' + title, roll: event.roll } }
}

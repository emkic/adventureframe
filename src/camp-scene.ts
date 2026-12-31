import { benefits, campfireLit, watchName, watchTime, type Camp, type Campsite } from './camp'
import type { Actor } from './model'

const local: Record<Campsite, string[]> = {
  Forest: [
    'An old trail cuts through the trees. Who taught you to follow one?',
    'An owl calls twice. What did your family believe that meant?',
    'A carving in the bark looks familiar. Whose mark do you hope it is?',
    'The lake reflects the stars. Which one would guide you home?',
    'You catch the scent of pine resin. Which winter comes back to you?',
    'Someone finds a feather. What small thing do you carry for luck?',
  ],
  Jungle: [
    'The calls in the canopy go quiet. Who do you instinctively look to?',
    'The rain hides your voices. What secret do you finally share?',
    'A bright flower grows from the ruins. Who would you bring it to?',
    'The falls drown out your words. Teach a companion a silent sign.',
    'Your boots are soaked. Which luxury do you miss most?',
    'Something unseen mimics your laugh. Whose laugh do you miss?',
  ],
  Dungeon: [
    'A name is scratched in the stone. Who do you hope made it out?',
    'Your whisper comes back as an echo. Which promise still haunts you?',
    'What would you leave here to warn the next party?',
    'You find an empty niche. What offering would you put there?',
    'Who taught you to be brave in the dark?',
    'Describe the first thing you will do when you see the sky again.',
  ],
  Road: [
    'The road forks at dawn. Where would you go if you were travelling alone?',
    'A wagon passes in the distance. Who might be following your trail?',
    'You spot a light in a far window. Describe the home you left.',
    'Who was the strangest traveller you ever shared a meal with?',
    'What story about the party will reach the next town before you do?',
    'A faded sign points west. Which place have you sworn never to revisit?',
  ],
}

const shared = [
  'Thank a companion for something they probably thought went unnoticed.',
  'Who surprised you today? Tell them why.',
  'What would you buy with your first share of the treasure?',
  'Ask the person beside you about an old scar or keepsake.',
  'What part of today will you leave out when telling the story back home?',
  'Who in the party would you trust with a letter home? What does it say?',
]

// Alternate local and character prompts. A watch keeps its chosen line on resume.
export function story(c: Camp, advance = 0) {
  const lines = local[c.environment || 'Forest']
  const i = c.index
  // A replacement question should not be the next watch's opener.
  let cursor = (c.storySeed || 0) * 2
  for (let j = 0; j <= i; j++) cursor = c.watches[j].prompt ?? (j ? cursor + 1 : cursor)
  const n = (cursor + advance) % (lines.length * 2)
  return { index: n, text: (n % 2 ? shared : lines)[Math.floor(n / 2)] }
}

// A roll and a manually announced encounter are mutually exclusive, temporary cues.
export type CampCue = null | { type: 'rolling' } | { type: 'encounter'; message: string }

export function campMoment(c: Camp, cue: CampCue) {
  if (c.stage !== 'watches') return c.stage
  if (cue) return cue.type
  if (c.roleplay && !c.watches[c.index].storyDone) return 'story'
  return 'watch'
}

// Share only the public roster, duties and the published cue. Never serialize
// the camp, an actor, check data, private task text or watch notes.
export function campScene(c: Camp, seen: Actor[], cue: CampCue) {
  const people = new Map(seen.filter(a => !a.hidden && a.kind !== 'Enemy').map(a => [a.id, a.name]))
  const members = c.members.filter(m => people.has(m.id))
  const positions = new Map(members.map((m, i) => [m.id, i]))
  const morning = c.stage === 'done'
  const cooked = morning && benefits(c, 'Cook').length > 0
  const moment = campMoment(c, cue)
  return {
    environment: c.environment || 'Forest',
    moment,
    prompt:
      moment === 'story'
        ? story(c).text
        : moment === 'encounter' && cue?.type === 'encounter'
          ? cue.message
          : '',
    fire: c.shadow ? campfireLit(c) : c.visualFire !== false && !morning && c.stage !== 'dawn',
    index: c.index,
    hours: c.hours * c.watches.length,
    actions: members.map(m => ({
      name: people.get(m.id)!,
      task: c.shadow ? m.task : m.sharedTask || (m.detail.trim() ? 'Camp task' : 'Rest'),
      rested: morning && m.restore,
      meal: morning && m.ate ? (cooked ? '+2 temp HP' : 'Ate') : '',
    })),
    watches: c.watches.map((w, i) => {
      const ids =
        c.stage === 'tasks' && c.shadow
          ? members.filter(m => m.task === 'Keep Watch' && m.half === i).map(m => m.id)
          : w.ids
      return {
        label: c.shadow ? watchName(c, i) : 'Watch ' + (i + 1),
        time: watchTime(c, i),
        duty: ids.flatMap(id => (positions.has(id) ? [positions.get(id)!] : [])),
        broken: morning && w.interrupted,
      }
    }),
  }
}

export type CampScene = ReturnType<typeof campScene>
export const campArt = (setting: Campsite = 'Forest') => 'art/camp-' + setting.toLowerCase() + '.webp'

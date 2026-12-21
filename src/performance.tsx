import { Gauge } from 'lucide-preact'
import { Button, CheckLine, Modal, Section, Tabs } from './bits'
import { back, hooks, refresh } from './state'

export const profiles = ['Battery', 'Balanced', 'Detail'] as const
type Profile = (typeof profiles)[number]
export type Preferences = { profile: Profile; still: boolean; weather: boolean }
const storageKey = 'af-render-v1'
const standard: Preferences = { profile: 'Balanced', still: false, weather: true }
function readPreferences(): Preferences {
  try {
    const p = JSON.parse(localStorage.getItem(storageKey) || '{}')
    if (profiles.includes(p.profile))
      return { profile: p.profile, still: !!p.still, weather: p.weather !== false }
  } catch {
    /* In private or portable mode, use in-memory preferences. */
  }
  return { ...standard }
}
export const preferences = readPreferences()
export const quality = () => {
  switch (preferences.profile) {
    case 'Battery':
      return { map: 1024, share: 960, solo: 800, weather: 720, fps: 12, cache: 5 }
    case 'Detail':
      return { map: 2560, share: 2240, solo: 1600, weather: 1920, fps: 30, cache: 20 }
    default:
      return { map: 1920, share: 1600, solo: 1280, weather: 1280, fps: 24, cache: 12 }
  }
}
export const steady = () => preferences.still || preferences.profile === 'Battery'
function apply(p: Preferences) {
  Object.assign(preferences, p)
  document.documentElement.dataset.motion = steady() ? 'still' : 'full'
  document.documentElement.dataset.quality = preferences.profile
}
export function initPerformance() {
  apply(preferences)
  window.addEventListener('storage', e => {
    if (e.key !== storageKey) return
    apply(readPreferences())
    refresh()
    hooks.share()
  })
}
function update(p: Partial<Preferences>) {
  apply({ ...preferences, ...p })
  try {
    localStorage.setItem(storageKey, JSON.stringify(preferences))
  } catch {
    /* session only */
  }
  refresh()
  hooks.share()
}
export function PerformanceControls({ guest = false }: { guest?: boolean }) {
  const settings = quality()
  return (
    <div class="stack perf-controls">
      <Section title="Performance on this device">
        <Tabs
          value={preferences.profile}
          items={[...profiles]}
          set={profile => update({ profile: profile as Profile })}
        />
        <p>
          {preferences.profile === 'Battery'
            ? 'Lightweight rendering for longer sessions. Torches stay steady, weather is static and glass effects are off.'
            : preferences.profile === 'Balanced'
              ? 'Moderate detail for everyday play on a laptop.'
              : 'Sharper maps for large displays. Uses more memory and power.'}
        </p>
        <small>
          {!guest && (
            <>
              Lighting up to {settings.map} px · Shared sight {settings.share} px · Individual sight{' '}
              {settings.solo} px
              <br />
            </>
          )}
          Weather up to {steady() ? 'one still frame' : settings.fps + ' fps'}. Changes apply to this
          browser, including its external display.
        </small>
      </Section>
      <CheckLine
        label="Reduce motion"
        hint="Keep lighting and weather still. Torches continue to burn down."
        disabled={preferences.profile === 'Battery'}
        value={steady()}
        set={still => update({ still })}
      />
      <CheckLine
        label="Show weather effects"
        hint="Hide particles, mist and storm flashes on this device to save power."
        value={preferences.weather}
        set={weather => update({ weather })}
      />
      <small>
        Your system’s reduced motion preference is respected. These preferences stay out of campaign
        exports.
      </small>
      <Button cls="small" label="Restore balanced settings" click={() => update(standard)} />
    </div>
  )
}
export function PerformanceMenu() {
  return (
    <Modal title="Performance" icon={Gauge} footer={<Button label="Done" primary click={back} />}>
      <PerformanceControls />
    </Modal>
  )
}

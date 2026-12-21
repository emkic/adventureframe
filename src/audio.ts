import { ambiences, clamp, getTracks, tracks, uid, type Loop, type Mixer, type Sound } from './model'
import { change, failure, game, hooks, imageSrc, refresh, scene, toast, ui } from './state'

type Channel = { gain: GainNode; sources: AudioScheduledSourceNode[]; timer?: number }
let ctx: AudioContext, noise: AudioBuffer
function context() {
  if (!ctx) {
    ctx = new AudioContext()
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(failure)
  return ctx
}
function bus(volume: number): Channel {
  const g = context().createGain()
  g.gain.setValueAtTime(volume, ctx.currentTime)
  g.connect(ctx.destination)
  return { gain: g, sources: [] }
}
function stop(channel: Channel, fade = 0.06) {
  clearTimeout(channel.timer)
  const now = ctx.currentTime
  channel.gain.gain.setTargetAtTime(0, now, fade)
  channel.sources.forEach(s => {
    try {
      s.stop(now + fade * 5)
    } catch {}
  })
  setTimeout(() => channel.gain.disconnect(), fade * 5100)
}
function shape(
  c: Channel,
  src: AudioScheduledSourceNode,
  output: AudioNode,
  when: number,
  length: number,
  vol: number,
  attack: number,
  sustain = false,
) {
  const t = ctx.currentTime + when
  const v = ctx.createGain()
  v.gain.setValueAtTime(0.00001, t)
  v.gain.linearRampToValueAtTime(vol, t + Math.min(attack, length * 0.6))
  if (sustain) v.gain.setValueAtTime(vol, t + length * 0.65)
  v.gain.exponentialRampToValueAtTime(0.00001, t + length)
  output.connect(v)
  v.connect(c.gain)
  c.sources.push(src)
  src.onended = () => {
    c.sources = c.sources.filter(s => s !== src)
    v.disconnect()
  }
  src.start(t)
  src.stop(t + length + 0.02)
}
function tone(
  c: Channel,
  t: number,
  hz: number,
  to: number,
  d: number,
  vol: number,
  wave: OscillatorType = 'sine',
  attack = 0.008,
  sustain = false,
) {
  const o = ctx.createOscillator()
  o.type = wave
  o.frequency.setValueAtTime(hz, ctx.currentTime + t)
  o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + t + d * 0.94)
  shape(c, o, o, t, d, vol, attack, sustain)
  return o
}
function hiss(
  c: Channel,
  t: number,
  f: number,
  q: number,
  d: number,
  vol: number,
  attack = 0.012,
  sustain = false,
) {
  const src = ctx.createBufferSource()
  src.buffer = noise
  src.loop = true
  src.playbackRate.value = 0.85 + Math.random() * 0.3
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = f
  filter.Q.value = q
  src.connect(filter)
  shape(c, src, filter, t, d, vol, attack, sustain)
  return filter
}
function thunder(c: Channel, t: number, level = 1) {
  for (let i = 0; i < 9; i++) {
    const at = t + i * 0.18 + Math.random() * 0.22
    hiss(c, at, 68 + Math.random() * 80, 1.1, 3 + Math.random() * 3, 0.86 * level, 0.09)
    if (i < 3) hiss(c, at, 450 + 100 * i, 0.5, 1.6, 0.18 * level)
  }
}
const effects = new Set<Channel>()
export function playEffect(key: Sound, volume: number) {
  if (effects.size >= 8) stopOldest()
  const c = bus(0.62 * volume)
  effects.add(c)
  switch (key) {
    case 'Thunderclap':
      thunder(c, 0)
      break
    case 'Crossed swords':
      for (const offset of [0, 0.35]) {
        hiss(c, offset, 2100, 0.7, 0.28, 0.5)
        for (const f of [757, 1247, 1721, 2890, 3701, 5512])
          tone(c, offset, f * (offset ? 1.15 : 1), f, 1.7, 0.13)
      }
      break
    case 'Door creak':
      for (let i = 0; i < 38; i++)
        tone(c, i * 0.035, 160 + 100 * Math.sin(i * 0.094), 83, 0.19, 0.1, 'sawtooth')
      hiss(c, 1.38, 96, 0.8, 0.75, 0.98)
      tone(c, 1.39, 85, 40, 0.38, 0.7)
      break
    case 'Spell cast':
      hiss(c, 0, 1350, 1, 2, 0.2, 0.7)
      for (let i = 0; i < 17; i++) {
        const f = 330 * 2 ** (i / 6)
        tone(c, i * 0.046, f, f * 1.01, 2, 0.12, 'sine', 0.03)
      }
      tone(c, 0.68, 233, 64, 2, 0.55)
      break
    case 'War horn':
      for (const d of [0, 1.4])
        for (const i of [1, 1.01, 2, 3, 4, 5])
          tone(
            c,
            d,
            (d ? 139 : 104) * i,
            (d ? 147 : 110) * i,
            d ? 2.55 : 1.5,
            0.17 / i,
            'triangle',
            0.28,
            true,
          )
      break
    case 'Footsteps':
      for (let i = 0; i < 6; i++) {
        hiss(c, i * 0.44, 108, 1, 0.4, 1)
        hiss(c, i * 0.44 + 0.09, 860, 0.62, 0.28, 0.19, 0.03)
      }
      break
    case 'Church bell':
      for (const d of [0, 2])
        for (const r of [0.5, 1, 1.19, 1.5, 2, 2.76, 3.5, 4.06])
          tone(c, d, 294 * r, 294 * r, 6 / Math.max(1, r * 0.7), 0.12 / Math.sqrt(r))
      break
    case 'Arrow':
      hiss(c, 0, 550, 0.75, 0.18, 0.39)
      hiss(c, 0.06, 3800, 5, 0.61, 0.42, 0.12, true).frequency.exponentialRampToValueAtTime(
        380,
        ctx.currentTime + 0.65,
      )
      hiss(c, 0.6, 157, 1, 0.29, 0.74)
      tone(c, 0.61, 172, 75, 0.4, 0.4)
      break
    case 'Wolf howl':
      for (const i of [1, 1.008, 2, 3, 4]) {
        const o = tone(c, 0, 210 * i, 178 * i, 3.9, 0.18 / i, 'sine', 0.84, true)
        o.frequency.setValueCurveAtTime(
          Float32Array.from(
            [210, 300, 387, 415, 403, 395, 387, 402, 420, 372, 295, 270, 250, 200],
            v => v * i,
          ),
          ctx.currentTime + 0.004,
          3.39,
        )
      }
      break
    case 'Coins':
      for (let i = 0; i < 15; i++) {
        const f = 800 + Math.random() * 1600
        for (const d of [1, 1.57, 2.31]) tone(c, i * 0.057, f * d, f * d, 0.35, 0.105 / d)
      }
      break
    case 'Heartbeat':
      for (let i = 0; i < 4; i++) {
        tone(c, i * 0.97, 75, 42, 0.4, 0.74)
        tone(c, i * 0.97 + 0.22, 68, 40, 0.4, 0.51)
      }
      break
    case 'Rumbling':
      for (let i = 0; i < 7; i++) {
        hiss(c, i * 0.39, 67 + Math.random() * 62, 1.7, 2, 1, 0.2, true)
        tone(c, i * 0.45, 43, 32, 2, 0.21, 'triangle', 0.28, true)
      }
      break
  }
  setTimeout(() => {
    effects.delete(c)
    c.gain.disconnect()
  }, 8800)
}
function stopOldest() {
  const ch = [...effects][0]
  if (ch) {
    stop(ch)
    effects.delete(ch)
  }
}
const channels = new Map<Loop, Channel>()
function startLayer(key: Loop) {
  const c = bus(0)
  channels.set(key, c)
  const bed = (f: number, q: number, vol: number, drift: number) => {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    src.playbackRate.value = 0.7 + Math.random() * 0.64
    const flt = ctx.createBiquadFilter()
    flt.type = 'bandpass'
    flt.frequency.value = f
    flt.Q.value = q
    const gain = ctx.createGain()
    gain.gain.value = vol
    const lfo = ctx.createOscillator(),
      depth = ctx.createGain()
    lfo.frequency.value = 0.065 + Math.random() * 0.21
    depth.gain.value = f * drift
    lfo.connect(depth)
    depth.connect(flt.frequency)
    src.connect(flt)
    flt.connect(gain)
    gain.connect(c.gain)
    c.sources.push(src, lfo)
    src.start(0, Math.random() * 3)
    lfo.start()
  }
  switch (key) {
    case 'Rain':
      bed(1240, 0.48, 0.13, 0.1)
      bed(7900, 0.5, 0.042, 0.07)
      bed(270, 0.5, 0.21, 0.18)
      break
    case 'Fire':
      bed(135, 0.52, 0.29, 0.34)
      bed(1310, 0.9, 0.064, 0.26)
      break
    case 'Wind':
      bed(172, 1.72, 0.42, 0.72)
      bed(685, 4.8, 0.13, 0.53)
      bed(97, 0.8, 0.18, 0.68)
      break
    case 'Forest':
      bed(940, 0.58, 0.085, 0.51)
      bed(179, 0.6, 0.13, 0.3)
      break
    case 'Thunder':
      bed(92, 2.4, 0.35, 0.71)
      break
    case 'River':
      bed(470, 0.72, 0.3, 0.19)
      bed(2400, 0.88, 0.12, 0.23)
      bed(5900, 0.92, 0.05, 0.2)
      break
    case 'Night':
      bed(223, 0.8, 0.07, 0.35)
      break
    case 'Cavern':
      bed(64, 3, 0.5, 0.24)
      bed(225, 2.6, 0.14, 0.23)
      break
  }
  function scatter() {
    const r = Math.random
    let wait = 1750
    if (key === 'Rain')
      for (let i = 0; i < 55; i++)
        hiss(c, r() * 2, 1580 + 5100 * r(), 3, 0.05 + r() * 0.1, 0.025 + r() * 0.05, 0.001)
    else if (key === 'Fire')
      for (let i = 0; i < 16; i++)
        hiss(c, r() * 1.9, 360 + 3900 * r(), 1, 0.02 + 0.13 * r(), 0.08 + r() ** 4 * 0.38, 0.001)
    else if (key === 'Forest') {
      const f = 1760 + 1300 * r()
      for (let i = 0; i < 2 + 4 * r(); i++)
        tone(c, i * 0.17, f, f * (1.27 - r() * 0.51), 0.17, 0.052, 'sine', 0.029, true)
      wait = 2200 + 6200 * r()
    } else if (key === 'Thunder') {
      thunder(c, 0.1, 0.67)
      wait = 8000 + r() * 24000
    } else if (key === 'Night') {
      for (let i = 0; i < 6; i++) tone(c, i * 0.15, 4060, 4390, 0.12, 0.022, 'sine', 0.025, true)
      if (r() > 0.76) {
        tone(c, 0.32, 428, 373, 0.64, 0.09, 'sine', 0.13, true)
        tone(c, 0.97, 375, 360, 0.72, 0.068, 'sine', 0.12, true)
      }
      wait = 1070 + r() * 2800
    } else if (key === 'Cavern') {
      const f = 600 + r() * 580
      for (let i = 0; i < 6; i++) tone(c, 0.12 + i * 0.32, f, f * 2.3, 0.14, 0.12 / (1 + i * 1.8))
      wait = 2700 + 5600 * r()
    } else return
    c.timer = window.setTimeout(scatter, wait)
  }
  scatter()
}
export function setLayers(m: Mixer, enabled: boolean, volume = 1) {
  for (const key of ambiences) {
    const level = m.loops[key] ?? 0
    const current = channels.get(key)
    if (!enabled || !(key in m.loops)) {
      if (current) {
        stop(current, 0.18)
        channels.delete(key)
      }
    } else {
      if (!current) startLayer(key)
      channels.get(key)!.gain.gain.setTargetAtTime(m.ambience * level * volume, ctx.currentTime, 0.1)
    }
  }
}

export const player = new Audio()
player.preload = 'none'
type ClipCue = { id: string; key: string; at: number }
export const audioState = {
  enabled: false,
  muted: false,
  src: '',
  playing: false,
  effect: (_key: Sound) => {},
  stop: () => {},
  clips: [] as ClipCue[],
}
const clips = new Set<HTMLAudioElement>()
export function effectVolume(volume: number) {
  for (const effect of effects) effect.gain.gain.setTargetAtTime(volume * 0.62, ctx.currentTime, 0.04)
  for (const clip of clips) clip.volume = clamp(volume, 0, 1)
}
function stopClip(clip: HTMLAudioElement) {
  clip.pause()
  clips.delete(clip)
}
export function playClip(source: string, volume: number) {
  if (!source) return
  if (clips.size >= 4) stopClip([...clips][0])
  const clip = new Audio(source)
  clip.volume = clamp(volume, 0, 1)
  clips.add(clip)
  clip.onended = () => clips.delete(clip)
  void clip.play().catch(e => {
    clips.delete(clip)
    if (e.name !== 'AbortError') toast('Clip playback was blocked. Try again.', true)
  })
}
let clipExpiry = 0
export function triggerClip(key: string) {
  const file = game.files[key]
  if (!file?.pad) return
  activate()
  playClip(file.src, game.mixer.effects * level())
  ui.lastEffect = key
  // Share only recently triggered clips. Other library files stay on this device.
  const cue = { key, at: Date.now(), id: uid() }
  audioState.clips = [...audioState.clips.filter(c => cue.at - c.at < 4500), cue].slice(-4)
  clearTimeout(clipExpiry)
  clipExpiry = window.setTimeout(() => {
    audioState.clips = []
    hooks.share()
  }, 4700)
  hooks.share()
  refresh()
  setTimeout(() => {
    if (ui.lastEffect === key) {
      ui.lastEffect = ''
      refresh()
    }
  }, 1200)
}
export function currentTrack() {
  return getTracks(game).find(t => t.src === game.mixer.track) ?? tracks[0]
}
export const level = () => (audioState.muted ? 0 : 1)
export function mix() {
  player.volume = clamp(game.mixer.volume * level(), 0, 1)
  player.loop = game.mixer.repeat
  setLayers(game.mixer, audioState.enabled, level())
  effectVolume(game.mixer.effects * level())
}
export function activate() {
  audioState.enabled = true
  mix()
}
export function toggleMute() {
  audioState.muted = !audioState.muted
  mix()
  refresh()
}
export function toggleLoop(key: Loop) {
  const l = game.mixer.loops
  if (key in l) delete l[key]
  else l[key] = 0.72
  activate()
  change()
}
export function effect(key: Sound) {
  activate()
  playEffect(key, game.mixer.effects * level())
  ui.lastEffect = key
  audioState.effect(key)
  refresh()
  setTimeout(() => {
    if (ui.lastEffect === key) {
      ui.lastEffect = ''
      refresh()
    }
  }, 1200)
}
export function stopEffects(announce = true) {
  if (announce) audioState.stop()
  while (effects.size) stopOldest()
  for (const clip of clips) stopClip(clip)
  clearTimeout(clipExpiry)
  if (audioState.clips.length) {
    audioState.clips = []
    if (announce) hooks.share()
  }
  ui.lastEffect = ''
  refresh()
}
export function syncPlayer() {
  if (audioState.src !== game.mixer.track) {
    player.src = imageSrc(game.mixer.track)
    audioState.src = game.mixer.track
  }
  activate()
}
export async function togglePlay(on = player.paused) {
  syncPlayer()
  try {
    if (on) await player.play()
    else player.pause()
    audioState.playing = !player.paused
  } catch (e) {
    if ((e as Error).name !== 'AbortError') {
      toast('Playback was blocked. Try pressing play again.', true)
      audioState.playing = false
    }
  }
  refresh()
  hooks.share()
}
export function seek(time: number) {
  syncPlayer()
  player.currentTime = clamp(time, 0, currentTrack().duration)
  refresh()
  hooks.share()
}
export function selectTrack(src: string, play = true) {
  game.mixer.track = src
  syncPlayer()
  player.currentTime = 0
  if (play) void togglePlay(true)
  else {
    player.pause()
    audioState.playing = false
  }
  change()
}
export function skipTrack(d: number) {
  const list = getTracks(game)
  const i = list.findIndex(t => t.src === game.mixer.track)
  selectTrack(list[(i + d + list.length) % list.length].src)
}
player.onended = () => {
  if (game && !game.mixer.repeat) skipTrack(1)
}
export function silence() {
  audioState.playing = false
  player.pause()
  player.removeAttribute('src')
  player.load()
  audioState.src = ''
  audioState.enabled = false
  if (game) setLayers(game.mixer, false)
  stopEffects(false)
}
export function applyPreset(src: string, loops: Loop[]) {
  game.mixer.loops = Object.fromEntries(loops.map(l => [l, 0.68]))
  selectTrack(src)
}

export function playSceneCue() {
  const cue = scene().cue
  if (!cue) return
  game.mixer.repeat = cue.repeat
  game.mixer.loops = { ...cue.loops }
  if (audioState.src === cue.track && !player.paused) {
    activate()
    change()
  } else selectTrack(cue.track)
}

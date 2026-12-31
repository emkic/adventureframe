import { useLayoutEffect, useRef } from 'preact/hooks'
import { quality, steady } from './performance'

// A small rising heat field over the painted logs. No video, network frames,
// or full-screen canvas. The table and each seat animate independently.
const w = 184,
  h = 216
let field: Float32Array | undefined
function noiseField() {
  if (field) return field
  field = new Float32Array(256 * 256)
  let seed = 3086
  for (let i = 0; i < field.length; i++) {
    seed = (seed * 16807) % 2147483647
    field[i] = seed / 2147483647 - 0.5
  }
  return field
}

function light(canvas: HTMLCanvasElement, still: boolean) {
  const g = canvas.getContext('2d')
  if (!g) return
  const pixels = g.createImageData(w, h)
  const data = pixels.data
  const heat = noiseField()
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y)
    const a = x - i,
      b = y - j
    const off = j * 256 + i
    return (
      (heat[off & 65535] * (1 - a) + heat[(off + 1) & 65535] * a) * (1 - b) +
      (heat[(off + 256) & 65535] * (1 - a) + heat[(off + 257) & 65535] * a) * b
    )
  }
  function draw(t: number) {
    const gust = Math.sin(t * 1.8) * 8 + Math.sin(t * 3) * 2
    const flare = 1 + Math.sin(t * 5) * 0.046 + Math.sin(t * 11.8) * 0.038
    for (let j = 0; j < h; j++) {
      const rise = (192 - j) / 166
      const drift = (gust + noise(1, j * 0.032 + t * 4) * 22) * rise
      const offset = j * 0.022 + t * 2.8
      const width = 51 - 31 * rise
      const fuel = 1.16 - (rise * 1.32) / flare
      for (let i = 0; i < w; i++) {
        const x = i - 92 - drift
        const p = (j * w + i) * 4
        const base = 192 - j - x * x * 0.0033
        const bulk = x / width
        if (base <= 0 || Math.abs(bulk) > 1.7) {
          data[p + 3] = 0
          continue
        }
        const curl = noise(i * 0.042, offset) * 11 + noise(i * 0.11, offset * 2.6) * 3
        const wind = i + curl
        const turbulent =
          noise(wind * 0.082, offset * 1.3) * 0.75 +
          noise(wind * 0.174, offset * 3.4) * 0.39 +
          noise(wind * 0.36, offset * 7) * 0.22 +
          noise(wind * 0.7, offset * 13) * 0.09
        const intensity = (fuel - bulk * bulk * 0.7 + turbulent) * Math.min(1, base * 0.065)
        data[p] = 235 + intensity * 140
        data[p + 1] = 28 + intensity * 247
        data[p + 2] = 12 + Math.max(0, intensity - 0.54) * 300
        data[p + 3] = intensity * 490 * Math.min(1, j / 16)
      }
    }
    g!.putImageData(pixels, 0, 0)
    // Sparks lift with the plume and cool before reaching the canopy.
    for (let k = 1; k < 34; k++) {
      const age = (t * (0.34 + 0.035 * (k % 13)) + k * 0.617) % 1
      const x = 92 + Math.sin(k * 174) * 38 + age * (gust + Math.sin(k + age * 5) * 15)
      const y = 178 - age * (105 + (k % 8) * 10)
      g!.fillStyle = 'rgba(255,183,68,' + (1 - age * age) + ')'
      g!.fillRect(x, y, k % 3 === 0 ? 1.3 : 0.85, 1.5 + (k % 4) * 0.58)
    }
    canvas.parentElement!.style.opacity = String(0.94 + (flare - 1) * 0.65)
  }
  let frame = 0,
    last = 0
  const hz = Math.min(24, quality().fps)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const paused = () => still || motion.matches || document.hidden
  function tick(time: number) {
    // A media-query change can reach the animation loop before the event.
    if (paused()) return update()
    if (time - last >= 1000 / hz - 1) {
      last = time
      draw(time * 0.001)
    }
    frame = requestAnimationFrame(tick)
  }
  function update() {
    cancelAnimationFrame(frame)
    if (paused()) {
      draw(2.1)
      canvas.dataset.motion = 'still'
    } else {
      canvas.dataset.motion = 'animated'
      frame = requestAnimationFrame(tick)
    }
  }
  update()
  motion.addEventListener('change', update)
  document.addEventListener('visibilitychange', update)
  return () => {
    cancelAnimationFrame(frame)
    motion.removeEventListener('change', update)
    document.removeEventListener('visibilitychange', update)
  }
}

export function Campfire({ still }: { still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const quiet = still || steady()
  useLayoutEffect(() => light(canvas.current!, quiet), [quiet])
  return (
    <div class="firelight" aria-hidden="true">
      <canvas ref={canvas} width={w} height={h} />
    </div>
  )
}

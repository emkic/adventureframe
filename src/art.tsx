import { useEffect, useRef } from 'preact/hooks'
import {
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Flame,
  Moon,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  type LucideIcon,
} from 'lucide-preact'
import { plainScene, sceneColor, type Light, type Mood, type Entry } from './model'
import { preferences, quality, steady } from './performance'
import { D20 } from './bits'
export const skyIcon: Record<Mood, LucideIcon> = {
  Clear: CloudSun,
  Rain: CloudRain,
  Snow: Snowflake,
  Storm: CloudLightning,
  Mist: CloudFog,
  Embers: Flame,
}
export const timeIcon: Record<Light, LucideIcon> = { Day: Sun, Dawn: Sunrise, Dusk: Sunset, Night: Moon }

function Particles({ sky }: { sky: Mood }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { weather, fps } = quality(),
    still = steady()
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let running = 0,
      last = 0,
      w = 0,
      h = 0
    function size() {
      const scale = Math.min(1, weather / (Math.max(canvas.clientWidth, canvas.clientHeight) || 1))
      const nw = Math.round(canvas.clientWidth * scale),
        nh = Math.round(canvas.clientHeight * scale)
      if (nw === w && nh === h) return
      w = canvas.width = nw
      h = canvas.height = nh
      if ((still || reduce.matches) && points) draw(performance.now())
    }
    const watcher = new ResizeObserver(size)
    watcher.observe(canvas)
    const snow = sky === 'Snow',
      fire = sky === 'Embers',
      storm = sky === 'Storm'
    const points = Array.from({ length: fire ? 65 : snow ? 150 : storm ? 425 : 260 }, () => ({
      x: Math.random(),
      y: Math.random(),
      depth: 0.16 + 0.84 * Math.random(),
      phase: Math.random() * 6.28,
    }))
    function draw(t: number) {
      if (!still && !reduce.matches) running = requestAnimationFrame(draw)
      if (!still && !reduce.matches && last && t - last < 1000 / fps - 0.8) return
      const dt = Math.min(t - last, 64) / 1000
      last = t
      ctx.clearRect(0, 0, w, h)
      for (const p of points) {
        const s = p.depth,
          v = s * dt
        if (!still && !reduce.matches) {
          p.x += (snow || fire ? -0.018 + 0.033 * Math.sin(t / 1250 + p.phase) : -0.25) * v
          p.y += (snow ? 0.13 : fire ? -0.16 : storm ? 1.83 : 1.23) * v
        }
        p.y = (p.y + 1) % 1
        p.x = (p.x + 1) % 1
        const x = p.x * w,
          y = p.y * h
        ctx.beginPath()
        if (snow || fire) {
          ctx.fillStyle = fire ? 'rgba(255,162,65,' + s * p.y + ')' : 'rgba(242,247,255,' + s * 0.8 + ')'
          ctx.arc(x, y, (fire ? 2.05 : 2.6) * s, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.strokeStyle = 'rgba(217,234,255,' + (0.17 * s + 0.14) + ')'
          ctx.lineWidth = 0.5 + s
          ctx.moveTo(x, y)
          ctx.lineTo(x - 3 * s, y + 16 * s)
          ctx.stroke()
        }
      }
    }
    const reset = () => {
      cancelAnimationFrame(running)
      last = 0
      draw(performance.now())
    }
    size()
    reset()
    reduce.addEventListener('change', reset)
    return () => {
      cancelAnimationFrame(running)
      watcher.disconnect()
      reduce.removeEventListener('change', reset)
    }
  }, [sky, weather, fps, still])
  return <canvas class="weather" aria-hidden="true" ref={ref} />
}
export function Backdrop({
  art,
  name,
  light,
  sky,
  fit = false,
  still = false,
}: {
  art: string
  name: string
  light: Light
  sky: Mood
  fit?: boolean
  still?: boolean
}) {
  if (!preferences.weather) sky = 'Clear'
  return (
    <div
      class={'backdrop time-' + light + ' sky-' + sky}
      style={plainScene(art) ? { backgroundColor: sceneColor(art) } : undefined}
    >
      {!plainScene(art) && (
        <img class={'artwork ' + (fit ? 'fit' : '')} src={art} key={art} alt={name} draggable={false} />
      )}
      {!still && (sky === 'Mist' ? <div class="mist" /> : sky !== 'Clear' ? <Particles sky={sky} /> : null)}
    </div>
  )
}
export function RollToast({ entry }: { entry: Entry }) {
  const r = entry.roll!
  return (
    <div class="roll-float" role="status">
      <D20 size={34} />
      <div>
        <strong>
          {entry.name} {entry.secret ? '· Private' : ''}
        </strong>
        <small>
          {entry.text && entry.text + ' · '}
          {r.formula} {r.critical && ' · ' + r.critical}
        </small>
      </div>
      <b>{r.total}</b>
    </div>
  )
}

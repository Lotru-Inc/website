import { useEffect, useRef } from 'react'
import { RING_STOPS } from '../lib/ring.js'

// Dot ink (Paper), peak opacity, dot radius (px, by the ring and at the outer edge), how
// far out (0-1 across the band) the ring's color reaches, and how much stronger the dots
// right by the ring are.
const LOOK = { ink: [251, 248, 244], peak: 0.5, size: [2.3, 0.9], tintUntil: 0.16, tintBoost: 1.5 }

const GOLDEN = (137.508 * Math.PI) / 180
const SPACING = 8.95 // px; neighbours end up ~17px apart
const EDGE_FADE = 100 // px; fade out before the screen's sides

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const clamp01 = (v) => Math.min(1, Math.max(0, v))
const smooth = (v) => v * v * (3 - 2 * v)

// The ring's color at an angle measured clockwise from the top (as Ring.jsx draws it).
function ringColor(stops, angle) {
  const u = ((angle / (2 * Math.PI)) % 1 + 1) % 1
  const x = u * (stops.length - 1)
  const i = Math.floor(x)
  return mix(hex(stops[i]), hex(stops[Math.min(i + 1, stops.length - 1)]), x - i)
}

/**
 * A halo of dots around the ring, laid out like sunflower seeds, shrinking and fading
 * with distance. The dots nearest the ring take its color at their angle, like its
 * light falling on them, and blend back to neutral further out. Drawn once, and again
 * when the layout changes; nothing animates, and small dots can't band.
 */
export default function HaloDots({ slotRef }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const slot = slotRef.current
    const hero = canvas?.offsetParent
    if (!canvas || !slot || !hero) return
    const look = LOOK
    const stops = RING_STOPS

    let live = true
    const draw = () => {
      if (!live) return
      const s = slot.getBoundingClientRect()
      const h = hero.getBoundingClientRect()
      const d = s.width
      const cx = s.left + d / 2
      const cy = s.top + s.height / 2

      const rMin = 0.44 * d
      const rMax = Math.max(1.15 * d, 300)
      // A full circle: it fades out evenly in every direction, passing behind the header
      // and headline. Only the screen's sides cut it, so fade before those.
      const left = h.left - cx
      const right = h.right - cx

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const size = Math.ceil(rMax * 2 + 8)
      canvas.width = canvas.height = Math.round(size * dpr)
      canvas.style.width = canvas.style.height = `${size}px`
      canvas.style.left = `${cx - h.left - size / 2}px`
      canvas.style.top = `${cy - h.top - size / 2}px`

      const ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, (size / 2) * dpr, (size / 2) * dpr)
      ctx.clearRect(-size / 2, -size / 2, size, size)

      const last = Math.ceil((rMax / SPACING) ** 2)
      for (let n = Math.floor((rMin / SPACING) ** 2); n <= last; n++) {
        const r = SPACING * Math.sqrt(n)
        if (r < rMin || r > rMax) continue
        const a = n * GOLDEN
        const x = r * Math.cos(a)
        const y = r * Math.sin(a)
        const edge = smooth(clamp01(Math.min(x - left, right - x) / EDGE_FADE))
        if (edge <= 0) continue
        const t = (r - rMin) / (rMax - rMin)
        // How much of the ring's light this dot catches: full at the ring, easing to
        // none by 1.8 x tintUntil, with no visible step.
        const k = smooth(clamp01(1 - t / (look.tintUntil * 1.8)))
        const rgb = k > 0 ? mix(look.ink, ringColor(stops, Math.atan2(x, -y)), Math.sqrt(k)) : look.ink
        const alpha = Math.min(1, look.peak * (1 - t) ** 1.7 * (1 + (look.tintBoost - 1) * k) * edge)
        if (alpha < 0.01) continue
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`
        ctx.beginPath()
        ctx.arc(x, y, look.size[0] - (look.size[0] - look.size[1]) * t, 0, 2 * Math.PI)
        ctx.fill()
      }
    }

    draw()
    // Redraw when the layout changes (resize, fonts loading). One quick pass each time.
    const ro = new ResizeObserver(draw)
    ro.observe(hero)
    ro.observe(slot)
    document.fonts?.ready.then(draw)
    return () => {
      live = false
      ro.disconnect()
    }
  }, [slotRef])

  return <canvas ref={canvasRef} className="halo" aria-hidden="true" />
}

// The halo's drawing: the field of stars around the ring. HaloDots.jsx measures the page
// and moves the clock and the pointer's bend; this lays out the stars and draws them,
// usually in a worker (halo.worker.js, see offscreen.js). No DOM here: canvases come from
// `makeCanvas`.
import { RING_STOPS } from './ring.js'

// Star ink (Paper), peak opacity, star radius (px, by the ring and at the outer edge),
// how far out (0-1 across the band) the ring's color reaches, and how much stronger the
// stars right by the ring are.
const LOOK = { ink: '251, 248, 244', peak: 0.5, size: [2.0, 0.8], tintUntil: 0.16, tintBoost: 1.5 }

// The stars: where the band starts and ends (as fractions of the ring's slot; the ring
// itself is at 0.36), over how many px a star fades as it reaches the ring (`melt`), the
// spacing of the even layout they start from and how far each strays from it (px), what
// share show by the ring and at the outer edge, and how much their size and brightness
// vary.
const STARS = { from: 0.372, to: 1.15, melt: 14, spacing: 7.4, stray: 9, keep: [0.95, 0.22], size: [0.5, 1.2], glint: [0.4, 1.25] }

// Each star drifts slowly in a straight line, in its own direction: the slowest and
// fastest speeds, in px per second.
const DRIFT = [2, 6]

// The pointer bends the field around it, like a mass bending space: stars are pushed
// away from it, most at `radius` px out (by `push` px) and hardly at all by 3x that, and
// the most displaced ones brighten and swell a little (`glow`, `swell`). Kept small and
// gentle: only the stars near the pointer move, the rest of the field stays as it is, and
// no hole opens around the pointer. `follow` and `ease` are how quickly the bend catches
// up with the pointer and fades in or out (per second; higher is snappier), and are
// HaloDots.jsx's to use.
export const LENS = { radius: 42, push: 8, glow: 0.3, swell: 0.1, follow: 9, ease: 5 }

const GOLDEN = (137.508 * Math.PI) / 180
const EDGE_FADE = 100 // px; fade out before the screen's sides

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const smooth = (v) => v * v * (3 - 2 * v)

// A repeatable random number in [0, 1) for star `n`, so the field is the same on every
// visit and across redraws.
function rand(n, salt) {
  let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** The halo canvas's side, in CSS px, around a ring slot `d` px wide. */
export function haloSize(d) {
  return Math.ceil(Math.max(STARS.to * d, 300) * 2 + 8)
}

/**
 * Draws the halo into `canvas`. Methods:
 * - `layout({ d, left, right, dpr })`: on load and when the page's layout changes. `d` is
 *   the ring slot's width; `left` and `right` are the screen's sides, in px from the
 *   slot's centre.
 * - `draw({ clock, lens })`: one frame, `clock` seconds into the drift, with the
 *   pointer's bend `lens` ({ x, y } in px from the field's centre, and `amount`, 0-1).
 */
export function createHaloRenderer(canvas, _options, makeCanvas) {
  const ctx = canvas.getContext('2d')
  // The ring's color where it reaches the stars: painted over them each frame, so a
  // star takes on the color of the part of the ring it is passing.
  const tint = makeCanvas()
  const tctx = tint.getContext('2d')

  let stars = [] // { x, y, vx, vy, rank, big, glint }
  let size = 0
  let dpr = 1
  let tintSize = 0
  // The band's inner and outer edges, and the screen's sides, in px from the centre.
  let rMin = 0
  let rMax = 0
  let left = 0
  let right = 0

  // Work out where every star starts and where it's heading.
  const layout = ({ d, left: l, right: r, dpr: ratio }) => {
    rMin = STARS.from * d
    rMax = Math.max(STARS.to * d, 300)
    // A full circle: it fades out evenly in every direction, passing behind the header
    // and headline. Only the screen's sides cut it, so fade before those.
    left = l
    right = r
    dpr = ratio
    size = haloSize(d)
    canvas.width = canvas.height = Math.round(size * dpr)

    // Stars fill the square around the field, not just the band, so there are always
    // more drifting in.
    stars = []
    const last = Math.ceil((rMax * Math.SQRT2 / STARS.spacing) ** 2)
    for (let n = 0; n <= last; n++) {
      // Where this star ranks: the lowest show everywhere, the highest only by the
      // ring (see STARS.keep). Past the top share, never.
      const rank = rand(n, 0)
      if (rank > STARS.keep[0]) continue
      // Stray from the even layout, evenly in every direction.
      const r0 = STARS.spacing * Math.sqrt(n)
      const off = STARS.stray * Math.sqrt(rand(n, 1))
      const dir = rand(n, 2) * 2 * Math.PI
      const x = r0 * Math.cos(n * GOLDEN) + off * Math.cos(dir)
      const y = r0 * Math.sin(n * GOLDEN) + off * Math.sin(dir)
      if (Math.abs(x) >= rMax || Math.abs(y) >= rMax) continue
      // Mostly small, a few larger and brighter.
      const v = rand(n, 3)
      const heading = rand(n, 5) * 2 * Math.PI
      const speed = DRIFT[0] + (DRIFT[1] - DRIFT[0]) * rand(n, 6)
      stars.push({
        x,
        y,
        vx: speed * Math.cos(heading),
        vy: speed * Math.sin(heading),
        rank,
        big: STARS.size[0] + (STARS.size[1] - STARS.size[0]) * v * v,
        glint: STARS.glint[0] + (STARS.glint[1] - STARS.glint[0]) * rand(n, 4),
      })
    }

    // The tint: the ring's colors around the circle (from the top, as the ring draws
    // them), strongest at the ring and gone where its light no longer reaches.
    const reach = rMin + LOOK.tintUntil * 1.8 * (rMax - rMin)
    tintSize = Math.ceil(reach * 2 + 4)
    tint.width = tint.height = Math.round(tintSize * dpr)
    tctx.setTransform(dpr, 0, 0, dpr, (tintSize / 2) * dpr, (tintSize / 2) * dpr)
    const colors = tctx.createConicGradient(-Math.PI / 2, 0, 0)
    RING_STOPS.forEach((c, i) => colors.addColorStop(i / (RING_STOPS.length - 1), c))
    tctx.fillStyle = colors
    tctx.fillRect(-tintSize / 2, -tintSize / 2, tintSize, tintSize)
    const fade = tctx.createRadialGradient(0, 0, rMin, 0, 0, reach)
    for (let i = 0; i <= 12; i++) {
      const k = smooth(1 - i / 12) // as `light` in draw(), across its reach
      fade.addColorStop(i / 12, `rgba(0, 0, 0, ${Math.sqrt(k).toFixed(3)})`)
    }
    tctx.globalCompositeOperation = 'destination-in'
    tctx.fillStyle = fade
    tctx.fillRect(-tintSize / 2, -tintSize / 2, tintSize, tintSize)
    tctx.globalCompositeOperation = 'source-over'
  }

  // How much of the ring's light reaches a star `t` of the way across the band: full at
  // the ring, easing to none by 1.8 x tintUntil, with no visible step.
  const light = (t) => smooth(clamp01(1 - t / (LOOK.tintUntil * 1.8)))

  const draw = ({ clock, lens }) => {
    ctx.setTransform(dpr, 0, 0, dpr, (size / 2) * dpr, (size / 2) * dpr)
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(-size / 2, -size / 2, size, size)
    ctx.fillStyle = `rgb(${LOOK.ink})`
    const bent = lens.amount > 0.001
    const reach2 = (3.2 * LENS.radius) ** 2
    const span = 2 * rMax
    for (const star of stars) {
      // Drifted from where it started, coming back in on the far side when it leaves.
      let x = star.x + star.vx * clock + rMax
      let y = star.y + star.vy * clock + rMax
      x -= span * Math.floor(x / span) + rMax
      y -= span * Math.floor(y / span) + rMax
      const dist = Math.hypot(x, y)
      if (dist <= rMin || dist >= rMax) continue
      const t = (dist - rMin) / (rMax - rMin)
      // Fewer stars show further out; each fades in or out as it crosses its own limit.
      const share = STARS.keep[0] + (STARS.keep[1] - STARS.keep[0]) * smooth(t)
      const shown = clamp01((share - star.rank) / 0.08 + 0.5)
      if (shown <= 0) continue
      let alpha = LOOK.peak * (1 - t) ** 1.7 * (1 + (LOOK.tintBoost - 1) * light(t)) * star.glint *
        smooth(shown) *
        smooth(clamp01((dist - rMin) / STARS.melt)) *
        smooth(clamp01(Math.min(x - left, right - x) / EDGE_FADE))
      if (alpha < 0.01) continue
      let r = (LOOK.size[0] - (LOOK.size[0] - LOOK.size[1]) * t) * star.big
      if (bent) {
        const dx = x - lens.x
        const dy = y - lens.y
        const d2 = dx * dx + dy * dy
        if (d2 < reach2) {
          // Pushed straight away from the pointer: nothing at its centre, the most
          // at LENS.radius, fading smoothly to nothing beyond.
          const fall = lens.amount * Math.exp(0.5 - d2 / (2 * LENS.radius ** 2))
          const f = (LENS.push / LENS.radius) * fall
          x += dx * f
          y += dy * f
          const lift = (Math.sqrt(d2) / LENS.radius) * fall // 0-1: how displaced it is
          alpha = Math.min(1, alpha * (1 + LENS.glow * lift))
          r *= 1 + LENS.swell * lift
        }
      }
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 2 * Math.PI)
      ctx.fill()
    }
    // Color the stars near the ring, leaving their shapes and opacity as drawn.
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-atop'
    ctx.drawImage(tint, -tintSize / 2, -tintSize / 2, tintSize, tintSize)
  }

  return { layout, draw }
}

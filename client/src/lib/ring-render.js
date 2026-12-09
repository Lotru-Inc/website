// The ring's drawing. Ring.jsx works out where the ring is and what it's doing each
// frame; this turns that into pixels, usually in a worker (ring.worker.js, see
// offscreen.js). No DOM here: canvases come from `makeCanvas`.
import { RING_STOPS } from './ring.js'

// Glow layers: low-resolution copies of the ring, blurred and added around it.
// `scale` is CSS px per canvas px; `blur` is the gaussian sigma in CSS px.
const BLOOM = { scale: 4, blur: 14, saturate: 1.3, copies: 2, opacity: 1 }
const HAZE = { scale: 8, blur: 64, saturate: 1.4, copies: 3, opacity: 0.8 }

// How far the fallback blur's halvings reach, relative to the layer's blur. Tuned by eye
// against the native ctx.filter blur.
const FALLBACK_REACH = 1.2
// Blurs wider than this (in the layer's own px) use the halving chain.
const WIDE_BLUR = 5

// Stroke: the ring's resting weight (and breathing), and how much it swells toward
// whatever it's paying attention to, as multiples of the original thin ring.
const WEIGHT = 2
const ATTENTION = 1.25

// The bright spot is added on top of the ring: warm white, gentle enough that the spot
// keeps some of the ring's color.
const HOT_RGB = '255, 244, 228'
const HOT_STRENGTH = 0.57

const TAU = Math.PI * 2
const N = 220
const easeOut = (x) => 1 - Math.pow(1 - x, 3)
// Shortest signed difference between two angles
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/**
 * Whether a blur set with ctx.filter actually spreads a pixel on canvas `c`. Chrome and
 * Firefox have it; older Safari lacks it (or ignores it), so check rather than trust the
 * property.
 */
export function supportsCanvasFilter(c) {
  try {
    c.width = c.height = 5
    const x = c.getContext('2d', { willReadFrequently: true })
    if (typeof x.filter !== 'string') return false
    x.filter = 'blur(1px)'
    x.fillStyle = '#fff'
    x.fillRect(2, 2, 1, 1)
    return x.getImageData(0, 2, 1, 1).data[3] > 0
  } catch {
    return false
  }
}

/**
 * Sizes, in CSS px, for a ring in a slot `slotW` wide: its radius `R`, the square `S` the
 * sharp ring is drawn in, the whole canvas (`size`) and each glow layer. Ring.jsx and the
 * renderer both work them out, so they agree on where the ring sits.
 *
 * They fit everything the ring can draw: knock ripples (up to 1.75x the radius, which
 * itself grows 1.32x if the card opens mid-ripple: 0.36 * 1.32 * 1.75 = 0.83 of the
 * slot, plus stroke) and pointer parallax (`parallax` px), plus 3 sigma of haze around
 * it so the blur fades out before the canvas edge.
 */
export function ringLayout(slotW, parallax, canvasFilter) {
  const S = Math.ceil(slotW * 0.84 + parallax + 8) * 2
  const glows = [BLOOM, HAZE].map((g) => {
    // Fallback blur (no ctx.filter, e.g. Safari): the wide haze uses a chain of
    // half-size canvases (`levels` halvings).
    const levels = canvasFilter || g.blur / g.scale < WIDE_BLUR ? 0
      : Math.round(Math.log2((g.blur / g.scale) * FALLBACK_REACH))
    let px = Math.ceil((S + 6 * g.blur) / g.scale)
    // A multiple of 2^levels, so every halving is exact (uneven steps resample and ripple).
    if (levels) px = Math.ceil(px / 2 ** levels) * 2 ** levels
    return { levels, px, size: px * g.scale }
  })
  // The haze is the widest layer; both it and S are even, so the sharp ring lands on
  // whole device pixels inside the output.
  return { R: slotW * 0.36, S, size: Math.max(...glows.map((g) => g.size)), glows }
}

/**
 * Draws the ring into `out`. Methods:
 * - `resize({ slotW, parallax, dpr })`: on load and when the slot's size changes.
 * - `draw(frame)`: one frame, as Ring.jsx works it out (see there).
 *
 * Everything (haze, bloom, ring) is composited inside this one canvas, which only covers
 * the ring's neighbourhood, transparent elsewhere. The glow is blurred at 1/4 and 1/8
 * resolution.
 */
export function createRingRenderer(out, { canvasFilter }, makeCanvas) {
  const octx = out.getContext('2d')
  // The sharp ring, drawn off-screen first: the glow layers are made from it.
  const main = makeCanvas()
  const ctx = main.getContext('2d')

  const glows = [BLOOM, HAZE].map((g) => {
    const src = makeCanvas() // the copies of the ring, summed
    const dst = makeCanvas() // ...then blurred
    return {
      ...g,
      src,
      sctx: src.getContext('2d'),
      dst,
      dctx: dst.getContext('2d'),
      // Fallback blur: the tight bloom sums a few offset copies, since halving its thin
      // ring makes it lumpy. The wide haze halves (`chain`).
      tmp: !canvasFilter && g.blur / g.scale < WIDE_BLUR ? makeCanvas() : null,
      levels: 0,
      chain: [],
      px: 0,
      size: 0,
    }
  })

  let dpr = 1
  let R = 100
  let S = 0
  let size = 0
  const outer = new Float32Array(N * 2)
  const inner = new Float32Array(N * 2)

  const resize = ({ slotW, parallax, dpr: ratio }) => {
    dpr = ratio
    const l = ringLayout(slotW, parallax, canvasFilter)
    R = l.R
    S = l.S
    size = l.size
    main.width = main.height = Math.round(S * dpr)
    glows.forEach((g, i) => {
      Object.assign(g, l.glows[i])
      g.src.width = g.src.height = g.dst.width = g.dst.height = g.px
      if (g.tmp) g.tmp.width = g.tmp.height = g.px
      g.chain = []
      for (let k = 1, n = g.px; k <= g.levels; k++) {
        n /= 2
        const c = makeCanvas()
        c.width = c.height = n
        const x = c.getContext('2d')
        x.imageSmoothingQuality = 'high'
        g.chain.push({ c, x, n })
      }
    })
    out.width = out.height = Math.round(size * dpr)
  }

  // Add TAPS copies of `img`, offset along a spiral whose radii follow a 2D gaussian.
  const TAPS = 20
  const spread = (x, img, sigma, turn) => {
    x.globalCompositeOperation = 'lighter'
    x.globalAlpha = 1 / TAPS
    for (let i = 0; i < TAPS; i++) {
      const rho = sigma * Math.sqrt(-2 * Math.log(1 - (i + 0.5) / TAPS))
      const a = turn + i * 2.39996 // golden angle
      x.drawImage(img, rho * Math.cos(a), rho * Math.sin(a))
    }
    x.globalCompositeOperation = 'source-over'
    x.globalAlpha = 1
  }

  // Blur `g.src` into `g.dst`.
  const blur = (g) => {
    const { dctx, dst } = g
    dctx.clearRect(0, 0, dst.width, dst.height)
    if (canvasFilter) {
      dctx.filter = `blur(${g.blur / g.scale}px) saturate(${g.saturate})`
      dctx.drawImage(g.src, 0, 0)
      dctx.filter = 'none'
      return
    }
    if (g.tmp) {
      // Tight blur: two passes of offset copies, each spread like a gaussian with
      // sigma / sqrt(2), so together they make one with the full sigma.
      const sigma = g.blur / g.scale / Math.SQRT2
      const tctx = g.tmp.getContext('2d')
      tctx.clearRect(0, 0, g.px, g.px)
      spread(tctx, g.src, sigma, 0)
      spread(dctx, g.tmp, sigma, 1.3)
      return
    }
    // Wide blur: halve the glow a few times, then scale it back up. Each step averages
    // neighbouring pixels, so the result is a smooth blur from a handful of draws.
    // (Summing offset copies looks blotchy at this width.)
    let from = g.src
    let n = g.px
    const step = (to) => {
      to.x.clearRect(0, 0, to.n, to.n)
      to.x.drawImage(from, 0, 0, n, n, 0, 0, to.n, to.n)
      from = to.c
      n = to.n
    }
    for (const to of g.chain) step(to)
    for (let i = g.chain.length - 2; i >= 0; i--) step(g.chain[i])
    dctx.imageSmoothingQuality = 'high'
    dctx.drawImage(from, 0, 0, n, n, 0, 0, g.px, g.px)
  }

  /**
   * `frame`: the ring's clock `t` (s); its centre `ox`, `oy` (in the sharp square's
   * px) and radius `r`; how far it has powered on (`wake`, 0-1), its breath (0-1),
   * hover (0-1) and knock (dip strength); its main bright spot's angle and strength
   * (`focus`, `amt`) and the second one's (`aside`, `amt2`); the knock ripples, each
   * 0-1 through its life; and `still` (reduced motion: no wobble).
   */
  const draw = ({ t, ox, oy, r, wake, breath, hover, knock, focus, amt, aside, amt2, ripples, still }) => {
    // ---- build the ring outline ----
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU
      const d = angleDiff(a, focus)
      const d2 = angleDiff(a, aside)
      const f = Math.exp(-(d * d) / (2 * 0.6 * 0.6)) * amt +
        (amt2 > 0.001 ? Math.exp(-(d2 * d2) / (2 * 0.6 * 0.6)) * amt2 : 0)
      const wobble = still ? 0 :
        R * (0.006 * Math.sin(3 * a + 0.55 * t) +
             0.004 * Math.sin(5 * a - 0.8 * t) +
             0.003 * Math.sin(2 * a + 0.31 * t))
      const mid = r + wobble * wake + f * R * 0.025
      const th = R * (WEIGHT * (0.028 + 0.012 * breath) + ATTENTION * 0.055 * f + 0.012 * hover + 0.03 * knock) *
        (0.4 + 0.6 * wake)
      const c = Math.cos(a), s = Math.sin(a)
      outer[2 * i] = ox + c * (mid + th / 2)
      outer[2 * i + 1] = oy + s * (mid + th / 2)
      inner[2 * i] = ox + c * (mid - th / 2)
      inner[2 * i + 1] = oy + s * (mid - th / 2)
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, S, S)

    // Fixed, starting at the top: the halo's inner dots are colored to match the ring
    // above them (halo-render.js), so the gradient doesn't drift.
    const grad = ctx.createConicGradient(-Math.PI / 2, ox, oy)
    RING_STOPS.forEach((c, i) => grad.addColorStop(i / (RING_STOPS.length - 1), c))

    // The ring: paint its gradient, add the hot spots where it's "looking", then cut
    // the result to the ring's shape. Cutting last keeps the anti-aliased edges exactly
    // as soft as the ring itself (adding the hot spots inside a clip instead made the
    // edge pixels more opaque, a visible hairline).
    ctx.globalAlpha = 1
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, S, S)
    ctx.globalCompositeOperation = 'lighter'
    for (const [angle, a] of [[focus, amt], [aside, amt2]]) {
      if (a < 0.001) continue
      const hx = ox + Math.cos(angle) * r
      const hy = oy + Math.sin(angle) * r
      const hot = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * 1.1)
      hot.addColorStop(0, `rgba(${HOT_RGB}, ${Math.min(1, HOT_STRENGTH * a)})`)
      hot.addColorStop(1, `rgba(${HOT_RGB}, 0)`)
      ctx.fillStyle = hot
      ctx.fillRect(hx - R * 1.1, hy - R * 1.1, R * 2.2, R * 2.2) // the gradient's extent
    }

    ctx.beginPath()
    ctx.moveTo(outer[0], outer[1])
    for (let i = 1; i < N; i++) ctx.lineTo(outer[2 * i], outer[2 * i + 1])
    ctx.closePath()
    ctx.moveTo(inner[2 * (N - 1)], inner[2 * (N - 1) + 1])
    for (let i = N - 2; i >= 0; i--) ctx.lineTo(inner[2 * i], inner[2 * i + 1])
    ctx.closePath()
    ctx.globalCompositeOperation = 'destination-in'
    ctx.globalAlpha = 0.25 + 0.75 * wake
    ctx.fillStyle = '#000'
    ctx.fill('evenodd')

    // Ripples travel outward from the ring after each knock, drawn behind it.
    ctx.globalCompositeOperation = 'destination-over'
    for (const p of ripples) {
      ctx.globalAlpha = 0.45 * Math.pow(1 - p, 2) * wake
      ctx.strokeStyle = grad
      ctx.lineWidth = Math.max(1, R * 0.018 * (1 - p))
      ctx.beginPath()
      ctx.arc(ox, oy, r * (1 + 0.75 * easeOut(p)), 0, TAU)
      ctx.stroke()
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1

    // ---- glow: downsampled copies of the ring, blurred ----
    const alphas = [0.7 + 0.3 * breath, (0.55 + 0.45 * breath) * wake]
    glows.forEach((g, gi) => {
      const { sctx, src } = g
      const n = S / g.scale
      const at = (g.px - n) / 2
      sctx.globalCompositeOperation = 'source-over'
      sctx.clearRect(0, 0, src.width, src.height)
      sctx.globalCompositeOperation = 'lighter'
      sctx.globalAlpha = alphas[gi]
      for (let i = 0; i < g.copies; i++) sctx.drawImage(main, at, at, n, n)
      blur(g)
    })

    // ---- composite: the glow layers, then the sharp ring on top ----
    octx.setTransform(dpr, 0, 0, dpr, 0, 0)
    octx.globalCompositeOperation = 'source-over'
    octx.globalAlpha = 1
    octx.clearRect(0, 0, size, size)
    // The glows add up like light.
    octx.globalCompositeOperation = 'lighter'
    for (const g of [glows[1], glows[0]]) {
      // The glow is made from the ring, so a heavier ring glows more: scale it back.
      octx.globalAlpha = g.opacity * 0.75
      const o = (size - g.size) / 2
      octx.drawImage(g.dst, o, o, g.size, g.size)
    }
    octx.globalAlpha = 1
    octx.globalCompositeOperation = 'source-over'
    const m = (size - S) / 2 // where the sharp ring's square sits inside the output
    octx.drawImage(main, m, m, S, S)
  }

  return { resize, draw }
}

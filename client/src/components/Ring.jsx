import { useEffect, useRef } from 'react'
import { drawOffThread, offThread } from '../lib/offscreen.js'
import { createRingRenderer, ringLayout, supportsCanvasFilter } from '../lib/ring-render.js'

// Frame budget. Interaction gets smooth motion; the ambient drift doesn't need it.
const FAST_MS = 1000 / 60
const SLOW_MS = 1000 / 30

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const easeOut = (x) => 1 - Math.pow(1 - x, 3)
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
// Shortest signed difference between two angles
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/**
 * A softly breathing ring of light that turns toward whoever is nearby.
 *
 * - `slotRef`: layout element the ring is centred in (the DOM decides where it sits).
 * - `control`: mutable ref the page writes to, read every frame:
 *     { hover: bool, open: bool, knocks: number[] (performance.now() timestamps),
 *       attend?: number | null }
 *   `attend` is an angle in radians (0 = right, clockwise, as on screen) the ring
 *   lights up, e.g. at a speech bubble: its main bright spot turns there while the
 *   pointer is away, and a second spot lights it while the pointer has the first.
 * - `onFrame(t)`: optional; called after each drawn frame with the ring's clock in
 *   seconds, so other ambient motion can share its frame budget. Not called when
 *   the user prefers reduced motion.
 *
 * This component decides what the ring does each frame; lib/ring-render.js draws it,
 * in a worker where the browser allows (see lib/offscreen.js), so the page stays
 * responsive however long a frame takes to draw.
 *
 * Rendering is kept cheap on purpose, since the page sits open in tabs:
 * - Everything (haze, bloom, ring) is composited inside a single canvas that
 *   only covers the ring's neighbourhood, transparent elsewhere and blended normally.
 *   No full-viewport layers, blend modes or CSS filters to redo every frame.
 * - The loop draws at 60fps while something is happening, 30fps for the idle drift,
 *   and (with reduced motion) only when something changes. Nothing is drawn while the
 *   ring is scrolled out of view, and a frame is skipped while the last is still
 *   being drawn.
 *
 * The canvas is absolutely positioned: put it inside a positioned element (the hero)
 * so it scrolls with the page. See .ring in styles/ring.css.
 */
export default function Ring({ slotRef, control, onFrame }) {
  const canvasRef = useRef(null)
  const onFrameRef = useRef(onFrame)
  onFrameRef.current = onFrame

  useEffect(() => {
    const out = canvasRef.current
    // A transparent canvas, blended normally: the page shows through wherever the ring
    // and its glow aren't. (An opaque black canvas screened onto the page showed as a
    // lighter box on iOS Safari.)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Tested on the kind of canvas the renderer will draw with.
    const canvasFilter = supportsCanvasFilter(offThread() ? new OffscreenCanvas(5, 5) : document.createElement('canvas'))
    const ring = drawOffThread(out, {
      worker: () => new Worker(new URL('../lib/ring.worker.js', import.meta.url), { type: 'module' }),
      render: createRingRenderer,
      options: { canvasFilter },
    })

    let slotW = -1
    let R = 100
    let S = 0 // sharp ring area, CSS px square
    let size = 0 // output canvas (ring + glow), CSS px square
    let cx = 0, cy = 0
    let boxX = NaN, boxY = NaN // canvas position, in the positioned ancestor's px
    let offX = 0, offY = 0 // that ancestor's position in the viewport
    let lastDraw = -Infinity

    const pointer = { x: 0, y: 0, active: false, last: -Infinity }
    // Eased state
    const focus = { angle: -Math.PI / 2, amount: 0 }
    // A second bright spot, on what the page points at while the pointer has the first.
    const aside = { angle: 0, amount: 0 }
    const shift = { x: 0, y: 0 }
    let hover = 0
    let opened = 0

    const layout = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const parallax = 0.006 * Math.max(window.innerWidth, window.innerHeight)
      ;({ R, S, size } = ringLayout(slotW, parallax, canvasFilter))
      ring.send('resize', { slotW, parallax, dpr })
      out.style.width = out.style.height = `${size}px`
      boxX = boxY = NaN // force a reposition
      lastDraw = -Infinity // resizing cleared the canvases
    }

    // Read the anchor every tick: cheap, and it survives font swaps and layout shifts.
    // `cx`/`cy` are in viewport px, for the pointer maths. The canvas itself is placed
    // in its positioned ancestor's px, so it scrolls with the page without lagging a
    // frame behind. Only touch the DOM when the ring has actually moved.
    // Returns false while the ring and its glow are hidden or off-screen, so nothing is
    // drawn.
    const measure = () => {
      const rect = slotRef.current.getBoundingClientRect()
      // Hidden (the Merlin page drops the ring on narrow screens): nothing to draw.
      if (!rect.width) return false
      if (rect.width !== slotW) {
        slotW = rect.width
        layout()
      }
      cx = rect.left + rect.width / 2
      cy = rect.top + rect.height / 2
      const host = out.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 }
      // Snap to device pixels so the ring never sits between pixels.
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const x = Math.round((cx - size / 2) * dpr) / dpr - host.left
      const y = Math.round((cy - size / 2) * dpr) / dpr - host.top
      if (Math.abs(x - boxX) > 0.01 || Math.abs(y - boxY) > 0.01 || Number.isNaN(boxX)) {
        boxX = x
        boxY = y
        out.style.transform = `translate(${x}px, ${y}px)`
      }
      offX = host.left
      offY = host.top
      return cy + size / 2 > 0 && cy - size / 2 < window.innerHeight
    }

    const onResize = () => {
      slotW = -1 // re-layout on the next tick (also picks up devicePixelRatio changes)
    }
    const onMove = (e) => {
      pointer.x = e.clientX
      pointer.y = e.clientY
      pointer.active = true
      pointer.last = performance.now()
    }
    const onLeave = () => { pointer.active = false }

    const start = performance.now()
    let fast = true
    let seen = { hover: null, open: null, knocks: null, idle: null, attend: null }
    let raf = 0

    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      if (!measure()) return // scrolled out of view: the next visible frame catches up
      const ctl = control.current

      // Skip this vsync if nothing needs a frame yet. Anything the page or the
      // pointer just did counts as urgent.
      // Going idle (pointer left, or 4s without movement) counts too: with reduced
      // motion nothing else would wake the ring to turn back to its resting pose.
      const idle = !pointer.active || now - pointer.last > 4000
      const urgent = now - pointer.last < 250 || idle !== seen.idle ||
        ctl.hover !== seen.hover || ctl.open !== seen.open || ctl.knocks !== seen.knocks ||
        ctl.attend !== seen.attend
      const budget = fast || urgent ? FAST_MS : reduceMotion ? Infinity : SLOW_MS
      if (now - lastDraw < budget - 2) return
      // The last frame is still being drawn: skip this one rather than queue it.
      if (ring.busy) return
      seen = { hover: ctl.hover, open: ctl.open, knocks: ctl.knocks, idle, attend: ctl.attend }

      const dt = Math.min((now - lastDraw) / 1000, 0.05)
      lastDraw = now
      const t = reduceMotion ? 6 : (now - start) / 1000
      const w = window.innerWidth
      const h = window.innerHeight

      // Power-on: the ring opens out of a point of light.
      const wake = reduceMotion ? 1 : easeOut(clamp((t - 0.25) / 2.4, 0, 1))
      const breath = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin((t / 7) * Math.PI * 2 - Math.PI / 2)

      // Hover brightens; "open" widens the ring to make room for what's inside.
      const hoverTarget = ctl.hover ? 1 : 0
      hover += (hoverTarget - hover) * (1 - Math.exp(-dt * 6))
      const openTarget = ctl.open ? 1 : 0
      opened = reduceMotion ? openTarget : opened + (openTarget - opened) * (1 - Math.exp(-dt * 3.2))
      const grow = 1 + 0.32 * easeInOut(clamp(opened, 0, 1))

      // Knocks: a quick dip-and-rebound per knock, plus an outward ripple.
      let knock = 0
      const ripples = []
      if (!reduceMotion) {
        for (const kt of ctl.knocks) {
          const s = (now - kt) / 1000
          if (s < 0 || s > 1.8) continue
          knock += Math.exp(-s * 11)
          ripples.push(s / 1.8)
        }
      }

      // Where should the ring's attention be?
      // The pointer wins; without it, whatever the page points at; else a slow drift.
      let targetAngle, targetAmount
      const attending = idle && ctl.attend != null
      if (attending) {
        targetAngle = ctl.attend
        targetAmount = 0.75
      } else if (idle) {
        targetAngle = -Math.PI / 2 + t * 0.12
        targetAmount = 0.3
      } else {
        const dx = pointer.x - cx
        const dy = pointer.y - cy
        const dist = Math.hypot(dx, dy)
        targetAngle = Math.atan2(dy, dx)
        // Closer = more attentive. Inside the ring counts as fully attentive.
        targetAmount = clamp(1 - (dist - R) / (Math.max(w, h) * 0.55), 0.35, 1)
      }
      // With reduced motion the resting pose is held still rather than drifted into.
      const k = reduceMotion && idle ? 1 : 1 - Math.exp(-dt * (attending ? 3 : idle ? 1.2 : 4))
      focus.angle += angleDiff(targetAngle, focus.angle) * k
      focus.amount += (targetAmount - focus.amount) * k

      // When the pointer has the main spot, the page's target gets its own. Going idle
      // hands it back to the main spot, so the two never stack.
      const asideTarget = !idle && ctl.attend != null ? 0.7 : 0
      const ka = reduceMotion ? 1 : 1 - Math.exp(-dt * 3)
      if (ctl.attend != null) {
        // Appear in place rather than sweeping in from wherever it last was.
        aside.angle = aside.amount < 0.02 ? ctl.attend : aside.angle + angleDiff(ctl.attend, aside.angle) * ka
      }
      aside.amount += (asideTarget - aside.amount) * ka

      // Subtle parallax toward the pointer
      const sx = idle ? 0 : (pointer.x - w / 2) * 0.012
      const sy = idle ? 0 : (pointer.y - h / 2) * 0.012
      shift.x += (sx - shift.x) * k
      shift.y += (sy - shift.y) * k

      // Ring centre, in the sharp ring's square's CSS px
      const m = (size - S) / 2 // where that square sits inside the canvas
      const r = R * (0.15 + 0.85 * wake) * grow * (1 - 0.045 * knock)
      ring.draw({
        t,
        ox: cx - offX - boxX - m + shift.x,
        oy: cy - offY - boxY - m + shift.y,
        r,
        wake,
        breath,
        hover,
        knock,
        focus: focus.angle,
        amt: Math.min(1.4, focus.amount + 0.35 * hover + 0.8 * knock) * wake,
        aside: aside.angle,
        amt2: Math.min(1, aside.amount) * wake,
        ripples,
        still: reduceMotion,
      })

      // Keep drawing at full rate until every eased value has settled. The idle
      // drift (slow rotation, breathing) is fine at the lower rate.
      const settling = Math.abs(angleDiff(targetAngle, focus.angle)) > 0.002 ||
        Math.abs(targetAmount - focus.amount) > 0.002 ||
        Math.abs(asideTarget - aside.amount) > 0.002 ||
        (aside.amount > 0.002 && Math.abs(angleDiff(ctl.attend ?? aside.angle, aside.angle)) > 0.002) ||
        Math.abs(sx - shift.x) + Math.abs(sy - shift.y) > 0.05
      fast = (!reduceMotion && wake < 1) ||
        ripples.length > 0 ||
        Math.abs(openTarget - opened) > 0.002 ||
        Math.abs(hoverTarget - hover) > 0.002 ||
        (settling && (!idle || attending || reduceMotion))

      if (!reduceMotion) onFrameRef.current?.(t)
    }

    window.addEventListener('resize', onResize)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      ring.stop()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [slotRef, control])

  return (
    <canvas ref={canvasRef} className="ring" aria-hidden="true" />
  )
}

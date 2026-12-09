import { useEffect, useRef } from 'react'
import { drawOffThread } from '../lib/offscreen.js'
import { LENS, createHaloRenderer, haloSize } from '../lib/halo-render.js'

const IDLE_MS = 1000 / 30 // the drift alone doesn't need every frame

/**
 * A field of stars around the ring: light thrown off it, not a surface around it. The
 * stars start from an even (sunflower) layout so the field has no clumps or holes, then
 * each strays and sizes vary, so no pattern forms. The field is densest, largest and
 * brightest by the ring, thinning and fading with distance, and the stars nearest the
 * ring take its color at their angle.
 *
 * Each star drifts slowly in its own direction. What a star looks like depends on where
 * it is now, so the field keeps its shape while the stars in it change: one drifting
 * toward the ring brightens and takes its color, then melts into its glow; one drifting
 * away fades out; one that leaves comes back in on the far side, unseen.
 *
 * The pointer bends the field around it (see LENS in lib/halo-render.js).
 * Drawn at 30fps for the drift and at full rate while the bend is moving; not at all
 * while scrolled out of view. With reduced motion the field is drawn once and stays
 * still; on touch screens it drifts but nothing bends it.
 *
 * This component measures the page and moves the clock and the bend; lib/halo-render.js
 * lays out and draws the stars, in a worker where the browser allows (see
 * lib/offscreen.js).
 */
export default function HaloDots({ slotRef }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const slot = slotRef.current
    const hero = canvas?.offsetParent
    if (!canvas || !slot || !hero) return
    const halo = drawOffThread(canvas, {
      worker: () => new Worker(new URL('../lib/halo.worker.js', import.meta.url), { type: 'module' }),
      render: createHaloRenderer,
    })

    let live = true
    // Seconds the stars have been drifting.
    let clock = 0
    // The bend: where it is (px from the field's centre) and how strong (0-1).
    const lens = { x: 0, y: 0, amount: 0 }

    // Size and place the canvas over the ring, and lay the stars out to fit. Runs on load
    // and when the layout changes.
    const layout = () => {
      const s = slot.getBoundingClientRect()
      const h = hero.getBoundingClientRect()
      const d = s.width
      const cx = s.left + d / 2
      const cy = s.top + s.height / 2
      const size = haloSize(d)
      canvas.style.width = canvas.style.height = `${size}px`
      canvas.style.left = `${cx - h.left - size / 2}px`
      canvas.style.top = `${cy - h.top - size / 2}px`
      halo.send('layout', { d, left: h.left - cx, right: h.right - cx, dpr: Math.min(window.devicePixelRatio || 1, 2) })
    }

    // ---- motion ----
    const pointer = { x: 0, y: 0, on: false }
    let raf = 0
    let lastDraw = 0
    let settled = true // the bend has caught up with the pointer
    let visible = true

    const frame = (now) => {
      raf = visible && live ? requestAnimationFrame(frame) : 0
      // The drift alone runs at a lower rate; a moving bend gets every frame.
      if (settled && now - lastDraw < IDLE_MS - 2) return
      // The last frame is still being drawn: skip this one rather than queue it.
      if (halo.busy) return
      const dt = Math.min(Math.max(now - lastDraw, 0) / 1000, 0.05)
      lastDraw = now
      clock += dt

      const box = canvas.getBoundingClientRect()
      const tx = pointer.x - (box.left + box.width / 2)
      const ty = pointer.y - (box.top + box.height / 2)
      const target = pointer.on ? 1 : 0
      if (target && lens.amount < 0.01) {
        // Appear under the pointer rather than sweeping in from where it last was.
        lens.x = tx
        lens.y = ty
      } else if (target) {
        const k = 1 - Math.exp(-dt * LENS.follow)
        lens.x += (tx - lens.x) * k
        lens.y += (ty - lens.y) * k
      }
      lens.amount += (target - lens.amount) * (1 - Math.exp(-dt * LENS.ease))
      settled = Math.abs(target - lens.amount) < 0.004 &&
        (!target || Math.hypot(tx - lens.x, ty - lens.y) < 0.25)
      if (settled && !target) lens.amount = 0
      halo.draw({ clock, lens })
    }

    const onMove = (e) => {
      if (e.pointerType === 'touch') return
      pointer.x = e.clientX
      pointer.y = e.clientY
      pointer.on = true
      settled = false
    }
    const onLeave = () => {
      pointer.on = false
      settled = false
    }
    // Scrolling moves the field under a still pointer.
    const onScroll = () => {
      if (pointer.on) settled = false
    }

    const redraw = () => {
      if (!live) return
      layout()
      halo.draw({ clock, lens })
    }

    redraw()
    // Lay out again when the page's layout changes (resize, fonts loading).
    const ro = new ResizeObserver(redraw)
    ro.observe(hero)
    ro.observe(slot)
    document.fonts?.ready.then(redraw)

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Rest while scrolled out of view.
    // Several changes can arrive together; the last one is where things stand now.
    const io = still ? null : new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting
      if (visible && !raf && live) {
        lastDraw = performance.now()
        raf = requestAnimationFrame(frame)
      }
    })
    if (!still) {
      io.observe(canvas)
      window.addEventListener('pointermove', onMove, { passive: true })
      window.addEventListener('scroll', onScroll, { passive: true })
      document.documentElement.addEventListener('pointerleave', onLeave)
    }
    return () => {
      live = false
      ro.disconnect()
      io?.disconnect()
      cancelAnimationFrame(raf)
      halo.stop()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [slotRef])

  return <canvas ref={canvasRef} className="halo" aria-hidden="true" />
}

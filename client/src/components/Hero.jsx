import { useCallback, useEffect, useRef } from 'react'
import { prefetch } from 'astro:prefetch'
import Ring from './Ring'
import RingVoice from './RingVoice'
import HaloDots from './HaloDots'

const MERLIN_PATH = '/merlin'

// Slow back-and-forth drift of the glow line's gradient: 12s each way, eased, starting
// once the line has risen in. Runs on the ring's clock (see Ring `onFrame`).
const SHIMMER_DELAY = 0.8 // matches .tagline-glow's animation-delay in hero.css
const SHIMMER_HALF_PERIOD = 12

/**
 * The home page hero: the ring of light and the tagline. Knocking on the ring leads to
 * the Merlin page.
 */
export default function Hero() {
  const slotRef = useRef(null)
  const glowRef = useRef(null)
  const control = useRef({ hover: false, open: false, knocks: [] })
  const timers = useRef([])

  // Knock knock: two pulses, then on to the Merlin page once the second has landed.
  const enterMerlin = useCallback(() => {
    const now = performance.now()
    control.current.knocks = [now, now + 190]
    timers.current.push(setTimeout(() => window.location.assign(MERLIN_PATH), 520))
  }, [])

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  const shimmer = useCallback((t) => {
    const el = glowRef.current
    if (!el || t < SHIMMER_DELAY) return
    const pos = 50 - 50 * Math.cos((Math.PI * (t - SHIMMER_DELAY)) / SHIMMER_HALF_PERIOD)
    el.style.backgroundPosition = `${pos.toFixed(2)}% 50%`
  }, [])

  return (
    <section className="hero" aria-label="Introduction">
      <HaloDots slotRef={slotRef} />
      <Ring slotRef={slotRef} control={control} onFrame={shimmer} />

      <div className="ring-slot" ref={slotRef}>
        <a
          href={MERLIN_PATH}
          className="knock"
          aria-label="Meet Merlin"
          onClick={(e) => {
            // Let new-tab and new-window clicks through untouched.
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            enterMerlin()
          }}
          onPointerEnter={() => {
            control.current.hover = true
            prefetch(MERLIN_PATH)
          }}
          onPointerLeave={() => { control.current.hover = false }}
        >
          {/* The same pill as the "Meet Merlin" button below, shown on hover or focus. */}
          <span className="pill knock-cta" aria-hidden="true">
            Meet Merlin
          </span>
        </a>

        <RingVoice control={control} />
      </div>

      <div className="message">
        <h1 className="tagline">
          <span className="tagline-lead">Your home. Your data.</span>{' '}
          <span ref={glowRef} className="tagline-glow">Finally smart.</span>
        </h1>
        <p className="hero-lead">
          Meet Merlin, a personal assistant that lives in your home, runs on hardware you own, and keeps what it knows private.
        </p>
        <div className="hero-actions">
          <a className="pill pill-strong" href="/waitlist">Join the waitlist</a>
          <a className="pill" href="/merlin">Meet Merlin</a>
        </div>
      </div>
    </section>
  )
}

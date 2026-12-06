import { useCallback, useEffect, useRef, useState } from 'react'
import Ring from './Ring'
import { EMAIL_DOMAIN, EMAIL_USER } from '../lib/site.js'

const HELLO_PATH = '/hello'

const isHelloPath = () => window.location.pathname.replace(/\/+$/, '') === HELLO_PATH

// Slow back-and-forth drift of the glow line's gradient: 12s each way, eased, starting
// once the line has risen in. Runs on the ring's clock (see Ring `onFrame`).
const SHIMMER_DELAY = 2.1
const SHIMMER_HALF_PERIOD = 12

/**
 * The home page hero: the ring of light, the tagline and the hidden door.
 * Knocking on the ring (or opening /hello) turns it into a contact card.
 */
export default function Hero() {
  const slotRef = useRef(null)
  const knockRef = useRef(null)
  const emailRef = useRef(null)
  const glowRef = useRef(null)
  const control = useRef({ hover: false, open: false, knocks: [] })
  const timers = useRef([])
  const returnFocus = useRef(false)
  const [open, setOpen] = useState(false)
  // Assembled after hydration so the address never appears verbatim in the HTML.
  const [email, setEmail] = useState(null)

  useEffect(() => setEmail(`${EMAIL_USER}@${EMAIL_DOMAIN}`), [])

  const show = useCallback((value, { updateUrl = true } = {}) => {
    control.current.open = value
    if (value) control.current.hover = false
    setOpen(value)
    if (updateUrl && isHelloPath() !== value) {
      window.history.pushState(null, '', value ? HELLO_PATH : '/')
    }
  }, [])

  // Knock knock: two pulses, then the ring opens.
  const knock = useCallback(() => {
    if (control.current.open) return
    const now = performance.now()
    control.current.knocks = [now, now + 190]
    timers.current.push(setTimeout(() => show(true), 520))
  }, [show])

  const shimmer = useCallback((t) => {
    const el = glowRef.current
    if (!el || t < SHIMMER_DELAY) return
    const pos = 50 - 50 * Math.cos((Math.PI * (t - SHIMMER_DELAY)) / SHIMMER_HALF_PERIOD)
    el.style.backgroundPosition = `${pos.toFixed(2)}% 50%`
  }, [])

  const close = useCallback(() => {
    if (!control.current.open) return
    returnFocus.current = true
    show(false)
  }, [show])

  // Deep link: /hello knocks on its own once the ring has woken up.
  useEffect(() => {
    if (isHelloPath()) timers.current.push(setTimeout(knock, 1600))
    const onPop = () => {
      if (isHelloPath()) knock()
      else show(false, { updateUrl: false })
    }
    const onKey = (e) => { if (e.key === 'Escape') close() }
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey)
    const pending = timers.current
    return () => {
      pending.forEach(clearTimeout)
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey)
    }
  }, [knock, close, show])

  // Move focus into the card when it opens, and back to the ring when it closes.
  useEffect(() => {
    if (open) {
      emailRef.current?.focus({ preventScroll: true })
    } else if (returnFocus.current) {
      returnFocus.current = false
      knockRef.current?.focus({ preventScroll: true })
    }
  }, [open])

  const mailto = email ? `mailto:${email}?subject=${encodeURIComponent("Let's chat")}` : undefined

  return (
    <section className={open ? 'hero is-open' : 'hero'} aria-label="Introduction">
      <Ring slotRef={slotRef} control={control} onFrame={shimmer} />
      {open && <div className="scrim" onClick={close} aria-hidden="true" />}

      <div className="ring-slot" ref={slotRef}>
        <button
          ref={knockRef}
          type="button"
          className="knock"
          aria-label="Knock"
          tabIndex={open ? -1 : 0}
          onClick={knock}
          onPointerEnter={() => { control.current.hover = true }}
          onPointerLeave={() => { control.current.hover = false }}
        />

        <section
          className="hello"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hello-title"
          aria-hidden={!open}
        >
          <h2 id="hello-title" className="hello-title">
            <span>Interested?</span>
            <span className="hello-glow">Let’s chat.</span>
          </h2>
          <a ref={emailRef} className="hello-email" href={mailto} tabIndex={open ? 0 : -1}>
            {email ?? ' '}
          </a>
          <button type="button" className="hello-close" onClick={close} tabIndex={open ? 0 : -1}>
            Close
          </button>
        </section>
      </div>

      <div className="message" aria-hidden={open}>
        <h1 className="tagline">
          <span className="tagline-lead">Your home. Your data.</span>{' '}
          <span ref={glowRef} className="tagline-glow">Finally smart.</span>
        </h1>
        <p className="hero-lead">
          Meet Merlin, a personal assistant that lives in your home, runs the devices you
          already have, and keeps what it knows to itself.
        </p>
        <div className="hero-actions">
          <a className="pill pill-strong" href="/waitlist" tabIndex={open ? -1 : 0}>Join the waitlist</a>
          <a className="pill" href="/merlin" tabIndex={open ? -1 : 0}>Meet Merlin</a>
        </div>
      </div>
    </section>
  )
}

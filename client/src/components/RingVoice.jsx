import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Things people ask Merlin, popping up around the ring one at a time.
const ASKS = [
  'Turn off the downstairs lights.',
  'Is the front door locked?',
  'Ana’s vegetarian. Remember that for Saturday.',
  'Did Brian RSVP to my party next week?',
  'Play something calm in the kitchen.',
  'Make it a little warmer in here.',
]

// Where each bubble appears, in degrees clockwise from the right (as on screen). Beside
// the ring where there's room; on narrow screens, alternating between the bands above and
// below it (hero.css leaves space for both), so a bubble never covers the ring.
const WIDE_ANGLES = [-28, 158, -152, 22, -12, 196]
const NARROW_ANGLES = [-90, 90, -104, 76, -76, 104]
// How far out each bubble is anchored, as a fraction of the ring's slot. Must match
// the narrow breakpoint in hero.css.
const WIDE_REACH = 0.47
const NARROW_REACH = 0.44
const NARROW_QUERY = '(max-width: 900px)'

const FIRST_DELAY = 3200 // after the tagline and buttons have risen in
const HOLD = 4200 // one bubble's whole life, matching .bubble's animation
const EDGE = 16 // keep bubbles this far from the viewport's sides

const rad = (deg) => (deg * Math.PI) / 180

/**
 * What the ring hears: requests to Merlin as speech bubbles around the ring. The ring
 * turns its bright spot toward each one (via `control.attend`, see Ring.jsx).
 * Decorative, so hidden from screen readers.
 */
export default function RingVoice({ control }) {
  const [bubble, setBubble] = useState(null) // { n, text, angle }
  const ref = useRef(null)

  useEffect(() => {
    const narrowQuery = window.matchMedia(NARROW_QUERY)
    let n = 0
    const next = () => {
      if (document.hidden) return
      const narrow = narrowQuery.matches
      const angles = narrow ? NARROW_ANGLES : WIDE_ANGLES
      const i = n % ASKS.length
      const angle = rad(angles[i % angles.length])
      control.current.attend = angle
      setBubble({ n, text: ASKS[i], angle, reach: narrow ? NARROW_REACH : WIDE_REACH })
      n += 1
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      next()
      return
    }
    let interval = 0
    const start = setTimeout(() => {
      next()
      interval = setInterval(next, HOLD)
    }, FIRST_DELAY)
    return () => {
      clearTimeout(start)
      clearInterval(interval)
    }
  }, [control])

  // Keep the bubble on screen: nudge it sideways if it would cross the viewport's edge.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // Measure at full size: the pop-in animation starts the bubble scaled down. It hasn't
    // been painted yet, so pausing it here doesn't show.
    el.style.setProperty('--nudge', '0px')
    el.style.animation = 'none'
    const r = el.getBoundingClientRect()
    el.style.animation = ''
    const nudge = Math.max(0, EDGE - r.left) - Math.max(0, r.right - (window.innerWidth - EDGE))
    el.style.setProperty('--nudge', `${nudge}px`)
  }, [bubble])

  if (!bubble) return null
  const cos = Math.cos(bubble.angle)
  const sin = Math.sin(bubble.angle)
  // The corner nearest the ring gets the tail.
  const tail = `${sin < 0 ? 'bottom' : 'top'}-${cos > 0 ? 'left' : 'right'}`

  return (
    <span className="bubbles" aria-hidden="true">
      <span
        key={bubble.n}
        ref={ref}
        className={`bubble tail-${tail}`}
        style={{
          '--cos': cos.toFixed(3),
          '--sin': sin.toFixed(3),
          '--reach': bubble.reach,
        }}
      >
        {bubble.text}
      </span>
    </span>
  )
}

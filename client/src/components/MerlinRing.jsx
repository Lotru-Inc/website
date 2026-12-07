import { useRef } from 'react'
import Ring from './Ring'
import HaloDots from './HaloDots'

/**
 * The Merlin page's hero visual: the home page's ring and halo, without its speech
 * bubbles. The canvases position themselves against the nearest positioned ancestor
 * (the page header), so the halo can spread behind the headline as it does on the home
 * page.
 */
export default function MerlinRing() {
  const slotRef = useRef(null)
  const control = useRef({ hover: false, open: false, knocks: [] })

  return (
    <>
      <HaloDots slotRef={slotRef} />
      <Ring slotRef={slotRef} control={control} />
      <div className="ring-slot m-ring-slot" ref={slotRef} />
    </>
  )
}

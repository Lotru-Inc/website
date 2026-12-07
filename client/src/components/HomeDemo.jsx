import { useEffect, useRef, useState } from 'react'
import './home-demo.css'

/**
 * The Merlin page's demo: a cutaway house beside a chat styled like the Merlin app. Pick
 * a request and Merlin answers with an inline card (a device, or a camera snapshot) while
 * the house changes to match. Scripted: nothing talks to a model.
 */

const INITIAL = {
  lights: { on: true },
  speaker: { playing: false },
  thermostat: { temp: 70 },
  lock: { locked: true },
}

// The requests on offer, given the current state. `run` returns Merlin's reply, the
// inline card to show with it, and any change to the house. `activity` is what the app
// shows while Merlin works on it.
function requests(state) {
  const { lights, speaker, thermostat, lock } = state
  const warmer = thermostat.temp < 74
  return [
    {
      device: 'camera',
      text: 'Are my packages at the front door?',
      activity: 'Checking the front door camera',
      run: () => ({ reply: 'Yes, two boxes on the porch, right by the door.', card: { type: 'camera' } }),
    },
    {
      device: 'lights',
      text: lights.on ? 'Turn off the living room lights' : 'Turn on the living room lights',
      activity: lights.on ? 'Turning off the living room lights' : 'Turning on the living room lights',
      run: (s) => ({
        patch: { on: !s.on },
        reply: s.on ? 'Done, the living room lights are off.' : 'The living room lights are on.',
        card: { type: 'device', device: 'lights', on: !s.on },
      }),
    },
    {
      device: 'speaker',
      text: speaker.playing ? 'Pause the music' : 'Play something calm in the kitchen',
      activity: speaker.playing ? 'Pausing the kitchen speaker' : 'Playing music in the kitchen',
      run: (s) => ({
        patch: { playing: !s.playing },
        reply: s.playing ? 'Paused.' : 'Here’s something calm in the kitchen.',
        card: { type: 'device', device: 'speaker', on: !s.playing },
      }),
    },
    {
      device: 'thermostat',
      text: warmer ? 'Make it a little warmer' : 'Make it a little cooler',
      activity: 'Adjusting the thermostat',
      run: (s) => {
        const temp = s.temp + (warmer ? 2 : -4)
        return {
          patch: { temp },
          reply: `I’ve set the hallway to ${temp}°.`,
          card: { type: 'device', device: 'thermostat', on: true, temp, heating: warmer },
        }
      },
    },
    {
      device: 'lock',
      text: 'Is the front door locked?',
      activity: 'Checking the front door lock',
      run: (s) => ({
        reply: s.locked ? 'Yes, it’s locked.' : 'No, it’s unlocked.',
        card: { type: 'device', device: 'lock', on: s.locked },
      }),
    },
    {
      device: 'lock',
      text: lock.locked ? 'Unlock the front door' : 'Lock the front door',
      activity: lock.locked ? 'Unlocking the front door' : 'Locking the front door',
      run: (s) => ({
        patch: { locked: !s.locked },
        reply: s.locked ? 'The front door is unlocked.' : 'Locked.',
        card: { type: 'device', device: 'lock', on: !s.locked },
      }),
    },
  ]
}

const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function HomeDemo() {
  const [state, setState] = useState(INITIAL)
  const [messages, setMessages] = useState([])
  const [working, setWorking] = useState(null) // { activity } while Merlin works
  const [pulse, setPulse] = useState(null) // { device, n } to flash a device in the house
  const stateRef = useRef(state)
  stateRef.current = state
  const timers = useRef([])
  const logRef = useRef(null)

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  // Keep the newest message in view inside the transcript, without scrolling the page.
  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages, working])

  const ask = (request) => {
    if (working) return
    setMessages((m) => [...m, { from: 'you', text: request.text }].slice(-12))
    setWorking({ activity: request.activity })
    timers.current.push(
      setTimeout(
        () => {
          const current = stateRef.current[request.device]
          const { reply, card, patch } = request.run(current ?? {})
          if (patch) setState((s) => ({ ...s, [request.device]: { ...s[request.device], ...patch } }))
          setPulse((p) => ({ device: request.device, n: (p?.n ?? 0) + 1 }))
          setMessages((m) => [...m, { from: 'merlin', text: reply, card }].slice(-12))
          setWorking(null)
        },
        reduceMotion() ? 0 : 1000,
      ),
    )
  }

  return (
    <div className="hd">
      <figure className="hd-house">
        <House state={state} pulse={pulse} watching={working?.activity.includes('camera')} />
      </figure>

      <div className="hd-app">
        <div className="hd-transcript" ref={logRef} role="log" aria-live="polite" aria-label="Conversation with Merlin">
          {messages.length === 0 && !working && <p className="hd-welcome">What can I do for you?</p>}
          {messages.map((m, i) =>
            m.from === 'you' ? (
              <div key={i} className="hd-user">
                <div className="hd-bubble">{m.text}</div>
              </div>
            ) : (
              <div key={i} className="hd-assistant">
                <p>
                  <span className="visually-hidden">Merlin: </span>
                  {m.text}
                </p>
                {m.card?.type === 'camera' && <CameraCard />}
                {m.card?.type === 'device' && <DeviceCard {...m.card} />}
              </div>
            ),
          )}
          {working && (
            <p className="hd-activity" role="status">
              <span className="hd-pulse" aria-hidden="true" />
              {working.activity}
            </p>
          )}
        </div>
        <div className="hd-asks" aria-label="Try asking Merlin">
          {requests(state).map((r) => (
            <button key={r.text} type="button" className="hd-chip" onClick={() => ask(r)} disabled={Boolean(working)}>
              {r.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- inline cards, as the Merlin app shows them ---------- */

const ICONS = {
  lights: (
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
  ),
  speaker: (
    <>
      <rect x="6" y="3" width="12" height="18" rx="3" />
      <circle cx="12" cy="14" r="3" />
      <circle cx="12" cy="7.5" r="1" />
    </>
  ),
  thermostat: (
    <>
      <path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z" />
      <path d="M12 9v7" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 7.5-2" />
    </>
  ),
}

const CARD_TEXT = {
  lights: (c) => ({ name: 'Living room lights', place: 'Living room', state: c.on ? 'On' : 'Off' }),
  speaker: (c) => ({ name: 'Kitchen speaker', place: c.on ? 'Calm evening' : 'Kitchen', state: c.on ? 'Playing' : 'Paused' }),
  thermostat: (c) => ({ name: 'Thermostat', place: c.heating ? 'Hallway · Heating' : 'Hallway · Cooling', state: `${c.temp}°` }),
  lock: (c) => ({ name: 'Front door', place: 'Entrance', state: c.on ? 'Locked' : 'Unlocked' }),
}

function DeviceCard({ device, on, temp, heating }) {
  const t = CARD_TEXT[device]({ on, temp, heating })
  const icon = device === 'lock' && !on ? ICONS.unlock : ICONS[device]
  return (
    <div className={on ? 'hd-card is-on' : 'hd-card'}>
      <span className="hd-card-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">{icon}</svg>
      </span>
      <span className="hd-card-text">
        <span className="hd-card-name">{t.name}</span>
        <span className="hd-card-place">{t.place}</span>
      </span>
      <span className="hd-card-state">{t.state}</span>
      {device !== 'thermostat' && <span className="hd-switch" aria-hidden="true" />}
    </div>
  )
}

/** A snapshot from the porch camera: the door, the mat and two boxes. */
function CameraCard() {
  return (
    <figure className="hd-cam-card">
      <svg viewBox="0 0 320 180" role="img" aria-label="Front door camera: two packages on the porch by the door">
        <defs>
          <linearGradient id="hd-cam-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b2e36" />
            <stop offset="1" stopColor="#1c1d22" />
          </linearGradient>
        </defs>
        <rect width="320" height="180" fill="url(#hd-cam-sky)" />
        {/* Porch floor and the house wall */}
        <path d="M0 120 L320 104 V180 H0 Z" fill="#3a3530" />
        <path d="M0 120 L320 104" stroke="#55504a" strokeWidth="1.5" />
        <rect x="18" y="12" width="96" height="112" fill="#24201c" />
        {/* Front door */}
        <rect x="34" y="22" width="64" height="100" rx="2" fill="#4a3d32" stroke="#6b5a4a" strokeWidth="1.5" />
        <circle cx="88" cy="74" r="3" fill="#c9a86a" />
        {/* Doormat */}
        <path d="M24 132 L118 128 L124 146 L18 152 Z" fill="#5b4c3c" />
        {/* Boxes */}
        <path d="M150 112 L214 108 L218 156 L148 160 Z" fill="#b98a55" stroke="#8a6440" strokeWidth="1.5" />
        <path d="M181 110 L182 158" stroke="#e5d3a8" strokeWidth="4" opacity="0.8" />
        <path d="M164 84 L204 82 L206 110 L162 112 Z" fill="#c99a62" stroke="#8a6440" strokeWidth="1.5" />
        <path d="M184 83 L184 111" stroke="#e5d3a8" strokeWidth="3" opacity="0.8" />
        {/* A plant by the steps */}
        <ellipse cx="282" cy="132" rx="14" ry="6" fill="#2e2a26" />
        <path d="M282 130 C270 108 276 92 282 86 C288 92 294 108 282 130 Z" fill="#3e5a3a" />
      </svg>
      <figcaption>
        <span className="hd-live" aria-hidden="true" />
        Front door camera · just now
      </figcaption>
    </figure>
  )
}

/* ---------- the house ---------- */

/** The cutaway house: kitchen, living room, hallway and the front porch. */
function House({ state, pulse, watching }) {
  const { lights, speaker, thermostat, lock } = state
  const ping = (id, x, y, r = 26) =>
    pulse?.device === id && <circle key={pulse.n} className="hd-ping" cx={x} cy={y} r={r} />

  return (
    <svg className="hd-svg" viewBox="0 40 640 345" role="img" aria-label="A house with lights, a speaker, a thermostat, a front door lock and a porch camera">
      <defs>
        <radialGradient id="hd-lamp" cx="290" cy="214" r="170" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffb25c" stopOpacity="0.5" />
          <stop offset="0.55" stopColor="#ff7a59" stopOpacity="0.14" />
          <stop offset="1" stopColor="#ff7a59" stopOpacity="0" />
        </radialGradient>
        <clipPath id="hd-living">
          <rect x="200" y="170" width="180" height="200" />
        </clipPath>
      </defs>

      {/* Rooms */}
      <rect className="hd-room" x="40" y="170" width="480" height="200" />
      <g clipPath="url(#hd-living)">
        <rect className={lights.on ? 'hd-glow is-on' : 'hd-glow'} x="200" y="170" width="180" height="200" fill="url(#hd-lamp)" />
      </g>

      {/* Structure: chimney, roof, walls, ground */}
      <rect className="hd-line" x="412" y="80" width="32" height="64" />
      <path className="hd-roof" d="M20 182 L280 52 L540 182 Z" />
      <path className="hd-line hd-wall" d="M40 170 H520 V370 H40 Z M200 170 V370 M380 170 V370" />
      <path className="hd-line" d="M0 370 H640" />

      {/* Kitchen: cabinets, counter, speaker */}
      <rect className="hd-line hd-soft" x="54" y="190" width="92" height="40" rx="3" />
      <path className="hd-line hd-soft" d="M100 190 V230" />
      <rect className="hd-line hd-soft" x="52" y="300" width="138" height="70" rx="2" />
      <path className="hd-line hd-soft" d="M52 312 H190 M120 312 V370" />
      <g className={speaker.playing ? 'hd-speaker is-on' : 'hd-speaker'}>
        <rect className="hd-device" x="150" y="262" width="28" height="38" rx="6" />
        <circle className="hd-line" cx="164" cy="274" r="4" />
        <circle className="hd-line" cx="164" cy="289" r="7" />
        <path className="hd-wave w1" d="M188 270 q8 11 0 22" />
        <path className="hd-wave w2" d="M196 262 q14 19 0 38" />
        <path className="hd-wave w3" d="M138 270 q-8 11 0 22" />
      </g>
      {ping('speaker', 164, 281)}

      {/* Living room: pendant lamp, picture, couch with side table */}
      <path className="hd-line hd-soft" d="M290 170 V198" />
      <path className={lights.on ? 'hd-lamp is-on' : 'hd-lamp'} d="M272 214 L280 198 H300 L308 214 Z" />
      <rect className="hd-line hd-soft" x="268" y="232" width="44" height="30" rx="2" />
      <g className="hd-couch">
        {/* backrest, then two seat cushions, arms and legs */}
        <path className="hd-line hd-soft" d="M240 340 V320 q0 -6 6 -6 H334 q6 0 6 6 V340" />
        <path className="hd-line hd-soft" d="M236 352 V342 q0 -4 4 -4 H340 q4 0 4 4 V352 Z M290 338 V352" />
        <path className="hd-line hd-soft" d="M226 358 V334 q0 -6 6 -6 h4 q6 0 6 6 V358 Z M338 358 V334 q0 -6 6 -6 h4 q6 0 6 6 V358 Z" />
        <path className="hd-line hd-soft" d="M232 358 H348 M236 358 V366 M344 358 V366" />
      </g>
      <path className="hd-line hd-soft" d="M362 340 H376 M369 340 V370" />
      {ping('lights', 290, 210, 30)}

      {/* Hallway: thermostat, console, front door with its lock */}
      <circle className="hd-device hd-thermo" cx="430" cy="250" r="17" />
      <text className="hd-temp" x="430" y="255" textAnchor="middle">{thermostat.temp}°</text>
      {ping('thermostat', 430, 250)}
      <path className="hd-line hd-soft" d="M396 320 H452 M402 320 V370 M446 320 V370" />
      <g className={lock.locked ? 'hd-doorway' : 'hd-doorway is-open'}>
        {/* The door swings open a little when unlocked, showing the gap behind it. */}
        <rect className="hd-gap" x="472" y="256" width="44" height="114" />
        <path className="hd-door" d={lock.locked ? 'M472 256 H516 V370 H472 Z' : 'M472 256 L500 262 V364 L472 370 Z'} />
        <rect className="hd-frame" x="472" y="256" width="44" height="114" rx="2" />
      </g>
      <g className={lock.locked ? 'hd-lock' : 'hd-lock is-open'} transform="translate(480 300)">
        <path className="hd-shackle" d={lock.locked ? 'M3 8 V3 a5 5 0 0 1 10 0 V8' : 'M3 8 V3 a5 5 0 0 1 10 0 V1'} />
        <rect className="hd-lock-body" x="0" y="8" width="16" height="13" rx="3" />
      </g>
      {ping('lock', 488, 310)}

      {/* Porch: steps, packages, camera */}
      <path className="hd-line hd-soft" d="M520 360 H600 M520 350 H580" />
      <g className="hd-packages">
        <rect className="hd-box" x="560" y="324" width="44" height="36" rx="2" />
        <path className="hd-tape" d="M582 324 V360" />
        <rect className="hd-box" x="570" y="302" width="26" height="22" rx="2" />
        <path className="hd-tape" d="M583 302 V324" />
      </g>
      <g className={watching ? 'hd-cam is-watching' : 'hd-cam'}>
        <path className="hd-fov" d="M540 222 L620 300 L556 340 Z" />
        <path className="hd-line" d="M520 214 H530" />
        <rect className="hd-device" x="530" y="206" width="22" height="16" rx="4" />
        <circle className="hd-rec" cx="546" cy="214" r="2.5" />
      </g>
      {ping('camera', 541, 214, 22)}
    </svg>
  )
}

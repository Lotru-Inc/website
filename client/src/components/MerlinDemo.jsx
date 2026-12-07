import { useEffect, useId, useRef, useState } from 'react'
import './merlin-demo.css'

/**
 * A scripted preview of Merlin's device access: choose what Merlin can reach, then ask
 * it to do things and see how the answer changes. Nothing here talks to a model.
 *
 * It mirrors the real design: access is per device and deny by default, a device Merlin
 * can only see is read-only, and a hidden device doesn't exist as far as Merlin knows.
 */

const ACCESS = [
  { id: 'hidden', label: 'Hidden' },
  { id: 'see', label: 'See' },
  { id: 'control', label: 'Control' },
]

const INITIAL = {
  lights: { access: 'control', on: true },
  speaker: { access: 'control', playing: false },
  thermostat: { access: 'control', temp: 70 },
  lock: { access: 'see', locked: true },
  camera: { access: 'hidden', on: true },
}

// What each device looks like, how its state reads, and what Merlin says when it can't
// reach it. `hiddenReply` never names the device: Merlin doesn't know it exists.
const DEVICES = {
  lights: {
    name: 'Lights',
    room: 'Living room',
    status: (s) => (s.on ? 'On' : 'Off'),
    active: (s) => s.on,
    seen: (s) => `the living room lights are ${s.on ? 'on' : 'off'}`,
    hiddenReply: 'I don’t have access to any lights in the living room.',
  },
  speaker: {
    name: 'Speaker',
    room: 'Kitchen',
    status: (s) => (s.playing ? 'Playing' : 'Paused'),
    active: (s) => s.playing,
    seen: (s) => `the kitchen speaker is ${s.playing ? 'playing' : 'paused'}`,
    hiddenReply: 'I don’t have access to a speaker in the kitchen.',
  },
  thermostat: {
    name: 'Thermostat',
    room: 'Hallway',
    status: (s) => `${s.temp}°`,
    active: () => true,
    seen: (s) => `the thermostat is set to ${s.temp}°`,
    hiddenReply: 'I don’t have access to a thermostat.',
  },
  lock: {
    name: 'Front door lock',
    room: 'Entrance',
    status: (s) => (s.locked ? 'Locked' : 'Unlocked'),
    active: (s) => s.locked,
    seen: (s) => `the front door is ${s.locked ? 'locked' : 'unlocked'}`,
    hiddenReply: 'I don’t have access to any door locks.',
  },
  camera: {
    name: 'Camera',
    room: 'Office',
    status: (s) => (s.on ? 'Recording' : 'Off'),
    active: (s) => s.on,
    seen: (s) => `the office camera is ${s.on ? 'on' : 'off'}`,
    hiddenReply: 'I don’t have access to any cameras.',
  },
}

// The requests on offer, given the current state. `change` returns the new device state
// and Merlin's reply when it has control; requests without `change` only read.
function requests(state) {
  const { lights, speaker, thermostat, lock } = state
  const warmer = thermostat.temp < 74
  return [
    {
      device: 'lights',
      text: lights.on ? 'Turn off the living room lights' : 'Turn on the living room lights',
      change: (s) => [{ on: !s.on }, s.on ? 'Done. The living room lights are off.' : 'Living room lights are on.'],
    },
    {
      device: 'speaker',
      text: speaker.playing ? 'Pause the music in the kitchen' : 'Play some jazz in the kitchen',
      change: (s) => [{ playing: !s.playing }, s.playing ? 'Paused.' : 'Playing jazz in the kitchen.'],
    },
    {
      device: 'thermostat',
      text: warmer ? 'Make it a little warmer' : 'Make it a little cooler',
      change: (s) => {
        const temp = s.temp + (warmer ? 2 : -4)
        return [{ temp }, `Set the hallway to ${temp}°.`]
      },
    },
    {
      device: 'lock',
      text: 'Is the front door locked?',
      read: (s) => (s.locked ? 'Yes, it’s locked.' : 'No, it’s unlocked.'),
    },
    {
      device: 'lock',
      text: lock.locked ? 'Unlock the front door' : 'Lock the front door',
      change: (s) => [{ locked: !s.locked }, s.locked ? 'The front door is unlocked.' : 'Locked.'],
    },
    {
      device: 'camera',
      text: 'Is the office camera on?',
      read: (s) => (s.on ? 'Yes, it’s recording.' : 'No, it’s off.'),
    },
  ]
}

// Merlin's answer to `request`, and the device's new state if anything changed.
function respond(request, device) {
  const info = DEVICES[request.device]
  if (device.access === 'hidden') return { reply: info.hiddenReply }
  if (request.read) return { reply: request.read(device) }
  if (device.access === 'see') {
    return {
      reply: `I can see ${info.seen(device)}, but I don’t have permission to change it. Switch me to Control if you’d like me to.`,
    }
  }
  const [patch, reply] = request.change(device)
  return { reply, patch }
}

const GREETING = {
  from: 'merlin',
  text: 'Try asking me something below. Then change what I can reach and ask again.',
}

export default function MerlinDemo() {
  const [state, setState] = useState(INITIAL)
  const stateRef = useRef(state)
  stateRef.current = state
  const [messages, setMessages] = useState([GREETING])
  const [thinking, setThinking] = useState(false)
  const logRef = useRef(null)
  const timer = useRef(0)
  const uid = useId()

  // Keep the newest message in view inside the log, without scrolling the page.
  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages, thinking])

  useEffect(() => () => clearTimeout(timer.current), [])

  const setAccess = (id, access) => setState((s) => ({ ...s, [id]: { ...s[id], access } }))

  const ask = (request) => {
    if (thinking) return
    setMessages((m) => [...m, { from: 'you', text: request.text }].slice(-8))
    setThinking(true)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    timer.current = setTimeout(() => {
      // Answer from the state as it is now: access may have changed while "typing".
      const { reply, patch } = respond(request, stateRef.current[request.device])
      if (patch) setState((s) => ({ ...s, [request.device]: { ...s[request.device], ...patch } }))
      setMessages((m) => [...m, { from: 'merlin', text: reply }].slice(-8))
      setThinking(false)
    }, reduce ? 0 : 650)
  }

  const reset = () => {
    clearTimeout(timer.current)
    setThinking(false)
    setState(INITIAL)
    setMessages([GREETING])
  }

  return (
    <div className="demo">
      <div className="demo-devices">
        <div className="demo-head">
          <span className="demo-title">What Merlin can reach</span>
          <span className="demo-sub">Chosen by you, device by device</span>
        </div>
        <ul className="demo-list">
          {Object.entries(DEVICES).map(([id, info]) => {
            const device = state[id]
            return (
              <li key={id} className={`demo-row is-${device.access}`}>
                <span className="demo-device">
                  <span className="demo-name">{info.name}</span>
                  <span className="demo-meta">
                    {info.room}
                    <span className={info.active(device) ? 'demo-state is-active' : 'demo-state'}>
                      {info.status(device)}
                    </span>
                  </span>
                </span>
                <fieldset className="demo-access">
                  <legend className="visually-hidden">What Merlin can do with the {info.room.toLowerCase()} {info.name.toLowerCase()}</legend>
                  {ACCESS.map((a) => (
                    <label key={a.id} className={device.access === a.id ? `seg is-on is-${a.id}` : 'seg'}>
                      <input
                        type="radio"
                        name={`${uid}-${id}`}
                        value={a.id}
                        checked={device.access === a.id}
                        onChange={() => setAccess(id, a.id)}
                      />
                      {a.label}
                    </label>
                  ))}
                </fieldset>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="demo-chat">
        <div className="demo-log" ref={logRef} role="log" aria-live="polite" aria-label="Conversation with Merlin">
          {messages.map((m, i) => (
            <p key={i} className={`demo-bubble from-${m.from}`}>
              <span className="visually-hidden">{m.from === 'you' ? 'You: ' : 'Merlin: '}</span>
              {m.text}
            </p>
          ))}
          {thinking && (
            <p className="demo-bubble from-merlin demo-typing" aria-label="Merlin is replying">
              <span /><span /><span />
            </p>
          )}
        </div>
        <div className="demo-asks">
          <span className="demo-asks-label">Ask Merlin</span>
          <div className="demo-chips">
            {requests(state).map((r) => (
              <button key={r.text} type="button" className="demo-chip" onClick={() => ask(r)} disabled={thinking}>
                {r.text}
              </button>
            ))}
          </div>
        </div>
        <div className="demo-foot">
          <span>A scripted preview. Merlin is in development.</span>
          <button type="button" className="demo-reset" onClick={reset}>Start over</button>
        </div>
      </div>
    </div>
  )
}

import type { APIRoute } from 'astro'
import { RESEND_API_KEY, RESEND_WAITLIST_SEGMENT_ID } from 'astro:env/server'
import { Resend } from 'resend'

// Runs as a Vercel function; every other page is static.
export const prerender = false

// Deliberately loose: the browser's type="email" check does the rest, and Resend
// validates again. This only rejects obvious junk.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Result = { ok: true } | { ok: false; error: 'invalid' | 'unavailable' | 'busy' }

// A brake on scripts: at most LIMIT sign-ups per address every WINDOW_MS. It is kept in
// this function instance's memory, so it only slows a caller that keeps hitting the same
// warm instance. It is not a real rate limit (that belongs in the Vercel firewall), and
// it doesn't stop someone signing up an address that isn't theirs (that needs a
// confirmation email).
const LIMIT = 5
const WINDOW_MS = 10 * 60 * 1000
const recent = new Map<string, number[]>()

function tooMany(who: string, now = Date.now()) {
  const times = (recent.get(who) ?? []).filter((t) => now - t < WINDOW_MS)
  if (times.length >= LIMIT) {
    recent.set(who, times)
    return true
  }
  times.push(now)
  recent.set(who, times)
  // Don't let the map grow without bound.
  if (recent.size > 5000) {
    for (const [key, list] of recent) if (now - list[list.length - 1] > WINDOW_MS) recent.delete(key)
  }
  return false
}

/**
 * Adds an email address to the waitlist (a Resend contact).
 *
 * Accepts a normal form post (works without JavaScript: redirects to /waitlist/joined)
 * or a fetch with `Accept: application/json` (answers with JSON).
 */
export const POST: APIRoute = async ({ request, redirect, clientAddress }) => {
  const wantsJson = request.headers.get('accept')?.includes('application/json')
  const reply = (result: Result) => {
    if (wantsJson) {
      const status = result.ok ? 200 : { invalid: 400, busy: 429, unavailable: 503 }[result.error]
      return Response.json(result, { status })
    }
    // Without JavaScript there's nothing to read a query string, so a failure lands on
    // an anchor that CSS reveals (see pages/waitlist/index.astro): one for an address
    // to correct, one for a problem on our side.
    if (result.ok) return redirect('/waitlist/joined', 303)
    return redirect(result.error === 'invalid' ? '/waitlist#try-again' : '/waitlist#try-later', 303)
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return reply({ ok: false, error: 'invalid' })
  }

  // Honeypot: a field people never see. Bots that fill it get a quiet success. Its name
  // means nothing on purpose, so a browser's autofill has no reason to fill it for a
  // real person (see WaitlistForm.astro).
  if (String(form.get('lotru_hp') ?? '').trim()) return reply({ ok: true })

  const email = String(form.get('email') ?? '').trim().toLowerCase()
  if (email.length > 320 || !EMAIL.test(email)) return reply({ ok: false, error: 'invalid' })

  let who = 'unknown'
  try {
    who = clientAddress
  } catch {
    // No address available (some local setups): everyone shares one allowance.
  }
  if (tooMany(who)) return reply({ ok: false, error: 'busy' })

  if (!RESEND_API_KEY) {
    if (import.meta.env.DEV) {
      console.info(`[waitlist] RESEND_API_KEY is not set; would add ${email}`)
      return reply({ ok: true })
    }
    console.error('[waitlist] RESEND_API_KEY is not set')
    return reply({ ok: false, error: 'unavailable' })
  }

  const resend = new Resend(RESEND_API_KEY)
  const { error } = await resend.contacts.create({
    email,
    unsubscribed: false,
    ...(RESEND_WAITLIST_SEGMENT_ID ? { segments: [{ id: RESEND_WAITLIST_SEGMENT_ID }] } : {}),
  })

  if (error && /already exists/i.test(error.message)) {
    // Signing up twice is fine. But the address may be a contact from somewhere else
    // that isn't on the waitlist yet, so put it there before saying it is.
    if (RESEND_WAITLIST_SEGMENT_ID) {
      const added = await resend.contacts.segments.add({ email, segmentId: RESEND_WAITLIST_SEGMENT_ID })
      if (added.error) console.error(`[waitlist] Resend ${added.error.name}: ${added.error.message}`)
    }
    return reply({ ok: true })
  }

  if (error) {
    console.error(`[waitlist] Resend ${error.name}: ${error.message}`)
    // Only blame the address when Resend does: its other validation errors (a wrong
    // segment id, say) are ours to fix, not the visitor's.
    const theirs = error.name === 'validation_error' && /email/i.test(error.message)
    return reply({ ok: false, error: theirs ? 'invalid' : 'unavailable' })
  }

  return reply({ ok: true })
}

import type { APIRoute } from 'astro'
import { RESEND_API_KEY, RESEND_WAITLIST_SEGMENT_ID } from 'astro:env/server'
import { Resend } from 'resend'

// Runs as a Vercel function; every other page is static.
export const prerender = false

// Deliberately loose: the browser's type="email" check does the rest, and Resend
// validates again. This only rejects obvious junk.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Result = { ok: true } | { ok: false; error: 'invalid' | 'unavailable' }

/**
 * Adds an email address to the waitlist (a Resend contact).
 *
 * Accepts a normal form post (works without JavaScript: redirects to /waitlist/joined)
 * or a fetch with `Accept: application/json` (answers with JSON).
 */
export const POST: APIRoute = async ({ request, redirect }) => {
  const wantsJson = request.headers.get('accept')?.includes('application/json')
  const reply = (result: Result) => {
    if (wantsJson) {
      const status = result.ok ? 200 : result.error === 'invalid' ? 400 : 503
      return Response.json(result, { status })
    }
    // Without JavaScript there's nothing to read a query string, so a failure lands on
    // an anchor that CSS reveals (see pages/waitlist/index.astro).
    return redirect(result.ok ? '/waitlist/joined' : '/waitlist#try-again', 303)
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return reply({ ok: false, error: 'invalid' })
  }

  // Honeypot: a field people never see. Bots that fill it get a quiet success.
  if (String(form.get('company') ?? '').trim()) return reply({ ok: true })

  const email = String(form.get('email') ?? '').trim().toLowerCase()
  if (email.length > 320 || !EMAIL.test(email)) return reply({ ok: false, error: 'invalid' })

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

  // Signing up twice is fine: they're already on the list.
  if (error && !/already exists/i.test(error.message)) {
    console.error(`[waitlist] Resend ${error.name}: ${error.message}`)
    return reply({ ok: false, error: error.name === 'validation_error' ? 'invalid' : 'unavailable' })
  }

  return reply({ ok: true })
}

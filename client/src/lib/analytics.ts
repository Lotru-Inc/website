// Site analytics, via PostHog (US cloud). It only runs on the production deployment with
// POSTHOG_KEY set, so `pnpm dev` and Vercel preview deployments don't add to the numbers.
//
// Events go to /ingest on our own domain, which vercel.json forwards to PostHog. Ad
// blockers block PostHog's own domain, so sending there directly would miss many visits.
//
// What it collects: pageviews, page leaves, clicks (autocapture) and the events passed to
// `track`. Session replay is off. Never pass an email address or other personal details
// to `track`.
import type { PostHog } from 'posthog-js'
import { POSTHOG_KEY, VERCEL_ENV } from 'astro:env/client'

let client: Promise<PostHog | null> | undefined

function load() {
  if (!POSTHOG_KEY || VERCEL_ENV !== 'production') return Promise.resolve(null)
  // Loaded on its own, after the page, so it never holds up rendering.
  client ??= import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(POSTHOG_KEY!, {
        api_host: '/ingest',
        ui_host: 'https://us.posthog.com',
        // Pin PostHog's default settings to a date, so an upgrade doesn't change them.
        defaults: '2026-08-30',
        // Anonymous visitors stay anonymous: no person profiles, since we never identify.
        person_profiles: 'identified_only',
        disable_session_recording: true,
      })
      return posthog
    })
    .catch(() => null)
  return client
}

/** Starts analytics on this page. Called once, from the layout. */
export function startAnalytics() {
  void load()
}

/** Records a custom event. A no-op outside production. */
export function track(event: string, properties?: Record<string, string | number | boolean>) {
  void load().then((posthog) => posthog?.capture(event, properties))
}

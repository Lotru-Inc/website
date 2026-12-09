// @ts-check
import { defineConfig, envField } from 'astro/config'
import mdx from '@astrojs/mdx'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import vercel from '@astrojs/vercel'
import { SITE } from './src/lib/site.js'
import { brandFiles } from './src/brand/integration.js'

// Extra hostnames the dev server answers to, for opening it from another device. They
// are personal, so they come from DEV_ALLOWED_HOSTS (comma-separated) in an untracked
// client/.env.local, not from this file.
try {
  process.loadEnvFile(new URL('./.env.local', import.meta.url))
} catch {
  // No .env.local: the dev server answers on localhost only.
}
const lanHosts = (process.env.DEV_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean)

// Pages are static. Only routes that opt out with `export const prerender = false`
// (the waitlist API) run as Vercel functions.
export default defineConfig({
  site: SITE,
  trailingSlash: 'never',
  // Fetch a page when its link is hovered or focused, so navigation feels instant.
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  adapter: vercel(),
  env: {
    schema: {
      // Waitlist sign-ups are stored as Resend contacts. Set the key in the Vercel project;
      // without it, sign-ups fail in production.
      RESEND_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Optional: also add each sign-up to this Resend segment.
      RESEND_WAITLIST_SEGMENT_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      // The PostHog project key, set in the Vercel project. It is public by design (it can
      // only send events), so it ships in the page. Without it, analytics are off.
      POSTHOG_KEY: envField.string({ context: 'client', access: 'public', optional: true }),
      // Set by Vercel at build time. Analytics only run on 'production'.
      VERCEL_ENV: envField.enum({
        context: 'client',
        access: 'public',
        values: ['production', 'preview', 'development'],
        optional: true,
      }),
    },
  },
  integrations: [
    brandFiles(),
    mdx(),
    react(),
    sitemap({
      // Not for search engines: the brand kit is noindex, and the waitlist confirmation.
      filter: (page) => !/\/(brand|waitlist\/joined)(\/|$)/.test(new URL(page).pathname),
    }),
  ],
  server: { port: 3000, allowedHosts: lanHosts },
  vite: {
    preview: { allowedHosts: lanHosts },
  },
})

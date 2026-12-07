// @ts-check
import { defineConfig, envField } from 'astro/config'
import mdx from '@astrojs/mdx'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import vercel from '@astrojs/vercel'
import { SITE } from './src/lib/site.js'
import { brandFiles } from './src/brand/integration.js'

const lanHosts = ['paloaltolin.home.alextac.com']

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
      // Waitlist sign-ups are stored as Resend contacts. Set both in the Vercel project.
      RESEND_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Optional: also add each sign-up to this Resend segment.
      RESEND_WAITLIST_SEGMENT_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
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

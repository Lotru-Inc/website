import type { APIRoute } from 'astro'
import { SITE } from '../lib/site.js'

export const GET: APIRoute = () =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap-index.xml', SITE).href}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })

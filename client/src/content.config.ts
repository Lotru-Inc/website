import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'

// Blog posts: src/content/blog/<slug>.md(x). The blog and its nav link appear once
// there is at least one published post (see lib/content.ts).
const blog = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    author: z.string().default('Lotru'),
    draft: z.boolean().default(false),
  }),
})

// Open roles: src/content/jobs/<slug>.md(x). Unpublish a role by deleting it or
// setting `open: false`. Once an ATS like Ashby is in place, this collection can be
// swapped for a loader that reads its public job board API.
const jobs = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/jobs' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    team: z.string(),
    location: z.string(),
    type: z.enum(['Full-time', 'Part-time', 'Contract', 'Internship']).default('Full-time'),
    // Where "Apply" goes. Defaults to an email to the contact address.
    applyUrl: z.url().optional(),
    open: z.boolean().default(true),
    posted: z.coerce.date(),
  }),
})

export const collections = { blog, jobs }

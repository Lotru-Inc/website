import { getCollection } from 'astro:content'

// Drafts show in `astro dev` so they can be previewed, and never ship.
const visible = (draft: boolean) => import.meta.env.DEV || !draft

// Every page asks for these (for the nav), so a build reads each collection once. In
// dev, read fresh each time so new files show up without a restart.
const once = <T>(load: () => Promise<T>) => {
  let cached: Promise<T> | undefined
  return () => (import.meta.env.DEV ? load() : (cached ??= load()))
}

export const getPosts = once(async () => {
  const posts = await getCollection('blog', ({ data }) => visible(data.draft))
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())
})

export const getOpenRoles = once(async () => {
  const roles = await getCollection('jobs', ({ data }) => data.open)
  return roles.sort((a, b) => a.data.team.localeCompare(b.data.team) || a.data.title.localeCompare(b.data.title))
})

export const formatDate = (date: Date) =>
  date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })

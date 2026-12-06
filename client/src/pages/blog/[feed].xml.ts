// lotru.com/blog/rss.xml, generated only once there are published posts.
import rss from '@astrojs/rss'
import type { APIRoute, GetStaticPaths } from 'astro'
import { getPosts } from '../../lib/content'
import { SITE } from '../../lib/site.js'

export const getStaticPaths = (async () => {
  const posts = await getPosts()
  return posts.length ? [{ params: { feed: 'rss' } }] : []
}) satisfies GetStaticPaths

export const GET: APIRoute = async () => {
  const posts = await getPosts()
  return rss({
    title: 'Lotru blog',
    description: 'News and notes from Lotru, the team building Merlin.',
    site: SITE,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.date,
      link: `/blog/${post.id}`,
    })),
  })
}

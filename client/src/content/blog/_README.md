# Blog posts

Add a post as `<slug>.md` or `<slug>.mdx` in this folder. It's published at `/blog/<slug>`. Files starting with `_` (like this one) are ignored.

The blog, its nav and footer links, and `/blog/rss.xml` only exist once there's at least one published post.

```md
---
title: Introducing Merlin
description: One or two sentences for the post list, search results and link previews.
date: 2027-01-15
# Optional:
updated: 2027-01-20
author: Alex Tacescu   # defaults to "Lotru"
draft: true           # visible in `pnpm dev`, never published
---

Write the post in Markdown. In `.mdx` files you can also import and use components.
```

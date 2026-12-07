# Lotru Website

lotru.com, built with [Astro](https://astro.build) and deployed on Vercel. The site lives in `client/`.

Needs Node 24 (Astro 7 requires 22.23.4 or later) and pnpm. Run `pnpm dev`, or `pnpm build` to build into `client/.vercel/output`.

PNG, JPG, and JPEG images are stored with Git LFS. Install Git LFS and run `git lfs install` before adding images; run `git lfs pull` to download existing images after cloning.

## Pages

| Path | Source |
|---|---|
| `/` | `src/components/HomePage.astro`. The ring (`Ring.jsx`, in the `Hero.jsx` React island) links to `/merlin`. |
| `/merlin`, `/about`, `/careers`, `/waitlist` | `src/pages/` |
| `/blog`, `/blog/<slug>`, `/blog/rss.xml` | Posts in `src/content/blog/`. None of these pages, or the Blog links, exist until there's a published post. |
| `/careers/<slug>` | Roles in `src/content/jobs/`. With none open, `/careers` asks people to introduce themselves. |
| `/brand` | See below. |

The content folders each have a `_README.md` with the frontmatter to use.

Styles use the `--lotru-*` tokens generated from `src/brand/brand.data.js`, so the site and the brand kit can't drift apart. The site is dark only; the light tokens are for the brand kit.

## Waitlist

The forms post to `/api/waitlist` (`src/pages/api/waitlist.ts`), the only server-rendered route, which adds the address as a [Resend](https://resend.com) contact. Set these in the Vercel project:

- `RESEND_API_KEY` (required in production; without it, sign-ups fail with an error)
- `RESEND_WAITLIST_SEGMENT_ID` (optional: also add each sign-up to this segment)

In `pnpm dev` without a key, sign-ups are logged to the terminal instead.

## Brand page

`/brand` is deliberately unlinked from the site and marked `noindex`. Edit `client/src/brand/brand.data.js`: the page, `brand.md`, `brand.json`, `tokens.css` and `llms.txt` are all generated from it at build time. Logos and fonts are published from `client/public/brand/`. Its PNG downloads need Git LFS enabled in the Vercel project.

`brand/build_logo.py` regenerates the logo files and `brand/build_og.py` the social preview image (`client/public/og.png`).

# Lotru Website

lotru.com, built with [Astro](https://astro.build) and deployed on Vercel. The site lives in `client/`.

Needs Node 26 (Astro 7 requires 22.23.4 or later) and pnpm. Install the dependencies once with `pnpm --dir client install`, then run `pnpm dev`, or `pnpm build` to build into `client/.vercel/output`.

To open the dev server from another device, list its hostnames in an untracked `client/.env.local` as `DEV_ALLOWED_HOSTS=host1,host2`.

PNG, JPG, and JPEG images are stored with Git LFS. Install Git LFS and run `git lfs install` before adding images; run `git lfs pull` to download existing images after cloning.

## Deploys

- **main → [preview.lotru.com](https://preview.lotru.com).** Every merge to `main` deploys there. Preview is password protected and sends `noindex`, so it's safe to share drafts.
- **Releases → [lotru.com](https://lotru.com).** Publishing a full GitHub release (not a draft or prerelease, though promoting a prerelease to full counts) runs `.github/workflows/release.yml`, which moves the `production` branch to the release's tag. Vercel deploys production from that branch. The tag has to be on `main`, so anything released has already been on preview, and a release never moves production backwards.
- **Pull requests** get their own Vercel preview URL, as before.

To ship: check preview, then create a release (for example `gh release create v1.3.0 --generate-notes`). To roll back to an older release, run the Release workflow by hand with that tag. To rebuild the current release (say, after changing an environment variable), use Redeploy on it in Vercel. Don't push to `production` directly, and avoid Vercel's Instant Rollback: until it's undone in Vercel, new releases build but don't go live.

Preview uses the Vercel **Preview** environment variables. Without `RESEND_API_KEY` set for Preview, the waitlist form there shows an error. With it, test sign-ups become real Resend contacts, so give Preview its own `RESEND_WAITLIST_SEGMENT_ID` to keep them apart.

This also depends on Vercel project settings, which the repo can't hold:

- Vercel → Settings → Git: Production Branch is `production`.
- Vercel → Settings → Domains: `preview.lotru.com` is connected to the Preview environment, Git branch `main`.
- Vercel → Settings → Deployment Protection: Standard Protection with Password Protection.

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

The route has a honeypot field and a small per-address brake, but no real rate limit and no confirmation email. Add a rate limit rule for `/api/waitlist` in the Vercel firewall before driving traffic to it.

In `pnpm dev` without a key, sign-ups are logged to the terminal instead.

## Analytics

[PostHog](https://posthog.com) (US cloud) records pageviews, clicks, and two events from the waitlist forms: `waitlist_joined` and `waitlist_failed` (with the error). Session replay is off, and email addresses are never sent. The setup is in `src/lib/analytics.ts`.

It runs only on the production deployment, and only when `POSTHOG_KEY` (the project API key) is set in the Vercel project. Local dev and preview deployments send nothing. Events go to `/ingest` on lotru.com, which `vercel.json` forwards to PostHog, so ad blockers don't drop them.

## Brand page

`/brand` is deliberately unlinked from the site and marked `noindex`. Edit `client/src/brand/brand.data.js`: the page, `brand.md`, `brand.json`, `tokens.css` and `llms.txt` are all generated from it at build time. Logos and fonts are published from `client/public/brand/`. Its PNG downloads need Git LFS enabled in the Vercel project.

`brand/build_logo.py` regenerates the two wordmark SVGs and the geometry the site's `<Logo />` draws from. The PNG downloads and the standalone ring marks in `client/public/brand/logos/` are separate files: re-export them after changing the logo. `brand/build_og.py` builds the social preview image (`client/public/og.png`) from the wordmark PNG, so run it after that.

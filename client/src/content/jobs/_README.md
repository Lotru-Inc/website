# Open roles

Add a role as `<slug>.md` in this folder. It's listed on `/careers` and gets its own page at `/careers/<slug>`. Files starting with `_` (like this one) are ignored. With no open roles, `/careers` invites people to introduce themselves instead.

```md
---
title: Founding Engineer, Home
summary: One sentence shown in the list of roles.
team: Engineering
location: Remote (US)
type: Full-time          # Full-time, Part-time, Contract or Internship
posted: 2027-01-15
# Optional:
applyUrl: https://jobs.ashbyhq.com/lotru/...   # defaults to an email to hello@
open: false                                     # hide without deleting
---

## What you'll do

The role description, in Markdown.
```

When an applicant tracking system like Ashby is set up, this collection can be swapped for a loader that reads its public job board API, with no change to the pages.

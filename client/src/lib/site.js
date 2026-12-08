// Site-wide constants. Plain JS so astro.config.mjs can import it too.

export const SITE = 'https://lotru.com'

export const NAME = 'Lotru'
export const TAGLINE = 'Your home. Your data. Finally smart.'
export const DESCRIPTION =
  'Lotru is building Merlin, a personal assistant that lives in your home, runs on hardware you own, and keeps what it knows private.'

// The contact address is assembled in the browser so it never appears verbatim in the
// HTML (see components/Email.astro).
export const EMAIL_USER = 'hello'
export const EMAIL_DOMAIN = 'lotru.com'

// Companies the team has worked at, shown as logos on the about page. Add a company
// here once, then list its id under any person in pages/about.astro.
//
// Each logo is an SVG in assets/companies/ with fill="currentColor" and a viewBox cropped
// to the mark. It shows in the company's brand `color` (left out for black-and-white
// marks, which show in white). Parts with class="ink" always stay white, for
// marks with a black or white wordmark beside a coloured element. `scale` evens out marks
// that look small or large at the same height.
//
// Descriptions use each company's own wording, from its website or official materials,
// and say what the company does rather than quote a mission statement, which can change.
// The company name in the hover card links to `url`.

import spacex from '../assets/companies/spacex.svg?raw'
import inversion from '../assets/companies/inversion.svg?raw'
import tesla from '../assets/companies/tesla.svg?raw'
import amazonRobotics from '../assets/companies/amazon-robotics.svg?raw'

export const COMPANIES = {
  spacex: {
    name: 'SpaceX',
    url: 'https://www.spacex.com',
    about: 'SpaceX designs, manufactures and launches advanced rockets and spacecraft.',
    logo: spacex,
    scale: 1,
    // Black and white only, so it shows in the page's text colour.
  },
  inversion: {
    name: 'Inversion Space',
    url: 'https://www.inversionspace.com',
    about:
      'Inversion is an aerospace and defense company pioneering advanced reentry technology to enable next-generation capabilities from space.',
    logo: inversion,
    // Black and white only, so it shows in the page's text colour.
    scale: 1.05,
  },
  tesla: {
    name: 'Tesla',
    url: 'https://www.tesla.com',
    about: 'Tesla designs and manufactures electric vehicles and energy generation and storage systems.',
    logo: tesla,
    color: '#E31937',
    scale: 1.05,
  },
  'amazon-robotics': {
    name: 'Amazon Robotics',
    // amazonrobotics.com now goes to an employee login.
    url: 'https://www.aboutamazon.com/news/tag/robotics',
    about: 'Amazon is the world’s largest manufacturer and operator of mobile robotics.',
    logo: amazonRobotics,
    color: '#FF9900', // the smile; the letters are "ink"
    scale: 1.1,
  },
}

/** Looks up companies by id, failing the build on a typo rather than dropping a logo. */
export function getCompanies(ids) {
  return ids.map((id) => {
    const company = COMPANIES[id]
    if (!company) throw new Error(`Unknown company "${id}". Add it to lib/companies.js.`)
    return { id, ...company }
  })
}

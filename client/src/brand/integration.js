// Fails the build when brand.data.js names a logo or font file that isn't published in
// public/brand, so a typo never ships as a dead download link on /brand.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fonts, logos } from './brand.data.js'

export function brandFiles() {
  return {
    name: 'lotru-brand-files',
    hooks: {
      'astro:config:done': ({ config }) => {
        const dir = new URL('brand/', config.publicDir)
        const published = [
          ...logos.flatMap((l) => l.files.map((f) => f.file)),
          ...fonts.flatMap((f) => [f.file, f.licenseFile]),
        ]
        const missing = published.filter((f) => !existsSync(fileURLToPath(new URL(f, dir))))
        if (missing.length) throw new Error(`Brand page references missing files: ${missing.join(', ')}`)
      },
    },
  }
}

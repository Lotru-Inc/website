// The brand kit's machine-readable files: /brand/brand.md, brand.json, tokens.css and
// llms.txt, generated at build time from src/brand/brand.data.js.
import type { APIRoute, GetStaticPaths } from 'astro'
import { brandJson, brandMd, llmsTxt, tokensCss } from '../../brand/render-data.js'

const FILES: Record<string, { type: string; render: () => string }> = {
  'brand.md': { type: 'text/markdown; charset=utf-8', render: brandMd },
  'brand.json': { type: 'application/json; charset=utf-8', render: brandJson },
  'tokens.css': { type: 'text/css; charset=utf-8', render: tokensCss },
  'llms.txt': { type: 'text/plain; charset=utf-8', render: llmsTxt },
}

export const getStaticPaths = (() =>
  Object.keys(FILES).map((file) => ({ params: { file } }))) satisfies GetStaticPaths

export const GET: APIRoute = ({ params }) => {
  const file = FILES[params.file!]
  return new Response(file.render(), { headers: { 'Content-Type': file.type } })
}

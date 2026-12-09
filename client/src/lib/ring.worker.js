// Draws the ring off the page's main thread. See Ring.jsx and offscreen.js.
import { serveCanvas } from './offscreen.js'
import { createRingRenderer } from './ring-render.js'

serveCanvas(createRingRenderer)

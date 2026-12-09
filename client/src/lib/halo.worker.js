// Draws the halo of stars off the page's main thread. See HaloDots.jsx and offscreen.js.
import { serveCanvas } from './offscreen.js'
import { createHaloRenderer } from './halo-render.js'

serveCanvas(createHaloRenderer)

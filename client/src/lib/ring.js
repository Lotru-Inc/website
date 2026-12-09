// The animated ring's palette (the brand's dark-theme ring stops), walked clockwise from
// the top (conic). The last stop repeats the first. Shared by ring-render.js and
// halo-render.js so the halo's inner dots take exactly the color of the ring above them.
import { ringStops } from '../brand/brand.data.js'

export const RING_STOPS = ringStops.dark

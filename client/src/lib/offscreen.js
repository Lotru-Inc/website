// Drawing a canvas from a background worker, so the page's main thread stays free for
// scrolling, taps and typing. The ring (Ring.jsx) and its halo (HaloDots.jsx) fill
// large canvases many times a second, and on a slow phone that work alone kept the
// main thread busy and the page slow to respond.
//
// A renderer is `render(canvas, options, makeCanvas)`, returning an object of methods
// that take one argument (e.g. `resize`, `draw`). It only draws: no DOM, no window. The
// component measures the page and decides what to draw; the renderer turns that into
// pixels, in a worker where the browser can (`serveCanvas` in the worker's file) and on
// the main thread where it can't (Safari before 16.4).

/** Whether this browser can hand a canvas to a worker. */
export function offThread() {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'transferControlToOffscreen' in HTMLCanvasElement.prototype
}

/**
 * Starts `render` for `canvas`: in the worker `worker()` creates, or on the main thread.
 * Returns `send(method, arg)` to call a renderer method, `draw(arg)` to draw a frame,
 * `busy` (a frame is still being drawn: skip this one rather than queue it, so a slow
 * worker never falls behind) and `stop()`.
 *
 * After this, the canvas's width and height belong to the renderer; the component may
 * still set its CSS size and position.
 */
export function drawOffThread(canvas, { worker, render, options = {} }) {
  if (!offThread()) {
    const r = render(canvas, options, () => document.createElement('canvas'))
    return { send: (method, arg) => r[method](arg), draw: (arg) => r.draw(arg), busy: false, stop() {} }
  }
  let off
  try {
    off = canvas.transferControlToOffscreen()
  } catch {
    // The canvas already belongs to a worker. This only happens in development, when hot
    // reloading runs the component again on the same canvas; a worker's code can't be
    // swapped in place either, so start the page over.
    location.reload()
    return { send() {}, draw() {}, busy: true, stop() {} }
  }
  const w = worker()
  w.postMessage({ canvas: off, options }, [off])
  let pending = 0
  w.onmessage = () => { pending-- }
  return {
    send: (method, arg) => w.postMessage({ method, arg }),
    draw(arg) {
      pending++
      w.postMessage({ method: 'draw', arg, ack: true })
    },
    get busy() { return pending > 0 },
    stop: () => w.terminate(),
  }
}

/** The worker's side of `drawOffThread`: call once from the worker's module. */
export function serveCanvas(render) {
  let r
  self.onmessage = ({ data }) => {
    if (data.canvas) {
      r = render(data.canvas, data.options, () => new OffscreenCanvas(1, 1))
      return
    }
    try {
      r[data.method](data.arg)
    } finally {
      // Always answer a frame, even one that failed, so the page doesn't wait forever.
      if (data.ack) self.postMessage(0)
    }
  }
}

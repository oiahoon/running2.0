// Run with node scripts/test-relay.mjs. Advance the real playback loop with
// a simulated clock and record the atlas cells it would draw on the canvas.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(new URL('../apps/web/package.json', import.meta.url))
require('ts-node').register({
  transpileOnly: true, skipProject: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'Node', resolveJsonModule: true },
})
const { animateRunner } = require('./src/components/runnerMotion.ts')
const { runner } = require('./src/lib/runnerMuses.ts')
const { necks, ties } = require('./src/lib/runnerAnchors.json')
const meta = await require('sharp')(new URL('../apps/web/public' + runner.motion, import.meta.url).pathname).metadata()
assert.deepEqual([meta.width, meta.height, meta.hasAlpha, necks.length, ties.length], [2400, 3150, true, 48, 75])

let next, observe, clock = 10, ready = 0, requests = 0, retry
const frames = []
const reduced = Object.assign(new EventTarget(), { matches: true })
globalThis.document = Object.assign(new EventTarget(), { documentElement: new EventTarget(), hidden: false })
globalThis.window = Object.assign(new EventTarget(), {
  matchMedia: () => reduced,
  setTimeout(fn) { retry = fn; return 1 },
  clearTimeout() { retry = undefined },
})
window.IntersectionObserver = globalThis.IntersectionObserver = class {
  constructor(fn) { observe = (...states) => fn(states.map(isIntersecting => ({ isIntersecting }))) }
  observe() {}
  disconnect() { observe = undefined }
}
globalThis.Image = class {
  async decode() {
    assert.equal(this.src, runner.motion)
    if (++requests === 1) throw new Error('simulate initial connection loss')
  }
}
globalThis.requestAnimationFrame = callback => { next = callback; return 1 }
globalThis.cancelAnimationFrame = () => { next = undefined }
const ctx = {
  setTransform() {}, clearRect() { frames.push({}) }, save() {}, translate() {}, rotate() {}, restore() {},
  drawImage(_, x, y, width) {
    const frame = frames.at(-1)
    if (width === 300) frame.body = x/300 + y/400*8
    else {
      const cell = x/150 + (y-2400)/150*16
      frame[cell < 75 ? 'face' : 'hair'] = cell
    }
  },
}
const canvas = { getContext: () => ctx, getBoundingClientRect: () => ({ left: 200, top: 100, width: 120, height: 160 }) }
const advance = ms => {
  for (let i = 0; i < ms; i += 16) {
    clock += 16
    next?.(clock)
  }
}
const point = (x, y, type = 'mouse') => window.dispatchEvent(Object.assign(new Event('pointermove'), {
  clientX: x, clientY: y, pointerType: type,
}))
const player = animateRunner(canvas, () => ready++)
observe(true)
assert.equal(requests, 0)
reduced.matches = false
reduced.dispatchEvent(new Event('change'))
await Promise.resolve()
assert.equal(ready, 0)
retry()
await Promise.resolve()
advance(1400)
const first = frames.slice()
assert.equal(new Set(first.map(frame => frame.body)).size, 24)
point(60, 35)
advance(420)
assert.ok(frames.slice(-10).some(f => f.face < 6), 'looks left and up')
point(500, 400)
advance(420)
assert.ok(frames.slice(-10).some(f => f.face >= 61 && f.face < 65), 'looks right and down')
point(60, 35, 'touch')
advance(200)
assert.ok(frames.slice(-8).every(f => f.face >= 61), 'touch does not steer gaze')
advance(60000)
assert.equal(ready, 1)
assert.equal(requests, 2)
for (const [key, count] of [['body',48], ['hair',5]]) {
  assert.equal(new Set(frames.map(f => f[key])).size, count, key)
}
assert.ok(frames.some(f => f.face >= 65 && f.face < 72), 'blinks')
assert.ok(frames.some(f => f.face >= 72 && f.face < 75), 'smiles')
assert.ok(frames.every(f => f.face < 75 && f.hair < 80 && f.body < 48))
const before = frames.length
player.pause(true)
advance(600)
observe(false)
player.pause(false)
advance(600)
assert.equal(frames.length, before)
observe(false, true)
advance(100)
assert.ok(frames.length > before)
document.hidden = true
document.dispatchEvent(new Event('visibilitychange'))
assert.equal(next, undefined)
document.hidden = false
document.dispatchEvent(new Event('visibilitychange'))
assert.ok(next)
reduced.matches = true
reduced.dispatchEvent(new Event('change'))
assert.equal(next, undefined)
player.dispose()
assert.equal(observe, undefined)
assert.equal(retry, undefined)
console.log('PASS: single athlete, 48 poses, gaze, blink, smile, ponytail, touch, retry, pause, viewport and reduced motion')

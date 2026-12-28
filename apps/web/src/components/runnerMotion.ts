import { necks, ties } from '../lib/runnerAnchors.json'
import { runner } from '../lib/runnerMuses'

const between = (min: number, max: number) => min + Math.random() * (max - min)
const clamp = (x: number, limit = 1) => Math.max(-limit, Math.min(limit, x))
const turn = Math.PI * 2
const brakeMs = 460
const pushMs = 305

// Draw the hair behind the shoulders, then the body and face. Blender exports
// the neck position for each pose. The drawn cels supply the hair pivots.
function draw(ctx: CanvasRenderingContext2D, atlas: HTMLImageElement, body: number, face: number, hair: number, tilt: number) {
  const [x, y] = necks[body]
  const [dx, dy] = ties[face]
  function detail(cell: number, left: number, top: number) {
    ctx.drawImage(atlas, cell % 16 * 150, 2400 + Math.floor(cell / 16) * 150, 150, 150, left - 60, top - 60, 120, 120)
  }
  ctx.clearRect(0, 0, 240, 320)
  detail(75 + hair, x + dx - tilt * (dy - 20), y + dy + tilt * dx)
  ctx.drawImage(atlas, body % 8 * 300, Math.floor(body / 8) * 400, 300, 400, 0, 0, 240, 320)
  ctx.save()
  ctx.translate(x, y + 20)
  ctx.rotate(tilt)
  detail(face, 0, -20)
  ctx.restore()
}

// The clock advances only while the runner is onscreen. Cursor movement
// never changes her stride or resets her schedule.
export function animateRunner(canvas: HTMLCanvasElement, ready: () => void) {
  const ctx = canvas.getContext('2d')
  if (!ctx || !('IntersectionObserver' in window)) return
  // Draw in the same logical space as the exported neck anchors.
  ctx.setTransform(canvas.width / 240, 0, 0, canvas.height / 320, 0, 0)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let visible = false, paused = false, disposed = false, playing = false
  let atlas: HTMLImageElement | undefined
  let loading = false, retry: number | undefined
  let request = 0, last = 0, time = 0, phase = 9 / 24
  let previousPose = -1
  let greetAt = between(4200, 6000), greeting = -1, duration = 0, beats = 2
  let blinkAt = between(1200, 3000), glanceAt = between(1800, 3500)
  let yaw = 35, pitch = 0, near = false, nodAt = -Infinity
  let pointer: { x: number; y: number; until: number } | undefined
  let pending: PointerEvent | undefined

  async function load() {
    loading = true
    const image = new Image()
    image.fetchPriority = 'low'
    image.src = runner.motion
    try {
      await image.decode()
      if (disposed) return
      atlas = image
      sync()
    } catch {
      // Keep the still and retry once. Reconnection also calls sync.
      if (!disposed && retry === undefined) retry = window.setTimeout(sync, 3500)
    } finally {
      loading = false
    }
  }

  function move(event: PointerEvent) {
    if (event.pointerType === 'mouse' || event.pointerType === 'pen') pending = event
  }

  function resetPointer() {
    pending = pointer = undefined
    near = false
  }

  function followPointer() {
    if (!pending) return
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height) return resetPointer()
    const x = (pending.clientX - box.left) / box.width - .55
    const y = (pending.clientY - box.top) / box.height - .21
    pending = undefined
    pointer = { x: clamp(x * 1.5), y: clamp(y * 2), until: time + 1700 }
    const close = Math.hypot(x, y) < .44
    if (close && !near && time - nodAt > 2900) nodAt = time
    near = close
  }

  function tick(now: number) {
    if (!playing || !atlas || !ctx) return
    request = requestAnimationFrame(tick)
    if (last && now - last < 15) return
    const dt = last ? Math.min(now - last, 65) : 0
    last = now
    time += dt
    followPointer()

    // Two footfalls per cycle (about 172 steps/min). Enter the stop at
    // contact, then push off into frame 8 instead of reversing the stop.
    if (greeting < 0) {
      phase += dt / (698 + 13 * Math.sin(time / 1700))
      if (phase >= 1 && time >= greetAt) {
        greeting = time
        beats = Math.random() < .65 ? 2 : 1
        duration = between(950, 1280) + beats * 120
        phase = 0
      }
      phase %= 1
    }
    let body = Math.floor(phase * 24), lift = 0, wave = 0
    if (greeting >= 0) {
      const elapsed = time - greeting
      const push = elapsed - brakeMs - duration
      if (elapsed < brakeMs) {
        lift = elapsed / brakeMs
        body = lift < .05 ? 0 : 23 + Math.round(10 * lift)
      } else if (push < 0) {
        lift = 1
        wave = .5 - .5 * Math.cos(turn * beats * (elapsed - brakeMs) / duration)
        body = 33 + Math.round(6 * wave)
      } else if (push < pushMs) {
        lift = 1 - push / pushMs
        const frame = Math.round(9 * push / pushMs)
        body = frame === 0 ? 33 : frame === 9 ? 8 : 39 + frame
        phase = (1 - lift) / 3
      } else {
        greeting = -1
        greetAt = time + between(13000, 21000)
        phase = 1 / 3
        body = 8
      }
    }

    const gaze = pointer && time < pointer.until ? pointer : undefined
    const ease = 1 - Math.exp(-dt / 112)
    const glance = Math.max(0, clamp((time - glanceAt) / 1100))
    const nod = Math.sin(Math.PI * Math.min(1, (time - nodAt) / 420)) ** 2
    const forward = 35 - 22 * Math.sin(Math.PI * glance) ** 2
    if (glance >= 1) glanceAt = time + between(5400, 9300)
    const targetYaw = gaze ? Math.max(-24 - lift * 18, gaze.x * 42) : forward * (1 - lift)
    yaw += (targetYaw - yaw) * ease
    pitch += (clamp((gaze?.y ?? 0) + nod * .72) - pitch) * ease

    // 13 directions × 5 elevations, followed by blinks, smiles and hair.
    let face = 32 + Math.round(yaw / 7) + Math.round(pitch * 2) * 13
    if (time >= blinkAt) face = 68 + Math.round(yaw / 14)
    else if ((lift > .88 || nod > .1) && Math.abs(yaw) < 18 && Math.abs(pitch) < .6) face = 73 + Math.round(yaw / 14)
    if (time >= blinkAt + 95) blinkAt = time + between(2300, 4900)
    const tilt = .016 * Math.sin(phase * 2 * turn) + lift * (.04 + .032 * wave) + yaw * .0005
    const hair = Math.round((1 - lift) * (2.8 + 1.2 * Math.cos(2 * turn * (phase - .17))))
    // Skip redundant draws on high-refresh displays.
    const pose = (body * 75 + face) * 5 + hair
    if (pose === previousPose) return
    draw(ctx, atlas, body, face, hair, tilt)
    if (previousPose === -1) ready()
    previousPose = pose
  }

  function sync() {
    const active = !disposed && visible && !document.hidden && !reduced.matches && !paused
    if (active && !atlas && !loading) void load()
    const play = active && !!atlas
    if (playing === play) return
    playing = play
    if (play) {
      last = 0
      window.addEventListener('pointermove', move, { passive: true })
      window.addEventListener('blur', resetPointer)
      document.documentElement.addEventListener('pointerleave', resetPointer)
      request = requestAnimationFrame(tick)
    } else {
      cancelAnimationFrame(request)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('blur', resetPointer)
      document.documentElement.removeEventListener('pointerleave', resetPointer)
      resetPointer()
    }
  }

  const observer = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting
    sync()
  })
  observer.observe(canvas)
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('online', sync)
  reduced.addEventListener('change', sync)
  return {
    pause(value: boolean) {
      paused = value
      sync()
    },
    dispose() {
      disposed = true
      sync()
      window.clearTimeout(retry)
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('online', sync)
      reduced.removeEventListener('change', sync)
    },
  }
}

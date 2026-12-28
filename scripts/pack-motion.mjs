// Pack the Blender ink passes and the vector head / hair cels into one
// transparent texture. No runtime dependency on Blender, SVG or a 3D renderer.
import { createRequire } from 'node:module'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { portrait, ponytail } from './runner-cels.mjs'

const web = fileURLToPath(new URL('../apps/web/', import.meta.url))
const sharp = createRequire(join(web, 'package.json'))('sharp')
const folder = process.argv[2]
// Offline study only. Keep generated motion assets out of the static site.
const dest = join(web, '../../output/sora-cel/motion')
const necks = JSON.parse(await readFile(join(folder, 'anchors.json'), 'utf8'))
const details = [], ties = []
function head(x, y, expression) {
  const { picture, pivot } = portrait(x, y, expression)
  details.push(picture)
  ties.push(pivot)
}
for (let row = -2; row <= 2; row++) {
  for (let col = -6; col <= 6; col++) head(col/6, row/2, 'run')
}
for (let i = -3; i <= 3; i++) head(i/3, 0, 'blink')
for (let i = -1; i <= 1; i++) head(i/3, 0, 'smile')
for (let i = 0; i < 5; i++) details.push(ponytail(i))

const bodies = necks.map((_, i) => join(folder, 'body-' + i + '.png'))
const layers = []
async function group(images, cols, width, height, offset) {
  for (const [i, image] of images.entries()) {
    const input = await sharp(image).resize(width, height).png().toBuffer()
    layers.push({ input, left: i % cols * width, top: offset + Math.floor(i / cols) * height })
  }
}
await group(bodies, 8, 300, 400, 0)
await group(details, 16, 150, 150, 2400)
await mkdir(dest, { recursive: true })
function pack(file, width, height, tiles) {
  return sharp({ create: { width, height, channels: 4, background: '#00000000' } })
    .composite(tiles)
    .webp({ quality: file === "stride" ? 80 : 92, alphaQuality: 90, effort: 5, smartSubsample: true })
    .toFile(join(dest, file + '.webp'))
}
await pack('stride', 2400, 3150, layers)
for (const [file, body, face, hair] of [['run', 9, 37, 77], ['wave', 36, 73, 75]]) {
  const [x, y] = necks[body]
  const [tx, ty] = ties[face]
  function detail(index, left, top) {
    return { input: details[index], left: Math.round(left*3)-180, top: Math.round(top*3)-180 }
  }
  await pack(file, 720, 960, [
    detail(hair, x+tx, y+ty), { input: bodies[body], left: 0, top: 0 }, detail(face,x,y),
  ])
}
await writeFile(join(dest, 'runnerAnchors.json'), JSON.stringify({ necks, ties }) + '\n')

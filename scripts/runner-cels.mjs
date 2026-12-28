// Original vector cels. The far eye foreshortens as the face turns, while
// the jaw, fringe, ears and ponytail fastener turn on different radii.
const ink = '#26161b'
function cel(content) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 240 240">
    <g stroke-linecap="round" stroke-linejoin="round">${content}</g></svg>`)
}

function eye(side, turn, pitch, expression) {
  const far = Math.max(0,side * turn)
  const w = 1 - .42 * far - .06 * Math.abs(turn)
  const smile = expression === 'smile'
  const x = side * (22.5 - 6.5 * Math.abs(turn)) + 17 * turn
  return `<g transform="translate(${x} ${10+pitch*10+far*2}) scale(${side*w} ${1-.1*Math.abs(pitch)})">
    <path fill="#51283b" d="M-12 -16 Q2 ${smile?-26:-22} 16 -21 Q9 ${smile?-20:-18} -10 -13 Z"/>
    <path fill="#ed916e" d="M-11 -9 Q1 -20 14 -11 Q1 -15 -11 -9"/>
    ${expression === 'blink'
      ? '<path d="M-11 1 Q1 7 16 -1 Q4 13 -11 1" fill="#28172b"/>'
      : `<path fill="#fffaf5" d="M-11 2 Q-6 -13 12 -7 L12 1 Q5 14 -9 8Z"/>
        <g transform="translate(${turn*side*2.3} ${pitch*1.3})">
          <ellipse rx="8.2" ry="9.4" cy=".4" fill="#4b241e"/>
          <path d="M-6 2 Q0 7 6 2 Q4 12 -3 8 Q-6 7 -6 2" fill="#9e4526"/>
          <path d="M-4 6 L-3 4 L0 7 L4 5 Q1 10 -4 6" fill="#f8b960"/>
          <ellipse rx="4" ry="6.5" cy="-1" fill="#34131a"/>
          <circle cx="${-3*side}" cy="-5" r="3" fill="white"/>
          <circle cx="${4*side}" cy="2" r="1.3" fill="white"/>
        </g>
        <path fill="#29151b" d="M-12 3 Q-8 -13 9 -11 L17 -14 L14 -9 L19 -10 L13 -5 L12 2 L9 -6 Q-4 -11 -12 3"/>
        <path d="M5 10 L10 7" stroke="#762f36" stroke-width="1.25"/>`}
    <path fill="#f89b82" d="M1 16 Q8 14 16 15 Q12 19 1 16"/>
    <path d="M5 14 l-2 4 M10 14 l-2 4 M15 14 l-2 4" stroke="#df7567" stroke-width=".85"/>
  </g>`
}

export function portrait(turn, pitch, expression) {
  const smile = expression === 'smile'
  const u = turn, v = pitch
  const chin = 20*u, mouth = 24*u
  const ear = -49-6*u, far = 49-6*u
  const tieX = -42*u-9, tieY = -51-10*v
  const scale = .685
  const picture = cel(`<g transform="translate(120 120) scale(${scale})">
    <path d="M${tieX-23} ${tieY+11} q-4 -35 22 -35 q22 -2 26 31" fill="#40262a" stroke="${ink}" stroke-width="2"/>
    <path d="M${tieX-22} ${tieY-4} q17 -24 44 1 l0 8 q-29 -12 -44 -3" fill="#dc3d2c" stroke="#521c20" stroke-width="2"/>
    <path fill="#332027" stroke="${ink}" stroke-width="3" d="M-51 34 Q-70 -7 -48 -42 C-20 -83 48 -74 58 -25 Q66 1 49 30 L54 43 L44 37 L43 47 Q6 61 -35 50 L-48 56 L-46 45 L-58 49Z"/>
    ${[ear,far].map(x=>`<g transform="translate(${x} ${13-v*5})">
      <ellipse rx="10" ry="14" stroke="#48263c" stroke-width="2.2" fill="#ffceac"/>
      <ellipse rx="5" ry="8" fill="#e5826f"/>
      <circle cy="13" r="3.7" stroke="#23384b" stroke-width=".85" fill="#ffe4cb"/>
    </g>`).join('')}
    <path fill="#ffdbb8" stroke="#422139" stroke-width="2.6" d="M-49 -19 Q-8 -60 48 -22
      Q${50+u*1.5} ${16+v*8} ${43+u*6} ${31+v*9}
      Q${39+u*9} ${45+v*9} ${chin+4} ${62+v*8}
      Q${chin} ${64+v*8} ${chin-5} ${62+v*8}
      Q${-39+u*9} ${45+v*9} ${-43+u*6} ${31+v*9} Q-51 9 -49 -19Z"/>
    <path fill="#f7a583" d="M-48 -20 Q-10 -57 47 -21 L47 5 L36 -13 L29 -5 L17 -16 L24 2 L5 -12 L-9 -4 L-2 -16 L-37 -6 L-44 19Z"/>
    <path fill="#ed947b" d="M${u*26} ${24+v*18} l${u*4+1} 4 l-4 1Z"/>
    ${eye(-1,u,v,expression)}${eye(1,u,v,expression)}
    <g transform="translate(${mouth} ${39+v*14}) scale(${1-.27*Math.abs(u)} 1)">
      ${smile ? `<path d="M-14 -3 Q0 0 14 -3 Q2 20 -14 -3" fill="#a03547" stroke="#753343" stroke-width="1.7"/>
         <path d="M-12 -2 H12 Q0 5 -12 -2" fill="#fffefa"/><path d="M-6 5 Q0 1 6 5 Q0 10 -6 5" fill="#ff8390"/>`
        : '<path d="M-8 0 Q0 3 9 -1" stroke="#823c42" stroke-width="2.4" fill="none"/>'}
    </g>
    <path d="M-53 22 C-73 -16 -43 -72 -4 -67 C24 -74 62 -44 56 -3 Q57 12 48 25 L43 -10 Q27 -31 14 -41 L-23 -33 Q-41 -25 -44 8 L-45 28 L-51 11 L-56 28Z" fill="#36232a" stroke="${ink}" stroke-width="2.3"/>
    <g transform="translate(${u*8} ${v*9-1})">
      <path d="M-51 -20 Q-37 -63 -3 -64 Q10 -65 11 -43 Q18 -61 34 -46 Q47 -34 49 -10 Q31 -24 18 -40 Q14 -40 13 -42 Q9 -23 -16 -5 Q-7 -16 0 -38 Q-12 -15 -40 -5 L-34 -19 L-52 2Z" fill="#412c2e" stroke="${ink}" stroke-width="1.85"/>
      <path d="M-46 -22 Q-32 -52 -7 -60 L-26 -37 L-16 -41 L-35 -21 L-30 -34Z M-13 -34 L4 -54 L4 -42 L-11 -24 L-7 -37Z M15 -48 Q29 -51 42 -24 L30 -34 L35 -23Z" fill="#69423d"/>
      <path d="M-39 -27 L-23 -44 L-27 -33 L-20 -40 L-28 -29 L-31 -31Z M-4 -35 L2 -46 L1 -39Z M20 -44 L31 -39 L27 -39Z" fill="#a26756"/>
      <path d="M0 -58 Q-11 -23 -37 -12 M10 -53 Q7 -21 -13 -6 M18 -54 Q27 -26 49 -3 M-11 -59 Q-46 -43 -51 -14" fill="none" stroke="#2a191c" stroke-width="1.6"/>
    </g>
    <path d="M-35 -26 C-49 -11 -48 5 -41 28 Q-55 12 -49 -3 Q-73 21 -60 40 Q-80 28 -56 -9 Q-52 -27 -35 -26Z M37 -26 Q59 -5 44 25 Q48 6 37 -26" fill="#39252a" stroke="${ink}" stroke-width="1.55"/>
    <path d="M-38 -44 Q-78 -13 -70 6 M-34 -24 Q-57 21 -49 38 Q-41 58 -55 71 M32 -39 Q54 -9 48 14 C40 31 72 48 48 64 M-47 -44 Q-26 -83 14 -64 M-28 -52 Q-17 -72 12 -70" stroke="#352027" stroke-width="1.5" fill="none"/>
  </g>`)
  return { picture, pivot: [tieX*scale/2-27, tieY*scale/2+25.5].map(n => Math.round(n*10)/10) }
}

export function ponytail(i) {
  // The tie stays fixed at (174,69). Bends near the tips lag behind the root.
  const d = i / 4
  const wind = d * 18
  return cel(`<g transform="translate(174 69) rotate(${-60 + d * 54})">
    <path d="M0 -12 Q-25 -48 -58 -31 C-96 -21 -88 35 -144 16 Q-138 32 -113 35 Q-138 45 -156 23 Q-135 66 -84 38 Q-77 52 -105 59 Q-66 62 -44 22 Q-34 8 -9 12Z" fill="#37242a" stroke="${ink}" stroke-width="2.3"/>
    <path d="M-11 -18 C-66 -60 -88 22 -111 20 C-63 12 -60 -14 -44 -20 L-57 1 Q-31 -3 -11 -18" fill="#543432"/>
    <path d="M-30 -20 L-47 -16 L-43 -22 L-61 -17 L-50 -26Z M-67 5 L-84 14 L-67 -5Z" fill="#8a5649"/>
    <path d="M-10 3 C-69 -12 -56 58 -132 42 M-21 -17 C-75 -60 -108 31 -140 1 M-6 -21 Q-51 -62 -78 -18 C-109 26 -157 56 -161 24 M-42 9 C-59 29 -39 53 -81 64" fill="none" stroke="#2b191f" stroke-width="2.2"/>
    <path d="M-12 -14 Q-53 24 -94 ${10+wind} Q-138 ${-2+wind} -166 49 L-160 52 Q-135 ${9+wind} -95 ${16+wind} Q-40 34 -3 -6 Z" fill="#ec4833" stroke="#702229" stroke-width="1.5"/>
    <path d="M-5 -9 C-37 -1 -49 45 -84 ${57+wind} L-79 ${63+wind} C-42 50 -29 1 -2 0Z" fill="#c53027" stroke="#741f1d" stroke-width="1.6"/>
    <path d="M-15 -20 Q-22 -3 -9 14 L0 13 Q-10 -7 -5 -19Z" fill="#f14d34" stroke="#5c1c20" stroke-width="2"/>
  </g>`)
}

// Generates the Viskoe PWA icons in public/icons from the Viskoe mark.
// Run: node scripts/generate-pwa-icons.js
const path = require('node:path')
const sharp = require('sharp')

const out = path.join(__dirname, '..', 'public', 'icons')

// Same paths as src/view/icons/Logomark.tsx (viewBox 14 8 172 188).
const MARK = `
  <path d="M61 162.5A78 78 0 1 0 32.5 134L22 186Z" stroke="#fff" stroke-width="11" stroke-linejoin="round" fill="none"/>
  <path d="M46 62L79 62L100 120L121 62L154 62L115 156L85 156Z" fill="#fff"/>
  <path d="M90 70C93 54 107 54 110 70" stroke="#fff" stroke-width="6.5" stroke-linecap="round" fill="none"/>
  <path d="M82 62C87 38 113 38 118 62" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-opacity="0.8" fill="none"/>
  <path d="M74 54C80 22 120 22 126 54" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-opacity="0.6" fill="none"/>`

// markHeight is a share of the icon; 0.5 keeps the mark inside the maskable safe zone.
function iconSvg(markHeight = 0.5) {
  const S = 512
  const h = S * markHeight
  const scale = h / 188
  const w = 172 * scale
  const x = (S - w) / 2
  const y = (S - h) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8B5CF6"/><stop offset="1" stop-color="#6D28D9"/>
  </linearGradient></defs>
  <rect width="${S}" height="${S}" fill="url(#g)"/>
  <g transform="translate(${x} ${y}) scale(${scale}) translate(-14 -8)">${MARK}</g>
</svg>`
}

async function main() {
  const svg = Buffer.from(iconSvg())
  const jobs = [
    ['icon-192.png', 192],
    ['icon-512.png', 512],
    ['maskable-512.png', 512],
    ['maskable-192.png', 192],
    ['apple-touch-icon.png', 180],
  ]
  for (const [name, size] of jobs) {
    await sharp(svg).resize(size, size).png().toFile(path.join(out, name))
  }
  console.log('Wrote', jobs.map(j => j[0]).join(', '))
}

main()

// Renders the app icons (simple geometric ingot mark, no text/fonts needed) with sharp.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public/icons');
mkdirSync(out, { recursive: true });

// `scale` shrinks the mark so maskable icons keep it inside the 80% safe zone.
const svg = (scale, rounded) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#1d4ed8"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <path d="M150 214 H362 L418 330 H94 Z" fill="#ffffff"/>
    <path d="M196 214 L218 160 H294 L316 214 Z" fill="#dbeafe"/>
    <rect x="94" y="344" width="324" height="26" rx="13" fill="#93c5fd"/>
  </g>
</svg>`;

const jobs = [
  ['icon-192.png', 192, 1, true],
  ['icon-512.png', 512, 1, true],
  ['maskable-512.png', 512, 0.78, false],
  ['apple-touch-icon.png', 180, 0.9, false],
  ['favicon-32.png', 32, 1, true],
];
for (const [name, size, scale, rounded] of jobs) {
  await sharp(Buffer.from(svg(scale, rounded))).resize(size, size).png().toFile(join(out, name));
  console.log('wrote', name);
}

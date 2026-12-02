// Generates public/sw.js from sw/sw.template.js with a unique build id so every deploy updates the worker.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const id = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 10) || Date.now().toString(36);
const src = readFileSync(join(root, 'sw/sw.template.js'), 'utf8');
if (!src.includes('__BUILD_ID__')) throw new Error('sw template has no __BUILD_ID__ placeholder');
mkdirSync(join(root, 'public'), { recursive: true });
writeFileSync(join(root, 'public/sw.js'), src.replaceAll('__BUILD_ID__', id));
console.log(`[zarin] public/sw.js stamped with build id ${id}`);

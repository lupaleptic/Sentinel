// Builds the static web preview into out/ (for GitHub Pages or any static host).
// Usage: npm run build:pages            (served from /Sentinel, the GitHub Pages project path)
//        BASE_PATH= npm run build:pages (served from the domain root)
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const basePath = process.env.BASE_PATH ?? '/Sentinel';
const env = {
  ...process.env,
  NEXT_PUBLIC_SENTINEL_EDITION: 'static',
  NEXT_PUBLIC_BASE_PATH: basePath,
  NEXT_PUBLIC_SENTINEL_SHARE_URL: process.env.NEXT_PUBLIC_SENTINEL_SHARE_URL ?? `https://lupaleptic.github.io${basePath}/`,
};
const next = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
const result = spawnSync(process.execPath, [next, 'build'], { cwd: root, env, stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);
// GitHub Pages would otherwise run Jekyll, which skips the _next folder.
writeFileSync(path.join(root, 'out', '.nojekyll'), '');
console.log(`Static web preview written to out/ (base path "${basePath || '/'}").`);

// Bundles the app into one file, docs/index.html, that runs from disk with no network.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { FONTS } from './src/core/params.js';

const root = dirname(fileURLToPath(import.meta.url)), at = (...p) => join(root, ...p);
async function bundle(entry) {
  const r = await build({
    entryPoints: [at(entry)], bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2022',
    minify: true, legalComments: 'none', external: ['module', 'node:*'], define: { 'import.meta.url': '"file:///"' },
  });
  // the code sits inside a <script> element
  return r.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
}

const packed = (id, file) => `<script type="application/octet-stream" id="${id}">${gzipSync(readFileSync(file), { level: 9 }).toString('base64')}</script>`;
const wasm = createRequire(import.meta.url).resolve('manifold-3d/manifold.wasm');
const assets = [packed('wasm', wasm)];
for (const family of FONTS) for (const weight of [400, 700]) {
  const slug = family.toLowerCase().replaceAll(' ', '-'), file = at('assets/fonts', `${slug}-${weight}.ttf`);
  if (existsSync(file)) assets.push(packed(`font-${slug}-${weight}`, file));
  else console.warn('missing font', `${slug}-${weight}.ttf`);
}

const [main, worker] = await Promise.all([bundle('src/ui/main.js'), bundle('src/worker.js')]);
const css = readFileSync(at('src/ui/style.css'), 'utf8');
const html = readFileSync(at('src/ui/index.html'), 'utf8')
  .replace('/*CSS*/', () => css)
  .replace('<!--ASSETS-->', () => `${assets.join('\n')}\n<script type="text/plain" id="worker">${worker}</script>`)
  .replace('/*JS*/', () => main);
mkdirSync(at('docs'), { recursive: true });
writeFileSync(at('docs/index.html'), html);
console.log(`docs/index.html ${(html.length / 1024 / 1024).toFixed(2)} MB`);

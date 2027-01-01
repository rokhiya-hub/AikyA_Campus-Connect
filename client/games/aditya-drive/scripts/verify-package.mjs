import assert from 'node:assert/strict';
import {readFile, readdir, stat} from 'node:fs/promises';
import {resolve, relative, dirname, extname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(root, 'dist');
const read = path => readFile(path, 'utf8');
const files = [];
async function collect(directory) {
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await collect(path);
    else if (entry.isFile()) files.push(path);
  }
}
await collect(dist);
assert(files.includes(resolve(dist, 'index.html')), 'Missing dist/index.html');
let references = 0;
async function checkReference(file, specifier) {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(specifier)) return;
  const clean = specifier.split(/[?#]/)[0];
  if (!clean) return;
  const path = clean.startsWith('/') ? resolve(dist, '.' + clean) : resolve(dirname(file), clean);
  assert(path.startsWith(dist + sep), 'Asset outside dist in ' + relative(root, file));
  assert((await stat(path)).isFile(), 'Missing asset ' + path);
  references++;
}
for (const file of files) {
  const type = extname(file);
  if (!['.html', '.css', '.js'].includes(type)) continue;
  const source = await read(file);
  const patterns = type === '.html'
    ? [/(?:src|href)=["']([^"']+)["']/g]
    : type === '.css'
      ? [/url\(\s*["']?([^\s"')]+)["']?\s*\)/g]
      : [/\bfrom\s*["']([^"']+)["']/g,
         /\b(?:import|fetch)\s*\(\s*["']([^"']+)["']/g,
         /\.src\s*=\s*["']([^"']+)["']/g];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) await checkReference(file, match[1]);
  }
}
const wasm = await WebAssembly.compile(await readFile(resolve(dist, 'scene.wasm')));
assert.equal(WebAssembly.Module.imports(wasm).length, 0, 'WASM requires an external import');
assert(WebAssembly.Module.exports(wasm).some(e => e.name === 'draw'), 'WASM drawing export is missing');
const packageInfo = JSON.parse(await read(resolve(root, 'package.json')));
const lock = JSON.parse(await read(resolve(root, 'package-lock.json')));
assert.equal(packageInfo.version, lock.version, 'Package version differs from lockfile');
assert.equal(packageInfo.version, lock.packages[''].version, 'Lockfile root version differs');
assert.deepEqual(packageInfo.dependencies, lock.packages[''].dependencies, 'Dependency lock differs');
const config = JSON.parse(await read(resolve(root, 'vercel.json')));
assert.equal(config.outputDirectory, 'dist', 'Unexpected Vercel output directory');
assert.equal(config.framework, null, 'Use the Other framework preset');
assert.equal(config.installCommand, '', 'Vendored assets need no install command');
assert.equal(config.buildCommand, '', 'Static output is already supplied');
console.log('Verified ' + files.length + ' runtime files and ' + references + ' local asset references.');
console.log('WebAssembly, dependency lockfile and Vercel configuration are valid.');
console.log('dist is ready to deploy. No generated build output is required.');

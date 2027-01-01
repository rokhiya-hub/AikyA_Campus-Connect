import {readFile, stat, realpath} from 'node:fs/promises';
import {resolve, sep, extname} from 'node:path';
import {fileURLToPath} from 'node:url';

// Development tooling. Production hosting serves dist directly.
const root = await realpath(fileURLToPath(new URL('../dist/', import.meta.url)));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8'
};
const withinRoot = path => path.startsWith(root + sep);
export async function serveGame(request, response) {
  const fail = (status, message) => {
    response.writeHead(status, {'Content-Type': 'text/plain; charset=utf-8'});
    response.end(request.method === 'HEAD' ? undefined : message);
  };
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('Allow', 'GET, HEAD');
    return fail(405, 'Method not allowed');
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    return fail(400, 'Invalid URL');
  }
  if (pathname.includes('\0')) return fail(400, 'Invalid URL');
  const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!withinRoot(file)) return fail(403, 'Forbidden');
  try {
    const resolved = await realpath(file);
    if (!withinRoot(resolved)) return fail(403, 'Forbidden');
    const info = await stat(resolved);
    if (!info.isFile()) return fail(404, 'File not found');
    const data = request.method === 'HEAD' ? null : await readFile(resolved);
    response.writeHead(200, {
      'Content-Type': types[extname(resolved)] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-store'
    });
    response.end(data);
  } catch (error) {
    fail(error.code === 'ENOENT' || error.code === 'ENOTDIR' ? 404 : 500, 'File unavailable');
  }
}

import { createServer } from 'node:http';
import { createServer as createTLS } from 'node:https';
import { createReadStream, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, extname } from 'node:path';
import { attachRoom } from './room.mjs';
import { readRegistration } from './setup.mjs';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const tls = process.env.TLS_CERT && process.env.TLS_KEY;
const scheme = tls ? 'https' : 'http';
const external = process.env.PUBLIC_ORIGIN && new URL(process.env.PUBLIC_ORIGIN);
if (external && external.protocol !== 'https:') throw Error('PUBLIC_ORIGIN must use HTTPS.');
if (!external && !['127.0.0.1', 'localhost', '::1'].includes(host)) {
  throw Error('Set PUBLIC_ORIGIN to your HTTPS origin for access beyond localhost.');
}
const allowed = external ? new Set([external.origin]) : new Set(['localhost', '127.0.0.1', '[::1]'].map(h => `${scheme}://${h}:${port}`));
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.css': 'text/css', '.woff2': 'font/woff2', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.gz': 'application/gzip', '.wasm': 'application/wasm'
};
const assets = new Map();
for (const name of readdirSync(root, { recursive: true })) {
  const path = join(root, name);
  const mime = types[extname(name)];
  if (mime && statSync(path).isFile()) assets.set('/' + name.replaceAll('\\', '/'), { path, mime });
}
assets.set('/', assets.get('/index.html'));
const socketOrigins = [...allowed].filter(o => !o.includes('[')).map(o => o.replace(/^http/, 'ws')).join(' ');
const headers = {
  'Content-Security-Policy': `default-src 'self'; connect-src 'self' ${socketOrigins}; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`,
  'Permissions-Policy': 'microphone=(self), camera=(self), geolocation=()',
  'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store'
};
if (external || tls) headers['Strict-Transport-Security'] = 'max-age=31536000';

function serve(req, res) {
  const url = req.url.split('?')[0];
  const asset = assets.get(url);
  if (!asset || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404, headers).end();
  res.writeHead(200, {
    ...headers, 'Content-Type': asset.mime,
    'Cache-Control': url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store'
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(asset.path).on('error', () => res.destroy()).pipe(res);
}

const app = tls ? createTLS({ cert: readFileSync(process.env.TLS_CERT), key: readFileSync(process.env.TLS_KEY) }, serve) : createServer(serve);
const closeRoom = attachRoom(app, allowed, await readRegistration());
app.listen(port, host, () => console.log(`StudyDuck running at ${external?.origin || [...allowed][0]}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { closeRoom(); app.close(); });
}

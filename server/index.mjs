import { createServer } from 'node:http';
import { createServer as createTLS } from 'node:https';
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, extname } from 'node:path';
import { attachRoom } from './room.mjs';
import { readRegistration } from './setup.mjs';
import { originPolicy } from './origin.mjs';
import { prepareTunnel } from './quick-tunnel.mjs';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const quick = process.env.QUICK_TUNNEL === '1';
const port = Number(process.env.PORT || process.env.SERVER_PORT || 3000);
const host = quick ? '127.0.0.1' : process.env.HOST || (process.env.SERVER_PORT ? '0.0.0.0' : '127.0.0.1');
const tls = process.env.TLS_CERT && process.env.TLS_KEY;
if (quick && (tls || process.env.PUBLIC_ORIGIN)) throw Error('Unset PUBLIC_ORIGIN, TLS_KEY and TLS_CERT when using QUICK_TUNNEL.');
let origin = quick ? () => [] : originPolicy(process.env.PUBLIC_ORIGIN, tls);
const allowed = host => origin(host);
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
const headers = {
  'Permissions-Policy': 'microphone=(self), camera=(self), geolocation=()',
  'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store'
};
if (process.env.PUBLIC_ORIGIN || tls) headers['Strict-Transport-Security'] = 'max-age=31536000';

function serve(req, res) {
  const url = req.url.split('?')[0];
  const asset = assets.get(url);
  if (!asset || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404, headers).end();
  const origins = allowed(req.headers.host);
  if (!origins.length) return res.writeHead(400, headers).end();
  const socketOrigins = origins.filter(o => !o.includes('[')).map(o => o.replace(/^http/, 'ws')).join(' ');
  res.writeHead(200, {
    ...headers, 'Content-Type': asset.mime,
    'Content-Security-Policy': `default-src 'self'; connect-src 'self' ${socketOrigins}; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`,
    'Cache-Control': url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store'
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(asset.path).on('error', () => res.destroy()).pipe(res);
}

const app = tls ? createTLS({ cert: readFileSync(process.env.TLS_CERT), key: readFileSync(process.env.TLS_KEY) }, serve) : createServer(serve);
const registration = await readRegistration();
if (!registration && quick) throw Error('Set ROOM_CODE in the panel or .env before enabling QUICK_TUNNEL.');
const startTunnel = quick && await prepareTunnel();
let stopTunnel;
const closeRoom = attachRoom(app, allowed, registration);
app.listen(port, host, () => {
  const boundPort = app.address().port;
  console.log(`StudyDuck listening on ${host}:${boundPort}. ${process.env.PUBLIC_ORIGIN || 'Use HTTPS for remote connections.'}`);
  if (registration) console.log('Private room configured.');
  else console.warn('Private room disabled. Set ROOM_CODE or run npm run setup, then restart.');
  if (startTunnel) {
    stopTunnel = startTunnel(boundPort, url => { origin = originPolicy(url, false); }, () => {
      process.exitCode = 1;
      shutdown();
    });
  }
});
function shutdown() {
  stopTunnel?.();
  closeRoom();
  app.close();
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, shutdown);
}

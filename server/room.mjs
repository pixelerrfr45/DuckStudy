import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { server as opaque } from '@serenity-kit/opaque';
import { userIdentifier } from './setup.mjs';

const MiB = 1024 * 1024;
const DAY = 86_400_000;
const MESSAGE = 1, SIGNAL = 2;
const token = () => randomBytes(32).toString('base64url');

function iceServers() {
  const { STUN_URL = 'stun:stun.l.google.com:19302', TURN_SECRET, TURN_URLS } = process.env;
  const servers = STUN_URL ? [{ urls: STUN_URL }] : [];
  if (TURN_SECRET && TURN_URLS) {
    const username = `${Math.floor(Date.now() / 1000) + 86400}:${randomUUID()}`;
    const credential = createHmac('sha1', TURN_SECRET).update(username).digest('base64');
    servers.push({ urls: TURN_URLS.split(',').map(x => x.trim()), username, credential });
  }
  return servers;
}

export function attachRoom(http, allowed, registration) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2 * MiB, perMessageDeflate: false });
  const members = new Map();
  const reconnect = new Map();
  const attempts = new Map();
  const history = [];
  let bytes = 0;

  function trim(now) {
    while (history.length && (history.length > 100 || bytes > 16 * MiB || history[0].at < now - DAY)) {
      bytes -= history.shift().data.length;
    }
  }

  function take(bucket, limit) {
    const now = Date.now();
    let entry = attempts.get(bucket);
    if (!entry || entry.expires <= now) {
      entry = { expires: now + 60_000, count: 0 };
      attempts.set(bucket, entry);
    }
    return ++entry.count <= limit;
  }

  function send(ws, payload) {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 20 * MiB) return ws.terminate();
    ws.send(typeof payload === 'object' && !Buffer.isBuffer(payload) ? JSON.stringify(payload) : payload);
  }

  function presence() {
    for (const [ws] of members) {
      const peer = [...members].find(([other]) => other !== ws);
      send(ws, { type: 'presence', peer: peer?.[1].id || null });
    }
  }

  http.on('upgrade', (req, socket, head) => {
    if (req.url !== '/live' || !allowed(req.headers.host).includes(req.headers.origin) || sockets.clients.size >= 64) {
      return socket.destroy();
    }
    sockets.handleUpgrade(req, socket, head, ws => sockets.emit('connection', ws, req));
  });

  sockets.on('connection', (ws, req) => {
    ws.on('error', () => ws.terminate());
    if (!registration) return ws.close(4010);
    // Only use a forwarded address behind an explicitly configured, trusted TLS proxy.
    const ip = process.env.TRUST_PROXY === '1' && req.headers['x-real-ip'] || req.socket.remoteAddress;
    let state;
    let ticket;
    let lastWindow = 0, packets = 0, volume = 0;
    const timeout = setTimeout(() => ws.terminate(), 25_000);
    const reject = (code = 4003) => ws.close(code);

    function admit() {
      if (members.size >= 2) return reject(4009);
      clearTimeout(timeout);
      const id = randomUUID();
      ticket = token();
      members.set(ws, { id });
      send(ws, { type: 'welcome', id, ticket, ice: iceServers() });
      trim(Date.now());
      for (const item of history) send(ws, item.data);
      presence();
    }

    function login(msg) {
      if (!state && msg.type === 'resume') {
        const expires = reconnect.get(msg.ticket);
        if (!expires || expires < Date.now()) return reject();
        reconnect.delete(msg.ticket);
        return admit();
      }
      if (typeof msg.proof !== 'string' || msg.proof.length > 1024) return reject();
      if (!state && msg.type === 'start') {
        if (!take('*', 120) || !take(ip, 20)) return reject(4029);
        const result = opaque.startLogin({ ...registration, userIdentifier, startLoginRequest: msg.proof });
        state = result.serverLoginState;
        return send(ws, { type: 'challenge', response: result.loginResponse });
      }
      if (state && msg.type === 'finish') {
        // Library throws on a missing or invalid client proof.
        const { sessionKey } = opaque.finishLogin({ serverLoginState: state, finishLoginRequest: msg.proof });
        state = undefined;
        if (sessionKey) return admit();
      }
      reject();
    }

    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (data, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      try {
        if (!members.has(ws)) {
          if (binary || data.length > 2048) return reject();
          return login(JSON.parse(data.toString()));
        }
        const now = Date.now();
        if (now - lastWindow > 10_000) { lastWindow = now; packets = volume = 0; }
        volume += data.length;
        if (++packets > 200 || volume > 12 * MiB) return reject(4029);
        if (!binary) {
          if (data.length > 128) return reject();
          const { type } = JSON.parse(data.toString());
          if (type === 'leave') { ticket = null; return ws.close(1000); }
          if (type === 'clear') {
            history.length = bytes = 0;
            for (const other of members.keys()) send(other, { type: 'clear' });
          }
          return;
        }
        // First byte selects store-and-forward vs ephemeral. All content stays opaque.
        if (data.length < 30) return reject();
        if (data[0] === MESSAGE) {
          history.push({ data, at: now });
          bytes += data.length;
          trim(now);
          for (const other of members.keys()) send(other, data);
        } else if (data[0] === SIGNAL && data.length < 64 * 1024) {
          for (const other of members.keys()) if (other !== ws) send(other, data);
        } else reject();
      } catch { reject(); }
    });
    ws.on('close', code => {
      clearTimeout(timeout);
      if (members.delete(ws)) {
        if (ticket && code === 1006) reconnect.set(ticket, Date.now() + 45_000);
        presence();
      }
    });
  });

  const sweep = setInterval(() => {
    const now = Date.now();
    trim(now);
    for (const [key, exp] of reconnect) if (exp <= now) reconnect.delete(key);
    for (const [key, value] of attempts) if (value.expires <= now) attempts.delete(key);
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate();
      else { ws.alive = false; ws.ping(); }
    }
  }, 15_000);
  return () => {
    clearInterval(sweep);
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
  };
}

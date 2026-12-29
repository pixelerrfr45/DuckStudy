const MESSAGE = 1, SIGNAL = 2;
const encoder = new TextEncoder();
const socketUrl = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/live`;
const unavailable = 'The live connection failed. Check the HTTPS link and WebSocket forwarding for /live.';
const workerError = 'Secure sign-in couldn’t start. Reload in an updated browser and check that the site allows WebAssembly.';
const full = 'Two people are already connected. Close another session to join.';

export type Note = { id: string; sender: string; time: number; text: string; photo?: string };
export type CallSignal = { kind: 'offer' | 'answer' | 'ice' | 'end' | 'decline' | 'camera'; id: string; video?: boolean; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
type Signal = CallSignal | { kind: 'typing' };
type Welcome = { id: string; ticket: string; ice: RTCIceServer[] };
type Status = 'online' | 'reconnecting' | 'closed';

function identity() {
  const id = crypto.randomUUID();
  try {
    const previous = localStorage.getItem('studyduck-device');
    if (previous) return previous;
    localStorage.setItem('studyduck-device', id);
  } catch { /* Storage can be disabled. */ }
  return id;
}

export function tryLogin(password: string): Promise<Room | null> {
  return new Promise((resolve, reject) => {
    if (!globalThis.isSecureContext || !crypto.subtle) return reject(Error('Open the HTTPS link from the server console. An HTTP address cannot start a secure session.'));
    let worker: Worker;
    try { worker = new Worker(new URL('./login.worker.ts', import.meta.url), { type: 'module' }); }
    catch { return reject(Error(workerError)); }
    let socket: WebSocket;
    try { socket = new WebSocket(socketUrl); }
    catch { worker.terminate(); return reject(Error(unavailable)); }
    let keys: CryptoKey[];
    const timer = setTimeout(() => finish(null, 'Secure sign-in timed out. Reload the page and try again.'), 22_000);
    function finish(room: Room | null, error?: string) {
      clearTimeout(timer);
      worker.terminate();
      if (!room) {
        socket.onopen = socket.onmessage = socket.onclose = null;
        socket.close();
      }
      if (error) reject(Error(error));
      else resolve(room);
    }
    socket.onopen = () => worker.postMessage({ type: 'start', password });
    socket.onclose = e => {
      if (e.code === 4010) return finish(null, 'StudyDuck setup is incomplete. The site owner needs to set ROOM_CODE and restart.');
      if (e.code === 4029) return finish(null, 'Too many attempts. Try again in a minute.');
      finish(null, e.code === 4009 ? full : unavailable);
    };
    worker.onerror = () => finish(null, workerError);
    worker.onmessageerror = () => finish(null, workerError);
    worker.onmessage = ({ data }) => {
      if (data.type === 'miss') return finish(null);
      if (data.type === 'error') return finish(null, workerError);
      if (socket.readyState !== WebSocket.OPEN) return;
      if (data.keys) keys = data.keys;
      socket.send(JSON.stringify({ type: data.type, proof: data.proof }));
    };
    socket.onmessage = ({ data }) => {
      const response = JSON.parse(data);
      if (response.type === 'challenge') worker.postMessage(response);
      else if (response.type === 'welcome' && keys) finish(new Room(socket, response, keys));
      else finish(null, unavailable);
    };
  });
}

export class Room {
  readonly me = identity();
  messages: Note[] = [];
  peer: string | null = null;
  status: Status = 'online';
  onChange = () => {};
  onTyping = () => {};
  onCall: (signal: CallSignal) => void = () => {};
  onError: (text: string) => void = () => {};
  onClear = () => {};
  private receiving = Promise.resolve();
  private sending = Promise.resolve();
  private retryTimer?: number;
  private size = 0;
  private seen = new Set<string>();

  constructor(private socket: WebSocket, private session: Welcome, private keys: CryptoKey[]) {
    this.connect();
  }
  get ice() { return this.session.ice; }

  private connect() {
    const socket = this.socket;
    socket.binaryType = 'arraybuffer';
    socket.onmessage = ({ data }) => {
      this.receiving = this.receiving.then(async () => {
        if (socket !== this.socket || this.status !== 'online') return;
        if (typeof data === 'string') {
          const msg = JSON.parse(data);
          if (msg.type === 'presence') {
            this.peer = msg.peer;
            this.seen.clear();
          } else if (msg.type === 'clear') {
            this.reset();
            this.onClear();
          }
          this.onChange();
          return;
        }
        const packet = new Uint8Array(data as ArrayBuffer);
        const kind = packet[0];
        if (kind !== MESSAGE && (kind !== SIGNAL || !this.peer)) return;
        const iv = packet.subarray(1, 13);
        const additionalData = encoder.encode(kind === MESSAGE ? 'v1' : `v1:${this.peer}:${this.session.id}`);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, this.keys[kind - 1], packet.subarray(13));
        if (socket !== this.socket || this.status !== 'online') return;
        const msg = JSON.parse(new TextDecoder().decode(plain));
        if (kind === MESSAGE) {
          if (typeof msg.text !== 'string' || typeof msg.id !== 'string' || !Number.isFinite(msg.time) || typeof msg.sender !== 'string') return;
          if (msg.photo && (typeof msg.photo !== 'string' || !msg.photo.startsWith('data:image/jpeg;base64,'))) return;
          if (this.messages.some(item => item.id === msg.id)) return;
          this.messages.push(msg);
          this.size += msg.photo?.length || 0;
          while (this.messages.length > 100 || this.size > 16 * 1024 * 1024) this.size -= this.messages.shift()?.photo?.length || 0;
          this.onChange();
        } else {
          const key = iv.join('-');
          if (this.seen.has(key)) return;
          this.seen.add(key);
          if (this.seen.size > 2048) this.seen.delete(this.seen.values().next().value!);
          if (msg.kind === 'typing') this.onTyping();
          else this.onCall(msg);
        }
      }).catch(() => this.onError('A packet couldn’t be verified and was skipped.'));
    };
    socket.onclose = event => {
      if (this.status === 'closed' || socket !== this.socket) return;
      this.status = 'reconnecting';
      this.peer = null;
      this.onChange();
      if (event.code === 1006) this.retry(0);
      else this.leave();
    };
  }

  private retry(attempt: number) {
    if (attempt >= 5) return this.leave();
    this.retryTimer = window.setTimeout(() => {
      const socket = this.socket = new WebSocket(socketUrl);
      const timeout = setTimeout(() => socket.close(), 4500);
      socket.onopen = () => socket.send(JSON.stringify({ type: 'resume', ticket: this.session.ticket }));
      socket.onmessage = ({ data }) => {
        clearTimeout(timeout);
        const session = JSON.parse(data);
        if (session.type !== 'welcome') return this.leave();
        this.session = session;
        this.reset();
        this.status = 'online';
        this.connect();
        this.onChange();
      };
      socket.onclose = event => {
        clearTimeout(timeout);
        if (this.status === 'closed') return;
        if (event.code === 4003 || event.code === 4009) this.leave();
        else this.retry(attempt + 1);
      };
    }, Math.min(600 * 2 ** attempt, 5000));
  }

  private send(kind: number, data: Note | Signal) {
    const socket = this.socket;
    const peer = this.peer;
    const task = this.sending.then(async () => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const additionalData = encoder.encode(kind === MESSAGE ? 'v1' : `v1:${this.session.id}:${peer}`);
      const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, this.keys[kind - 1], encoder.encode(JSON.stringify(data)));
      if (socket.readyState !== WebSocket.OPEN || this.status !== 'online' || socket !== this.socket || socket.bufferedAmount > 4_000_000) throw Error('Connection interrupted. Please try again.');
      if (kind === SIGNAL && (!peer || peer !== this.peer)) throw Error('Your friend is offline.');
      const packet = new Uint8Array(13 + body.byteLength);
      packet[0] = kind;
      packet.set(iv, 1);
      packet.set(new Uint8Array(body), 13);
      socket.send(packet);
    });
    this.sending = task.catch(() => {});
    return task;
  }
  message(text: string, photo?: string) {
    return this.send(MESSAGE, { id: crypto.randomUUID(), sender: this.me, text, photo, time: Date.now() });
  }
  signal(data: Signal) { return this.send(SIGNAL, data); }
  private reset() { this.messages = []; this.size = 0; }
  clear() { if (this.status === 'online') this.socket.send(JSON.stringify({ type: 'clear' })); }
  leave() {
    if (this.status === 'closed') return;
    this.status = 'closed';
    clearTimeout(this.retryTimer);
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: 'leave' }));
    this.socket.onmessage = this.socket.onclose = null;
    this.socket.close();
    this.keys = [];
    this.session.ticket = '';
    this.reset();
    this.onChange();
  }
}

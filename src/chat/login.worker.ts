import { client, ready } from '@serenity-kit/opaque';

let password: string;
let clientLoginState: string;

self.onmessage = async ({ data }) => {
  try {
    await ready;
    if (data.type === 'start') {
      password = data.password;
      const start = client.startLogin({ password });
      clientLoginState = start.clientLoginState;
      self.postMessage({ type: 'start', proof: start.startLoginRequest });
    } else {
      const result = client.finishLogin({ password, clientLoginState, loginResponse: data.response });
      if (!result) return self.postMessage({ type: 'miss' });
      // The OPAQUE export key is client-only. The server also knows the session key,
      // so that key must never be used to protect messages from the relay.
      const root = await crypto.subtle.importKey('raw', new TextEncoder().encode(result.exportKey), 'HKDF', false, ['deriveKey']);
      const derive = (label: string) => crypto.subtle.deriveKey({
        name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('studyduck/v1/' + label)
      }, root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const keys = await Promise.all([derive('messages'), derive('signals')]);
      self.postMessage({ type: 'finish', proof: result.finishLoginRequest, keys });
    }
  } catch { self.postMessage({ type: 'error' }); }
};

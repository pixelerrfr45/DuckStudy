import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { client, server, ready } from '@serenity-kit/opaque';

export const userIdentifier = 'studyduck/room/1';
const directory = new URL('../.private/', import.meta.url);
const file = new URL('room.json', directory);

export async function register(password) {
  if (!/^\S{6,96}$/u.test(password)) throw Error('Use 6–96 characters without spaces.');
  await ready;
  const serverSetup = server.createSetup();
  const { registrationRequest, clientRegistrationState } = client.startRegistration({ password });
  const { registrationResponse } = server.createRegistrationResponse({ serverSetup, userIdentifier, registrationRequest });
  const { registrationRecord } = client.finishRegistration({ clientRegistrationState, registrationResponse, password });
  return { serverSetup, registrationRecord };
}

export async function readRegistration() {
  await ready;
  if (process.env.ROOM_CODE) {
    const record = await register(process.env.ROOM_CODE);
    delete process.env.ROOM_CODE;
    return record;
  }
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw Error('Could not load .private/room.json. Check permissions or run npm run setup.', { cause: error });
  }
}

async function promptPassword() {
  const muted = new Writable({ write(_chunk, _enc, done) { done(); } });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  try {
    process.stdout.write('New shared codeword (hidden): ');
    const value = await rl.question('');
    process.stdout.write('\nRepeat codeword: ');
    if (value !== await rl.question('')) throw Error('Codewords must match.');
    return value;
  } finally {
    rl.close();
    process.stdout.write('\n');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const record = await register(process.env.ROOM_CODE || await promptPassword());
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeFile(file, JSON.stringify(record), { mode: 0o600 });
  console.log('Room configured. Restart the server to apply the change.');
}

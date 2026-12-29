import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { chmod, mkdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

// Release sizes and SHA-256 values published by cloudflare/cloudflared on GitHub.
const version = '2026.12.2';
const releases = {
  x64: { arch: 'amd64', size: 40733367, hash: '758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2' },
  arm64: { arch: 'arm64', size: 38129246, hash: '4dcab96c353485a9b7f3919c2762f2875560553469460c821a696b6f16e2d947' }
};

async function verified(path, release) {
  const info = await stat(path).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!info?.isFile() || info.size !== release.size) return false;
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(path)) hash.update(bytes);
  return hash.digest('hex') === release.hash;
}

async function install(directory) {
  const release = releases[process.arch];
  if (process.platform !== 'linux' || !release) throw Error('QUICK_TUNNEL requires a Linux x64 or arm64 hosting panel.');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const name = `cloudflared-linux-${release.arch}`;
  const path = join(directory, `${name}-${version}`);
  if (!await verified(path, release)) {
    console.log(`Downloading Cloudflare's cloudflared ${version} for the temporary HTTPS link…`);
    const url = `https://github.com/cloudflare/cloudflared/releases/download/${version}/${name}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(240_000) });
    if (!response.ok || !response.body) throw Error(`Could not download cloudflared (HTTP ${response.status}).`);
    const tmp = `${path}.${randomUUID()}.tmp`;
    try {
      await pipeline(response.body, async function* (source) {
        let received = 0;
        for await (const bytes of source) {
          received += bytes.length;
          if (received > release.size) throw Error('Unexpected cloudflared download size.');
          yield bytes;
        }
      }, createWriteStream(tmp, { flags: 'wx', mode: 0o600 }));
      if (!await verified(tmp, release)) throw Error('cloudflared checksum mismatch. Download discarded.');
      await rename(tmp, path);
    } finally { await rm(tmp, { force: true }); }
  }
  await chmod(path, 0o700);
  return path;
}

export function quickOrigin(line) {
  const address = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|\||$)/)?.[0];
  if (address && address !== 'https://api.trycloudflare.com' && address !== 'https://www.trycloudflare.com') return address;
}

export async function prepareTunnel() {
  const directory = fileURLToPath(new URL('../.private/https/', import.meta.url));
  const executable = await install(directory);
  return (port, setOrigin, onExit) => {
    // Give the provider only the loopback URL. Do not pass hosting secrets or
    // user-level cloudflared configuration to this separate process.
    const child = spawn(executable, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], {
      cwd: directory, env: { HOME: directory, PATH: '/usr/bin:/bin' }, stdio: ['ignore', 'pipe', 'pipe']
    });
    let announced = false;
    let stopping = false;
    for (const input of [child.stdout, child.stderr]) {
      createInterface({ input }).on('line', line => {
        const origin = quickOrigin(line);
        if (!announced && origin) {
          announced = true;
          setOrigin(origin);
          console.log(`StudyDuck temporary HTTPS link: ${origin}`);
          console.log('Use this link on both devices. It changes when the server restarts.');
        } else if (/\b(ERR|FTL|Registered tunnel connection)\b/.test(line)) {
          console.log(line.slice(0, 500));
        }
      });
    }
    child.on('error', error => console.error(`Could not run cloudflared: ${error.message}`));
    child.on('close', code => {
      if (!stopping) {
        console.error(`Cloudflare Tunnel stopped (${code}). Check that this host permits tunnels and outbound port 7844.`);
        onExit();
      }
    });
    return () => {
      stopping = true;
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    };
  };
}

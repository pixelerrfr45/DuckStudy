import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quickOrigin } from '../server/quick-tunnel.mjs';
import { originPolicy } from '../server/origin.mjs';

test('the reported Quick Tunnel URL becomes the allowed HTTPS origin even with a loopback Host', () => {
  const url = quickOrigin('2026-12-28T20:00:00Z INF |  https://demo-for-study-123.trycloudflare.com  |');
  assert.equal(url, 'https://demo-for-study-123.trycloudflare.com');
  assert.deepEqual(originPolicy(url, false)('127.0.0.1:3000'), [url]);
});

test('cloudflared status and API messages are not site links', () => {
  assert.equal(quickOrigin('Requesting new quick Tunnel on trycloudflare.com...'), undefined);
  assert.equal(quickOrigin('https://api.trycloudflare.com/tunnel'), undefined);
  assert.equal(quickOrigin('https://www.trycloudflare.com'), undefined);
});

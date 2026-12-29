import { test } from 'node:test';
import assert from 'node:assert/strict';
import { originPolicy } from '../server/origin.mjs';

test('a forwarded public Host automatically selects its HTTPS origin and port', () => {
  const allowed = originPolicy(undefined, false);
  assert.deepEqual(allowed('study.example.com'), ['https://study.example.com']);
  assert.deepEqual(allowed('STUDY.EXAMPLE.COM:443'), ['https://study.example.com']);
  assert.deepEqual(allowed('study.example.com:8443'), ['https://study.example.com:8443']);
  assert.deepEqual(allowed(undefined), []);
  assert.deepEqual(allowed(''), []);
});

test('loopback can still use HTTP for local development', () => {
  const allowed = originPolicy('', false);
  for (const host of ['localhost:3000', '127.0.0.1:3000', '[::1]:3000']) {
    assert.ok(allowed(host).includes(`http://${host}`));
  }
  assert.deepEqual(originPolicy('', true)('localhost:3000'), ['https://localhost:3000']);
});

test('an explicit HTTPS origin takes precedence when a proxy rewrites Host', () => {
  const allowed = originPolicy('https://study.example.com/', false);
  assert.deepEqual(allowed('127.0.0.1:3000'), ['https://study.example.com']);
  assert.throws(() => originPolicy('http://study.example.com', false), /HTTPS/);
});

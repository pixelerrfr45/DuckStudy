import { chromium, webkit } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const code = randomUUID();
const port = '43197';
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: port, PUBLIC_ORIGIN: '', ROOM_CODE: code, STUN_URL: '', TURN_SECRET: '', TLS_KEY: '', QUICK_TUNNEL: '0' },
  stdio: ['ignore', 'pipe', 'inherit']
});
const browsers = [];
const issues = [];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
async function ask(page, input) {
  await page.getByLabel('Ask StudyDuck').fill(input);
  await click(page, 'Send question');
}
async function join(page) {
  await ask(page, code);
  await page.locator('.private').waitFor();
}
async function open(browser, phone = false) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 820 },
    isMobile: phone, hasTouch: phone
  });
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => issues.push(error.message));
  await page.goto(base);
  await page.getByLabel('Ask StudyDuck').waitFor();
  return page;
}

try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Test server exited.'); })]);
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--host-resolver-rules=MAP study.test 127.0.0.1', '--no-proxy-server'] });
  browsers.push(browser);
  const [a, b, c] = await Promise.all([open(browser), open(browser, true), open(browser)]);
  await c.goto(`http://study.test:${port}`);
  await ask(c, code);
  await c.locator('.toast').getByText(/Open the HTTPS link/).waitFor();
  assert.equal(await c.evaluate(value => JSON.stringify(localStorage).includes(value), code), false);
  await c.goto(base);
  console.log('Passed: remote HTTP requires HTTPS before sign-in');
  const disconnected = await open(browser);
  await disconnected.routeWebSocket('**/live', socket => socket.close({ code: 1011 }));
  await ask(disconnected, code);
  await disconnected.getByText(/WebSocket forwarding/).waitFor();
  await disconnected.close();
  console.log('Passed: WebSocket errors have a distinct message');
  await ask(c, 'differentword');
  await c.locator('.answer').waitFor();
  assert.equal(await c.locator('.private').count(), 0);
  await join(a);
  const hello = 'Hey! Are you free for a call?';
  await a.getByLabel('Message', { exact: true }).fill(hello);
  await click(a, 'Send message');
  await a.getByText(hello).waitFor();
  await join(b);
  await b.getByText(hello).waitFor();
  await a.locator('.online').waitFor();
  await ask(c, code);
  await c.getByText(/Two people are already connected/).waitFor();
  console.log('Passed: codeword, two-person limit and offline delivery');
  await b.locator('input[type=file]').setInputFiles('public/icon-512.png');
  await b.getByAltText('Photo preview').waitFor();
  await b.getByLabel('Message', { exact: true }).fill('Look at this duck!');
  await click(b, 'Send message');
  await a.getByText('Look at this duck!').waitFor();
  await a.getByAltText('Shared photo').click();
  await a.getByAltText('Full size photo').waitFor();
  await click(a, 'Close photo');
  for (const p of [a,b]) {
    const storage = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    assert(!storage.includes(code) && !storage.includes(hello));
  }
  console.log('Passed: photos and no message/codeword in web storage');
  for (const [caller, receiver, type] of [[a, b, 'Voice call'], [b, a, 'Video call']]) {
    await click(caller, type);
    await click(receiver, 'Accept call');
    await Promise.all([caller, receiver].map(p => p.locator('.call-contact p').getByText(/\d\d:\d\d/).waitFor()));
    await click(caller, 'Mute');
    await click(caller, 'Unmute');
    if (type === 'Video call') {
      await receiver.waitForFunction(() => document.querySelector('.peer-view')?.videoWidth > 0);
      await click(caller, 'Disable camera');
      await receiver.locator('.peer-view.hidden-media').waitFor({ state: 'attached' });
      await click(caller, 'Enable camera');
    }
    await click(receiver, 'End call');
    await caller.locator('.call-screen').waitFor({ state: 'detached' });
    console.log('Passed:', type);
  }
  await click(a, 'Chat information');
  await click(a, 'Clear chat');
  await click(a, 'Clear for both');
  await b.locator('.empty-chat').waitFor();
  await click(b, 'Lock and leave');
  await b.locator('.hero').waitFor();
  await a.keyboard.press('Escape');
  await a.locator('.hero').waitFor();
  console.log('Passed: shared history deletion and lock');
  if (existsSync(webkit.executablePath())) {
    const safari = await webkit.launch();
    browsers.push(safari);
    const phone = await open(safari, true);
    await join(phone);
    await click(phone, 'Lock and leave');
    console.log('Passed: mobile WebKit login');
  }
  assert.deepEqual(issues, []);
} finally {
  await Promise.all(browsers.map(browser => browser.close()));
  server.kill();
}

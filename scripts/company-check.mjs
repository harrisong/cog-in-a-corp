import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

// Stand in for the discovery relay only. The browsers negotiate real WebRTC
// connections; neither game actions nor save data pass through this fixture.
const relay = 'ws://127.0.0.1:19998';
const sockets = new Map();
const server = await createServer({ server: { host: '127.0.0.1', port: 5198, strictPort: false },
  define: { 'import.meta.env.VITE_COG_RELAY_URL': JSON.stringify(relay) } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function player(name, schedule = 'office') {
  const context = await browser.newContext();
  await context.routeWebSocket(`${relay}/**`, socket => {
    const subs = new Map(); sockets.set(socket, subs);
    socket.onClose(() => sockets.delete(socket));
    socket.onMessage(raw => {
      const [kind, value, filter] = JSON.parse(raw);
      if (kind === 'REQ') { subs.set(value, filter['#x']); socket.send(JSON.stringify(['EOSE', value])); }
      if (kind === 'CLOSE') subs.delete(value);
      if (kind === 'EVENT') {
        socket.send(JSON.stringify(['OK', value.id, true, '']));
        for (const [other, filters] of sockets) for (const [id, topics] of filters) {
          if (topics.includes(value.tags[0][1])) other.send(JSON.stringify(['EVENT', id, value]));
        }
      }
    });
  });
  const page = await context.newPage();
  await page.goto(server.resolvedUrls.local[0] + '?graphics=low&debug=1');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.locator('#player-name').fill(name);
  await page.selectOption('#work-schedule', schedule);
  await page.locator('[data-world=auto]').click();
  await page.locator('#hud').waitFor({ state: 'visible' });
  return page;
}

async function district(page) {
  await page.locator('#menu-btn').click(); await page.locator('.menu-actions [data-world]').click();
  await page.locator('#world-directory').waitFor();
}

try {
  const a = await player('Ada', 'remote');
  await district(a);
  const original = await a.locator('[data-office]:disabled').getAttribute('data-office');
  const b = await player('Bea');
  await district(b);
  assert.equal(await b.locator('[data-office]:disabled').getAttribute('data-office'), original, 'new arrival joins the existing office');
  await b.locator('#world-directory').getByText(/Ada \(WFH\)/).waitFor();
  await b.locator('[data-wave]').click(); await a.locator('#toasts').getByText('Bea waved at you.').waitFor();
  await a.keyboard.press('Escape'); await a.keyboard.press('KeyR');
  await a.locator('[data-pr-choice=review]').first().click(); await a.keyboard.press('Escape');
  await b.locator('#world-directory').getByText('Read a teammate’s diff: Ada').waitFor();
  await a.evaluate(() => window.__COG__.warp(0, -6));
  await a.waitForFunction(() => document.querySelector('#interaction-name').textContent === 'Video-call nook');
  await a.keyboard.press('KeyE'); await a.locator('[data-contact]').filter({hasText:'Demo owner'}).click();
  await a.locator('[data-action^="pilot-cover:"]').click();
  await a.keyboard.press('KeyE'); await a.locator('[data-action=pilot-call]').click();
  await b.waitForFunction(() => document.querySelector('#stock-value').textContent === '$144.00');
  await b.keyboard.press('Escape');
  // Two separate incidents contribute two deltas, even if neither player has
  // received the other's quote when clicking. Page-local overwrite would lose one.
  await Promise.all([a, b].map(async p => {
    const station = p === a ? { x: 3, z: -1, name: 'Remote incident console' } : { x: 19, z: -12, name: 'Production' };
    await p.evaluate(({x,z}) => window.__COG__.warp(x,z), station);
    await p.waitForFunction(name => document.querySelector('#interaction-name').textContent === name, station.name);
    await p.keyboard.press('KeyE'); await p.locator('[data-action=incident-start]').click();
  }));
  for (const p of [a, b]) await p.waitForFunction(() => document.querySelector('#stock-value').textContent === '$134.00');
  const lateArrival = await player('Cam');
  await lateArrival.waitForFunction(() => document.querySelector('#stock-value').textContent === '$134.00');
  await lateArrival.context().close();
  await district(b);
  await district(a); await a.locator('[data-found]').click();
  assert.equal(await a.locator('[data-office]:disabled').getAttribute('data-office'), original, 'one founder alone does not open a second office');
  await b.locator('[data-found]').click();
  await a.locator('#modal').waitFor({state:'hidden'}); await b.locator('#modal').waitFor({state:'hidden'});
  await district(a); await district(b);
  const second = await a.locator('[data-office]:disabled').getAttribute('data-office');
  assert.notEqual(second, original); assert.equal(await b.locator('[data-office]:disabled').getAttribute('data-office'), second);
  assert.equal(await b.locator('#stock-value').textContent(), '$142.80', 'each office has its own market');
  await b.locator('#world-directory').getByText('Read a teammate’s diff: Open').waitFor();
  await a.locator(`[data-office="${original}"]`).click();
  await a.keyboard.press('KeyR');
  assert.equal(await a.locator('.pr-note.reviewed, .pr-note:has(.reviewed)').count(), 1, 'personal shift progress resumes separately for each office');
  await a.context().close(); await b.reload(); await b.locator('[data-world=auto]').click(); await b.locator('#hud').waitFor({state:'visible'});
  await district(b); assert.equal(await b.locator('[data-office]:disabled').getAttribute('data-office'), second, 'same browser reopens its office alone');
  await b.locator(`[data-office="${original}"]`).click();
  await district(b);
  await b.locator('#world-directory').getByText('Read a teammate’s diff: Ada').waitFor();
  assert.equal(await b.locator('[data-office]:disabled').getAttribute('data-office'), original, 'a cached office survives all peers leaving');
  assert.equal(await b.locator('#stock-value').textContent(), '$134.00', 'the market survives everyone leaving');
  await b.keyboard.press('Escape');
  await b.evaluate(() => window.__COG__.warp(-9, 19));
  await b.waitForFunction(id => document.querySelector('#interaction-name').textContent === `Office ${id.slice(0, 8).toUpperCase()}`, second);
  await b.keyboard.press('KeyE');
  await b.waitForFunction(id => document.querySelector('#campus-label').textContent.includes(id.slice(0, 8).toUpperCase()), second);
  console.log('PASS · solo founding, automatic assignment, peer wave, shared board, two-browser founding, isolation and resume');
} finally { await browser.close(); await server.close(); }

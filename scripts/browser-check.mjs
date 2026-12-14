import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

await mkdir('artifacts', { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => { errors.push(error.message); console.error('Browser error:', error.message); });
await page.goto(`${process.env.BASE_URL || 'http://127.0.0.1:5174'}/?debug=1`, { waitUntil: 'networkidle' });
assert.match(await page.title(), /Cog in a Corp/, 'the intended game server is running');
await page.locator('#loading').waitFor({ state: 'detached' });
await page.screenshot({ path: 'artifacts/01-badge-in.png' });
await page.locator('#player-name').fill('Casey Park');
await page.locator('#start-form button[type=submit]').click();
await page.locator('#hud').waitFor({ state: 'visible' });
await page.waitForFunction(() => window.__COG__?.snapshot()?.elapsed > 0.3);
const colliders = await page.evaluate(() => window.__COG__.colliders());
// Check that every interaction anchor is physically reachable from the lobby.
const blocked = (x, z) => Math.abs(x) > 27.2 || Math.abs(z) > 19.9 || colliders.some(c => Math.abs(x - c.x) < c.w / 2 + 0.35 && Math.abs(z - c.z) < c.d / 2 + 0.35);
const visited = new Set(['0,24']), queue = [[0, 24]];
for (let i = 0; i < queue.length; i++) {
  const [x, z] = queue[i];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, nz = z + dz, key = `${nx},${nz}`;
    if (!visited.has(key) && !blocked(nx / 2, nz / 2)) { visited.add(key); queue.push([nx, nz]); }
  }
}
for (const [id, x, z] of [['desk', -9, 4.5], ['meeting', -17, -12], ['cafe', 17, 11], ['pod', -20, 12], ['server', 19, -12], ['hr', 7, -14], ['executive', -5, -15], ['bathroom', 22, 0], ['exit', 0, 17], ['lounge', -18.5, -2]]) {
  assert.ok(visited.has(`${x * 2},${z * 2}`), `${id} is reachable around office furniture`);
}
const before = await page.evaluate(() => window.__COG__.position());
await page.keyboard.down('KeyW');
await page.waitForFunction(before => Math.hypot(window.__COG__.position().x - before.x, window.__COG__.position().z - before.z) > 1, before);
await page.keyboard.up('KeyW');
await page.screenshot({ path: 'artifacts/02-office-floor.png' });

async function station(id, x, z) {
  await page.evaluate(({ x, z }) => window.__COG__.warp(x, z), { x, z });
  await page.waitForFunction(id => document.querySelector('#interaction-name')?.textContent === id, id);
  await page.keyboard.press('KeyE');
  await page.locator('#modal').waitFor({ state: 'visible' });
}
async function action(id) {
  await page.locator(`[data-action="${id}"]`).click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
}

await station('Your workstation', -9, 4.5);
await page.screenshot({ path: 'artifacts/03-code-review.png' });
assert.equal(await page.locator('[data-action=ship]').isDisabled(), true);
await action('review-patch');
await page.keyboard.press('KeyE'); await action('ship');
assert.ok((await page.evaluate(() => window.__COG__.snapshot())).completed.includes('ship'));

await station('The alignment room', -17, -12); await action('meeting-evidence');
await station('The golden handcuffs café', 17, 11); await action('clan-noodle');
await station('Focus pods', -20, 12); await action('hide');
await page.waitForFunction(() => window.__COG__.snapshot().completed.includes('hide'), undefined, { timeout: 60000 });

await station('Production', 19, -12); await action('incident-start');
await page.keyboard.press('KeyE');
const time = await page.evaluate(() => window.__COG__.snapshot().incidentRemaining);
await page.screenshot({ path: 'artifacts/04-incident-response.png' });
assert.equal(await page.evaluate(() => window.__COG__.snapshot().incidentRemaining), time, 'modal pauses incident timer');
await action('diagnose');
await page.keyboard.press('KeyE'); await action('recover');
await station('The corner office', -5, -15); await action('review-self');
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).completed.length, 6);

await page.keyboard.press('Tab');
await page.locator('#edit-name').fill('Casey CEO');
await page.locator('#edit-role').selectOption('ceo');
await page.locator('[name=npc-alex]').fill('Taylor');
const portrait = await page.evaluate(() => {
  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#d9a477'; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#273943'; ctx.fillRect(16, 22, 8, 8); ctx.fillRect(40, 22, 8, 8);
  return canvas.toDataURL('image/png').split(',')[1];
});
await page.locator('[data-face=player]').setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(portrait, 'base64') });
await page.waitForFunction(() => !!window.__COG__.snapshot().faces.player);
await page.locator('#cast-form button[type=submit]').click();
await page.keyboard.press('KeyE');
await page.locator('[data-action=review-team]').click();
await page.locator('[name=rating-alex]').selectOption('5');
await page.locator('#scorecard-form button[type=submit]').click();
await page.keyboard.press('KeyE'); await action('promote');
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).reports.alex, 'promoted');

await station('Elevators', 0, 17);
await page.locator('[data-action=end-day]').click();
await page.screenshot({ path: 'artifacts/05-day-in-review.png' });
await page.locator('[data-next-day]').click();
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).day, 2);
await page.reload({ waitUntil: 'networkidle' });
await page.locator('#resume-btn').click();
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).name, 'Casey CEO');
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).names.alex, 'Taylor');
assert.match((await page.evaluate(() => window.__COG__.snapshot())).faces.player, /^data:image\/jpeg;base64,/);
await page.keyboard.press('KeyM');
await page.screenshot({ path: 'artifacts/06-map.png' });
await page.keyboard.press('Escape');
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: 'artifacts/07-mobile.png' });
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
assert.deepEqual(errors, []);
console.log(JSON.stringify({ result: 'PASS', errors, render: await page.evaluate(() => window.__COG__.renderStats()), screenshots: 'artifacts/' }, null, 2));
} finally { await browser.close(); }

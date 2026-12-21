import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

await mkdir('artifacts', { recursive: true });
const server = process.env.BASE_URL ? null : await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: false } });
await server?.listen();
const baseUrl = (process.env.BASE_URL || server.resolvedUrls.local[0]).replace(/\/$/, '');
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => { errors.push(error.message); console.error('Browser error:', error.message); });
await page.goto(`${baseUrl}/?debug=1`, { waitUntil: 'networkidle' });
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
for (const [id, x, z] of [['desk', -9, 4.5], ['standup', 2, 11], ['meeting', -17, -11], ['cafe', 17, 11], ['arcade', 22, 19.5], ['pod', -20, 12], ['server', 19, -12], ['hr', 7, -14], ['executive', -5, -15], ['bathroom', 22, 0], ['exit', 0, 17], ['lounge', -18.5, -2]]) {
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

// The morning ritual: fifteen minutes, before 10:30, in front of witnesses.
await page.locator('#menu-btn').click();
await page.locator('[data-menu=end]').click();
assert.match(await page.locator('.team-debrief').innerText(), /Standup: still open until 10:30/);
assert.match(await page.locator('.team-debrief').innerText(), /3 still open\. Return to this shift to review them before clock-out/);
await page.locator('.debrief-back').click();
await station('The standup huddle', 2, 11);
await page.screenshot({ path: 'artifacts/13-standup.png' });
const beforeStandup = await page.evaluate(() => window.__COG__.snapshot());
await action('standup-blockers');
const afterStandup = await page.evaluate(() => window.__COG__.snapshot());
assert.equal(afterStandup.standup, 'done', 'standup can be completed inside the morning window');
assert.ok(afterStandup.completed.includes('standup'));
await page.keyboard.press('KeyJ');
assert.equal(await page.locator('[data-journal-track=standup] p').innerText(), afterStandup.standupRecap);
await page.keyboard.press('Escape');
assert.ok(afterStandup.teamTrust > beforeStandup.teamTrust, 'naming a real blocker earns team trust');

await station('Your workstation', -9, 4.5);
await page.screenshot({ path: 'artifacts/03-code-review.png' });
assert.equal(await page.locator('[data-action=ship]').isDisabled(), true);
assert.match(await page.locator('[data-action=ship]').innerText(), /review the AI-generated patch first/);

// Other people's code: read one properly, wave one through, and watch the queue shrink.
const queued = await page.evaluate(() => window.__COG__.snapshot().prs);
assert.equal(queued.length, 3, 'a review queue is waiting every shift');
assert.ok(queued.some(pr => pr.risk === 'risky'), 'at least one review deserves attention');
await page.locator('[data-action=pr-queue]').click();
await page.locator('.pr-card').first().waitFor({ state: 'visible' });
await page.screenshot({ path: 'artifacts/14-review-queue.png' });
const careful = queued.find(pr => pr.risk === 'risky');
await page.locator(`[data-pr="${careful.id}"][data-pr-choice=review]`).click();
await page.waitForFunction(id => window.__COG__.snapshot().prs.find(pr => pr.id === id).status === 'reviewed', careful.id);
const reviewed = await page.evaluate(() => window.__COG__.snapshot());
assert.ok(reviewed.relationships[careful.author] > afterStandup.relationships[careful.author], 'reading a risky review earns real trust');
assert.equal(reviewed.favors[careful.author], 1, 'a careful review earns a favour you can spend later');
assert.equal(reviewed.pendingIncident, 0, 'a review you actually read does not page you later');
await page.keyboard.press('Escape');

await page.keyboard.press('KeyR');
const note = page.locator('.pr-note').filter({ hasText: careful.key });
assert.ok((await note.locator('summary').innerText()).includes(careful.title));
await note.locator('summary').click();
assert.equal(await note.locator('p').innerText(), careful.detail, 'reopening a completed review recalls the actual finding');
await page.keyboard.press('Escape');

await page.keyboard.press('KeyE');
await action('review-patch');
await page.keyboard.press('KeyE'); await action('ship');
const shipped = await page.evaluate(() => window.__COG__.snapshot());
assert.ok(shipped.completed.includes('ship'));
assert.ok(/approved it/.test(shipped.lastResult), 'a teammate you treated well approves your merge');

// The 2026 workday: open the agent console and press Enter until the ticket is finished.
await page.keyboard.press('KeyE');
await page.locator('[data-action=agent-console]').click();
await page.locator('#agent-log').waitFor({ state: 'visible' });
const beforeAgent = await page.evaluate(() => window.__COG__.snapshot());
for (let turn = 0; turn < 60 && (await page.evaluate(() => window.__COG__.snapshot().agent.status)) === 'running'; turn++) {
  await page.keyboard.press('Enter');
  await page.waitForFunction(count => window.__COG__.snapshot().agent.turn > count, turn, { timeout: 5000 });
  if (turn === 3) await page.screenshot({ path: 'artifacts/12-agent-console.png' });
}
const vibed = await page.evaluate(() => window.__COG__.snapshot());
assert.equal(vibed.agent.status, 'ready', 'repeated Enter presses finish the agent ticket');
assert.equal(vibed.agent.progress, 100);
assert.ok(vibed.agent.turn >= 4, 'the session takes several supervised turns');
assert.ok(vibed.time > beforeAgent.time, 'agent turns consume the working day');
assert.ok(vibed.energy < beforeAgent.energy, 'supervising an agent costs energy');
// The last exit before production: read the branch until it is reviewable, then merge it.
assert.ok(vibed.agent.slop > 30, 'accepting every turn leaves an unreviewable diff');
for (let pass = 0; pass < 8 && (await page.evaluate(() => window.__COG__.snapshot().agent.slop)) > 30; pass++) {
  const slop = await page.evaluate(() => window.__COG__.snapshot().agent.slop);
  await page.locator('[data-agent-review]').click();
  await page.waitForFunction(previous => window.__COG__.snapshot().agent.slop < previous, slop, { timeout: 5000 });
}
assert.ok((await page.evaluate(() => window.__COG__.snapshot().agent.slop)) <= 30, 'reviewing the branch makes it defensible');
await page.locator('[data-agent-merge]').click();
await page.locator('#modal').waitFor({ state: 'hidden' });
const merged = await page.evaluate(() => window.__COG__.snapshot());
assert.equal(merged.agent.status, 'shipped');
assert.equal(merged.agentShipped, 1);
await page.keyboard.press('KeyE');
assert.equal(await page.locator('[data-action=agent-console]').isDisabled(), true, 'one agent ticket per shift');
await page.keyboard.press('Escape');

await station('The alignment room', -17, -11); await action('meeting-evidence');
await station('The golden handcuffs café', 17, 11);
assert.match(await page.locator('[data-action=clan-coffee]').innerText(), /30 extra seconds to respond to an incident/);
await page.locator('[data-coffee-arcade]').click();
const coffeeTime = await page.evaluate(() => window.__COG__.snapshot().time);
for (let run = 0; run < 4; run++) {
  const builds = page.locator('[data-brew]');
  await builds.nth(Math.floor(await builds.count() / 2)).click();
  if (run === 0) {
    const firstTestPassed = (await page.locator('#coffee-arcade .memory-list').innerText()).includes('#8 PASS');
    const range = firstTestPassed ? '#9 through #16' : '#1 through #8';
    assert.ok((await page.locator('[data-brew-suspects]').innerText()).includes(`8 possible culprits: ${range}`));
  }
}
assert.match(await page.locator('#coffee-arcade h3').innerText(), /Coffee restored/);
await page.locator('[data-duck]').click({ clickCount: 3 });
assert.match(await page.locator('[data-quack]').innerText(), /Staff Engineer/);
await page.locator('[data-rebrew]').click();
assert.equal(await page.locator('[data-brew]').count(), 15);
assert.match(await page.locator('[data-brew-suspects]').innerText(), /16 possible culprits: #1 through #16/);
assert.equal(await page.evaluate(() => window.__COG__.snapshot().time), coffeeTime);
await page.locator('[data-cafe]').click(); await action('clan-noodle');
await page.keyboard.press('KeyE');
await page.getByText('Today’s lunch table: Builders.').waitFor({ state: 'visible' });
await page.keyboard.press('Escape');
await station('Focus pods', -20, 12); await action('hide');
await page.evaluate(() => window.__COG__.idle(10));
assert.ok(await page.evaluate(() => window.__COG__.snapshot().completed.includes('hide')), 'ten seconds in cover completes the office objective');

await station('Production', 19, -12); await action('incident-start');
await page.keyboard.press('KeyE');
const time = await page.evaluate(() => window.__COG__.snapshot().incidentRemaining);
await page.screenshot({ path: 'artifacts/04-incident-response.png' });
assert.equal(await page.evaluate(() => window.__COG__.snapshot().incidentRemaining), time, 'modal pauses incident timer');
await action('diagnose');
assert.match(await page.locator('#incident-banner').innerText(), /ROLL BACK AT PRODUCTION/);
await page.keyboard.press('KeyE'); await action('recover');
await page.keyboard.press('KeyJ');
assert.match(await page.locator('[data-journal-track=hero] p').innerText(), /rolled it back, and verified that checkout was healthy again/);
await page.keyboard.press('Escape');
await station('The corner office', -5, -15); await action('review-self');
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).completed.length, 7);

// Teammates remember: the smirk lands on its target and leaks to everyone else.
const beforeSmirk = await page.evaluate(() => window.__COG__.snapshot());
await station('Jules', 5, 4);
assert.ok(await page.locator('.mood-chip').isVisible(), 'a colleague shows a readable mood for the day');
await action('smirk:jules');
const afterSmirk = await page.evaluate(() => window.__COG__.snapshot());
assert.ok(afterSmirk.relationships.jules < beforeSmirk.relationships.jules - 8, 'the smirk costs the person it was aimed at');
assert.ok(afterSmirk.memory.jules?.length, 'the colleague writes it down');
assert.ok(afterSmirk.relationships.sam < beforeSmirk.relationships.sam, 'and it reaches people who were not involved');
await page.keyboard.press('KeyE');
assert.ok(await page.locator('.memory-list p').first().isVisible(), 'the interaction panel shows what they remember');
await page.screenshot({ path: 'artifacts/15-teammate-memory.png' });
await page.keyboard.press('Escape');

await page.keyboard.press('Tab');
await page.locator('.org-editor summary').click();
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
await station('The corner office', -5, -15);
await page.locator('[data-action=review-team]').click();
await page.locator('[name=rating-alex]').selectOption('5');
await page.locator('#scorecard-form button[type=submit]').click();
await page.keyboard.press('KeyE'); await action('promote');
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).reports.alex, 'promoted');

await station('Elevators', 0, 17);
await page.locator('[data-action=end-day]').click();
await page.screenshot({ path: 'artifacts/05-day-in-review.png' });
assert.match(await page.locator('.team-debrief').innerText(), /Two people offer to help/, 'clock-out recalls the actual morning update after a full shift');
assert.match(await page.locator('.review-score').innerText(), /7\/7\s+STORIES COMPLETED/, 'the office debrief counts every journal objective');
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

// Plan a one-day WFH override on a recurring hybrid week, through the real UI.
await page.setViewportSize({ width: 1440, height: 1000 });
await page.keyboard.press('KeyB');
const beforePlanning = await page.evaluate(() => window.__COG__.snapshot());
assert.match(await page.locator('.life-summary-note').innerText(), /WFH streak: 0 · Recent shifts at home \(including today\): 0\/2/);
await page.locator('#plan-schedule').selectOption('remote');
assert.match(await page.locator('.calendar-day').nth(2).innerText(), /Strain: 3 straight WFH/);
  await page.locator('#plan-next').selectOption('office');
assert.match(await page.locator('.calendar-day').first().innerText(), /One-day override/);
assert.equal(await page.locator('.calendar-day').filter({ hasText: 'One-day override' }).count(), 1);
assert.equal(await page.locator('.calendar-day').nth(2).locator('.schedule-strain').count(), 0);
assert.match(await page.locator('.calendar-day').nth(3).innerText(), /Strain: 3 straight WFH/);
await page.locator('#plan-schedule').selectOption('hybrid');
await page.locator('#plan-next').selectOption('home');
await page.screenshot({ path: 'artifacts/08-hybrid-planner.png' });
await page.locator('#schedule-form button[type=submit]').click();
const planned = await page.evaluate(() => window.__COG__.snapshot());
assert.equal(planned.workplace, 'office');
assert.equal(planned.happiness, beforePlanning.happiness);
assert.equal(planned.freeTime, beforePlanning.freeTime);
await page.keyboard.press('Escape');
await page.locator('[data-menu=end]').click();
assert.match(await page.locator('[data-next-day]').textContent(), /Home/);
await page.locator('[data-next-day]').click();
await page.waitForFunction(() => window.__COG__.snapshot().workplace === 'home');
assert.equal(await page.locator('body').evaluate(body => body.classList.contains('working-home')), true);
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).freeTime, 210);
assert.match(await page.locator('#world canvas').getAttribute('aria-label'), /home apartment/);

const homeColliders = await page.evaluate(() => window.__COG__.colliders());
const homeBlocked = (x, z) => Math.abs(x) > 13.4 || Math.abs(z) > 12.3 || homeColliders.some(c => Math.abs(x - c.x) < c.w / 2 + 0.35 && Math.abs(z - c.z) < c.d / 2 + 0.35);
const homeVisited = new Set(['0,11']), homeQueue = [[0, 11]];
for (let i = 0; i < homeQueue.length; i++) {
  const [x, z] = homeQueue[i];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, nz = z + dz, key = `${nx},${nz}`;
    if (!homeVisited.has(key) && !homeBlocked(nx / 2, nz / 2)) { homeVisited.add(key); homeQueue.push([nx, nz]); }
  }
}
for (const [id, x, z] of [['desk', -7, -5], ['standup', 4, 5], ['meeting', 0, -6], ['cafe', 8, -5], ['pod', -8, 3], ['server', 3, -1], ['hr', 8, 3], ['executive', -2, -1], ['bathroom', 10, 8], ['exit', 1, 9], ['balcony', -7, 9]]) {
  assert.ok(homeVisited.has(`${x * 2},${z * 2}`), `home ${id} is reachable around furniture`);
}
await page.screenshot({ path: 'artifacts/09-home-office.png' });
// Standup from the pacing rug, then the day's unscripted interruption.
await station('The standup pacing rug', 4, 5); await action('standup-review');
assert.ok((await page.evaluate(() => window.__COG__.snapshot())).completed.includes('standup'));
await page.keyboard.press('KeyR');
const pledgedCard = page.locator('.pr-card').filter({ hasText: 'YOU PROMISED TO READ THIS ONE' });
assert.equal(await pledgedCard.count(), 1);
assert.match(await pledgedCard.locator('[data-pr-choice=review]').innerText(), /Finish by .*In time for your lunch promise/);
await pledgedCard.locator('[data-pr-choice=review]').click();
assert.match(await page.locator('[data-demo-handoff]').innerText(), /is rehearsing/);
assert.ok(await page.evaluate(() => Object.values(window.__COG__.snapshot().memory).flat().some(note => note.includes('by lunch and actually did'))));
await page.keyboard.press('Escape');
await page.evaluate(() => {
  const shift = window.__COG__.snapshot();
  window.__COG__.idle(Math.max(0, shift.nextEventAt - shift.elapsed) + 0.25);
});
assert.ok(await page.evaluate(() => window.__COG__.snapshot().event), 'an interruption arrives when its simulation timer expires');
const interrupted = await page.evaluate(() => window.__COG__.snapshot());
await page.keyboard.press('KeyG');
await page.locator('[data-event-option]').first().waitFor({ state: 'visible' });
await page.screenshot({ path: 'artifacts/16-office-event.png' });
await page.locator('[data-event-option]').first().click();
await page.locator('#modal').waitFor({ state: 'hidden' });
const handled = await page.evaluate(() => window.__COG__.snapshot());
assert.equal(handled.event, null, 'an interruption is resolved by choosing one of its options');
assert.ok(handled.eventsSeen.includes(interrupted.event), 'the day records which interruptions happened');

await station('Home workstation', -7, -5); await action('work-boundary');
await page.keyboard.press('KeyE'); await action('review-patch');
await page.keyboard.press('KeyE'); await action('ship');
await station('Video-call nook', 0, -6); await action('team-checkin');
await page.keyboard.press('KeyE');
assert.equal(await page.locator('[data-action=team-checkin]').isDisabled(), true);
const demoOwner = page.locator('[data-contact]').filter({ hasText: 'Demo owner' });
assert.equal(await demoOwner.count(), 1);
const demoKey = await page.evaluate(() => window.__COG__.snapshot().prs.find(pr => pr.demoOriginDay).key);
assert.ok((await demoOwner.innerText()).includes(demoKey));
await demoOwner.click();
assert.ok(await page.locator('.context-banner').filter({ hasText: `team demo · ${demoKey}` }).isVisible());
await page.keyboard.press('Escape'); await page.keyboard.press('KeyE');
await page.locator('[data-contact=alex]').click();
assert.equal(await page.locator('#modal h2').textContent(), 'Taylor');
await action('talk:alex');
await page.keyboard.press('KeyE'); await action('meeting-evidence');
await station('Your own kitchen', 8, -5);
await page.locator('[data-coffee-arcade]').click();
assert.equal(await page.locator('[data-brew]').count(), 15);
await page.locator('[data-cafe]').click(); await action('clan-noodle');
const homeLunch = await page.evaluate(() => window.__COG__.snapshot());
assert.match(homeLunch.lastResult, /Taylor remembers sharing lunch/);
assert.ok(homeLunch.memory.alex.some(note => note.includes('virtual lunch with the Builders')));
await station('Sofa & focus time', -8, 3); await action('personal-time');
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).freeTime, 90);
await page.keyboard.press('KeyE'); await action('hide');
await page.evaluate(() => window.__COG__.idle(10));
assert.ok(await page.evaluate(() => window.__COG__.snapshot().completed.includes('hide')), 'ten seconds of focus completes the home objective');
await station('Remote incident console', 3, -1); await action('incident-start');
assert.match(await page.locator('#incident-banner').innerText(), /INSPECT METRICS AT REMOTE INCIDENT CONSOLE/);
await page.keyboard.press('KeyE'); await action('diagnose');
assert.match(await page.locator('#incident-banner').innerText(), /ROLL BACK AT REMOTE INCIDENT CONSOLE/);
await page.keyboard.press('KeyE'); await action('recover');
await station('Review packet corner', -2, -1);
await page.locator('[data-action=review-team]').click();
await page.locator('#scorecard-form button[type=submit]').click();
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).completed.length, 7);
await page.keyboard.press('KeyM');
await page.screenshot({ path: 'artifacts/10-home-map.png' });
await page.keyboard.press('Escape');
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: 'artifacts/11-home-mobile.png' });
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
await page.reload({ waitUntil: 'networkidle' });
await page.locator('#resume-btn').click();
const homeResume = await page.evaluate(() => window.__COG__.snapshot());
assert.equal(homeResume.workplace, 'home'); assert.equal(homeResume.freeTime, 90);
assert.equal(homeResume.completed.length, 7);
assert.match(await page.locator('#world canvas').getAttribute('aria-label'), /home apartment/);
// The override is consumed; Thursday follows the hybrid schedule and Friday returns to the office.
await page.locator('#menu-btn').click(); await page.locator('[data-menu=end]').click();
assert.match(await page.locator('.review-score').innerText(), /7\/7\s+STORIES COMPLETED/, 'the remote debrief counts every journal objective');
assert.match(await page.locator('.team-debrief').innerText(), /reviewed before lunch/, 'the remote standup promise survives a reload');
await page.locator('[data-next-day]').click();
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).workplace, 'home');
await page.locator('#menu-btn').click(); await page.locator('[data-menu=end]').click(); await page.locator('[data-next-day]').click();
assert.equal((await page.evaluate(() => window.__COG__.snapshot())).workplace, 'office');
assert.match(await page.locator('#world canvas').getAttribute('aria-label'), /3D office/);
// On a phone there is no R key: the last review must not remove access to its notes.
await page.setViewportSize({ width: 390, height: 844 });
await page.locator('#review-btn').click();
const reviewsToRead = await page.locator('[data-pr-choice=review]').count();
assert.ok(reviewsToRead > 0);
for (let i = 0; i < reviewsToRead; i++) await page.locator('[data-pr-choice=review]').first().click();
await page.getByRole('button', { name: 'Today’s review notes' }).click();
assert.equal(await page.locator('.pr-note').count(), reviewsToRead);
assert.equal(await page.locator('#modal h2').innerText(), 'Your review queue is clear.');
await page.locator('.pr-note summary').first().click();
assert.ok(await page.locator('.pr-note[open] p').isVisible());
assert.deepEqual(errors, []);
console.log(JSON.stringify({ result: 'PASS', errors, render: await page.evaluate(() => window.__COG__.renderStats()), screenshots: 'artifacts/' }, null, 2));
} finally { await browser.close(); await server?.close(); }

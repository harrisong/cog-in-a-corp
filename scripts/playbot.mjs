import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const url = process.env.GAME_URL || 'http://localhost:5174';
const data = process.env.PLAYBOT_DATA || '.playbot';
const issues = join(data, 'issues');
await mkdir(issues, { recursive: true });
const viewers = new Set();
const history = [];
const known = new Set();
let context;
let stopping = false;

async function report(kind, message) {
  const id = createHash('sha256').update(JSON.stringify([url, kind, message])).digest('hex');
  if (known.has(id)) return;
  const finding = { time: new Date().toISOString(), url, kind, message, actions: [...history] };
  try {
    await writeFile(join(issues, `${id}.json`), JSON.stringify(finding, null, 2), { flag: 'wx' });
    console.error('Filed', kind, message);
  } catch (error) {
    if (error.code !== 'EEXIST') { console.error('Issue storage failed:', error); return; }
  }
  known.add(id);
}

const server = createServer((req, res) => {
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Playbot live</title><style>body{margin:0;background:#111;color:white}p{position:absolute;inset:45% 0;text-align:center;z-index:-1}img{display:block;width:100vw;height:100vh;object-fit:contain}</style><p>Connecting to gameplay…</p><img src="/live" alt="">');
  }
  if (req.url !== '/live') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=frame', 'Cache-Control': 'no-store' });
  res.flushHeaders();
  viewers.add(res);
  res.on('close', () => viewers.delete(res));
});
const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || '127.0.0.1';
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
} catch (error) {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`Port ${port} is already in use. If playbot is running, open http://${host}:${port}/ to watch it.`);
  process.exit(1);
}

async function stream(page) {
  const session = await page.context().newCDPSession(page);
  let nextFrame = 0;
  const interval = 1000 / 24;
  session.on('Page.screencastFrame', ({ data, sessionId }) => {
    void session.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const now = performance.now();
    if (!viewers.size || now < nextFrame) return;
    nextFrame = Math.max(nextFrame + interval, now);
    const jpeg = Buffer.from(data, 'base64');
    const frame = Buffer.concat([Buffer.from(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg.length}\r\n\r\n`), jpeg, Buffer.from('\r\n')]);
    for (const viewer of viewers) if (!viewer.writableNeedDrain) viewer.write(frame);
  });
  let capturing = false;
  while (!stopping && !page.isClosed()) {
    if (Boolean(viewers.size) !== capturing) {
      capturing = Boolean(viewers.size);
      if (capturing) await session.send('Page.startScreencast', { format: 'jpeg', quality: 65, maxWidth: 1280, maxHeight: 720 });
      else await session.send('Page.stopScreencast');
    }
    await wait(200);
  }
}

function record(action) {
  history.push(action);
  if (history.length > 30) history.shift();
}

async function play(page) {
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => void report('game exception', error.stack || error.message));
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).origin === new URL(url).origin)
      void report('resource failure', `${response.status()} ${response.url()}`);
  });
  const gameUrl = new URL(url);
  gameUrl.searchParams.set('playbot', '1');
  if (!gameUrl.searchParams.has('graphics')) gameUrl.searchParams.set('graphics', 'low');
  await page.goto(gameUrl.href, { waitUntil: 'domcontentloaded' });
  await page.locator('#start-form').waitFor();
  while (!stopping) {
    if (await page.locator('#start-form').isVisible()) {
      await page.locator('#loading').waitFor({ state: 'hidden', timeout: 60000 });
      const resume = page.locator('#return-resume:visible, #resume-btn:visible').first();
      const button = await resume.isVisible() ? resume : page.locator('#start-form button[type=submit]');
      record(await button.innerText());
      await button.click();
      await page.locator('#hud').waitFor();
    } else if (await page.locator('#modal').isVisible()) {
      const choices = page.locator('#modal :is([data-next-day], [data-action=standup-blockers], [data-action=review-patch], [data-action=ship], [data-action=meeting-evidence], [data-action=clan-noodle], [data-action=hide], [data-action=incident-start], [data-action=diagnose], [data-action=recover], [data-action=review-self], [data-action=review-team], [data-action=end-day], button[type=submit]):visible:enabled');
      const count = await choices.count();
      if (count) {
        const ship = page.locator('[data-action=ship]:visible:enabled');
        const choice = await ship.count() ? ship : choices.first();
        const action = await choice.getAttribute('data-action');
        record(await choice.innerText());
        await choice.click();
        if (action === 'hide') await page.waitForFunction(() => window.playbotMap.objective()?.id !== 'pod', undefined, { timeout: 90000 });
      } else await page.keyboard.press('Escape');
    } else {
      const objective = await page.evaluate(() => window.playbotMap.objective());
      const target = await page.locator('#interact-btn').isVisible() ? await page.locator('#interaction-name').innerText() : '';
      if (target === objective.name) {
        record(`Interact: ${target}`);
        await page.keyboard.press('e');
      } else {
        const leg = await page.evaluate(goal => window.playbotMap.route(goal), objective);
        if (!leg) throw new Error(`No walkable route to ${objective.name}`);
        const { key, axis, destination, sign } = leg;
        record(`Walk to ${objective.name}: ${key}`);
        await page.keyboard.down(key);
        try {
          await page.waitForFunction(({ axis, destination, sign }) => sign * (window.playbotMap.position()[axis] - destination) >= -0.12, { axis, destination, sign }, { timeout: 5000 });
        } catch (error) { if (error.name !== 'TimeoutError') throw error; }
        finally { await page.keyboard.up(key); }
      }
    }
    await wait(350);
  }
}

for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
  stopping = true;
  server.close();
  for (const viewer of viewers) viewer.end();
  void context?.close();
});
while (!stopping) {
  try {
    context = await chromium.launchPersistentContext(join(data, 'profile'), {
      headless: true, viewport: { width: 1600, height: 900 },
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const page = context.pages()[0] || await context.newPage();
    await Promise.race([play(page), stream(page)]);
  } catch (error) {
    if (!stopping) await report('agent session failure', error.message);
  } finally {
    await context?.close().catch(() => {});
  }
  if (!stopping) await wait(5000);
}

import './style.css';
import { CAMPUSES, COLLEAGUES, FEED, MISSIONS, ROLES, STATIONS, type Campus, type Role } from './data';
import { actionsFor, applyAction, dailyScore, loadGame, newGame, nextDay, performanceLabel, SAVE_KEY, tick, type GameState, type Outcome } from './simulation';
import { OfficeWorld } from './world';
import { OfficeAudio } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const icons: Record<string, string> = {
  cog: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8m0-12.8-2.8 2.8m-7.2 7.2-2.8 2.8"/><circle cx="12" cy="12" r="4"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  chart: '<path d="m3 17 6-6 4 3 8-10M15 4h6v6"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12c6 4 12 4 18 0m-9 1v3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  chat: '<path d="M21 11a9 9 0 0 1-9 9H3l2-5A9 9 0 1 1 21 11Z"/><path d="M8 10h8m-8 4h5"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/>',
  music: '<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
  heart: '<path d="M20 5c-3-3-7-1-8 2-1-3-5-5-8-2-5 5 8 15 8 15S25 10 20 5Z"/>',
  coffee: '<path d="M4 8h13v8a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm13 1h2a3 3 0 0 1 0 6h-2M7 2v3m4-3v3m4-3v3"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M7 3v6h9V3M7 21v-8h10v8"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01"/>',
};
const icon = (name: string, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.cog}</svg>`;
let saved: GameState | null = null;
try { saved = loadGame(localStorage.getItem(SAVE_KEY)); } catch { /* Private-mode storage can be unavailable. */ }
let state: GameState | null = null;
let nearest: string | null = null;
let activeTarget: string | null = null;
let trackedMission = 'ship';
let currentFeed = 0;
let lastHud = 0;
let lastSave = 0;
let wasWatched = false;
let saveWarningShown = false;
let returnFocus: HTMLElement | null = null;
const audio = new OfficeAudio();

$('#app').innerHTML = `
  <div id="world"></div>
  <div class="vignette"></div>
  <header class="topbar">
    <a class="brand" href="#" aria-label="Cog in a Corp home">${icon('cog', 'brand-symbol')}<span>cog<span class="brand-light"> in a </span>corp<small>A WORKPLACE SURVIVAL SANDBOX</small></span></a>
    <div class="top-location"><span class="live-dot"></span><span id="campus-label">MONOLITH / RAINIER CAMPUS</span><span class="top-divider"></span><span class="build-label">VERTICAL SLICE 0.1</span></div>
    <nav class="top-actions" aria-label="Game tools">
      <button class="icon-button" id="music-btn" title="Original ambient music" aria-label="Turn on ambient music" aria-pressed="false">${icon('music')}</button>
      <button class="icon-button" id="help-btn" title="How to play (H)" aria-label="How to play">${icon('help')}</button>
      <button class="icon-button" id="menu-btn" title="Pause menu (Escape)" aria-label="Pause menu">${icon('menu')}</button>
    </nav>
  </header>

  <section id="intro" aria-labelledby="intro-title">
    <div class="intro-content">
      <div class="eyebrow"><span class="small-line"></span> WELCOME TO THE HUMAN RESOURCES</div>
      <h1 id="intro-title">Open world.<br>Open office.<br><em>Closed roadmap.</em></h1>
      <p class="intro-copy">You’re not the chosen one.<br>You’re employee <span class="mono">#0042.</span></p>
      <p class="intro-description">Explore the campus. Play the politics. Save production.<br>Try to leave with your soul—and your stock options.</p>
      <form id="start-form">
        <div class="setup-label"><span>YOUR EMPLOYEE BADGE</span><span>ACCESS: QUESTIONABLE</span></div>
        <label class="field-label" for="player-name">Preferred name</label>
        <input id="player-name" name="name" maxlength="24" value="Alex Chen" autocomplete="off" required />
        <div class="form-row">
          <div><label class="field-label" for="role">Your place in the org chart</label><select id="role" name="role">${Object.entries(ROLES).map(([key, value]) => `<option value="${key}">${value.name}</option>`).join('')}</select></div>
          <div><label class="field-label" for="campus">Campus</label><select id="campus" name="campus">${Object.entries(CAMPUSES).map(([key, value]) => `<option value="${key}">${value.name}</option>`).join('')}</select></div>
        </div>
        <p class="role-flavor" id="role-flavor">${ROLES.ic.title}</p>
        <button class="primary-button start-button" type="submit"><span>Badge in ${icon('arrow')}</span><span class="button-note">YOUR FIRST DAY AWAITS</span></button>
        ${saved ? `<button class="resume-button" type="button" id="resume-btn">${icon('save')} Continue as ${escape(saved.name)} · Day ${saved.day} ${icon('arrow')}</button>` : ''}
      </form>
      <div class="intro-footer"><span>${icon('briefcase')} SINGLE PLAYER</span><span>${icon('map')} FREE ROAM</span><span>${icon('coffee')} QUESTIONABLE PERKS</span></div>
    </div>
    <div class="world-caption"><span class="caption-line"></span><div><span class="eyebrow">MONOLITH TECHNOLOGIES</span><strong>Great place to work.<sup>™</sup></strong><small>*According to the slide deck.</small></div></div>
    <div class="intro-version"><span class="live-dot"></span> PLAYABLE 3D PROTOTYPE <span>01 / THE MONDAY BUILD</span></div>
  </section>

  <main id="hud" class="hidden" aria-label="Game heads-up display">
    <section class="day-panel">
      <div class="eyebrow"><span class="live-dot"></span><span id="day-label">MONDAY, AGAIN.</span></div>
      <h1>Another day.<br><span>Another deliverable.</span></h1>
      <div class="shift-info"><span id="time-label">09:00 AM</span><span class="dot-separator">·</span><span id="role-label">IC · L4</span></div>
      <div class="status-pill" id="watch-status">${icon('eye')} <span>FLYING UNDER THE RADAR</span></div>
    </section>
    <section class="market-panel glass" aria-label="Company stock price">
      <div class="market-top"><span id="stock-symbol">NASDAQ: COG</span><span class="live-dot"></span><span>LIVE</span></div>
      <div class="market-value"><strong id="stock-value">$142.80</strong><span id="stock-change">+3.48%</span></div>
      <svg id="stock-chart" viewBox="0 0 180 34" aria-label="Stock price history"><path id="stock-fill"/><polyline id="stock-line"/></svg>
      <div class="market-footer">Your work moves markets.<br><span>Sometimes in the wrong direction.</span></div>
    </section>
    <section class="mission-panel glass">
      <div class="panel-heading"><span>${icon('briefcase')} THE MONDAY AGENDA</span><button id="journal-btn" class="text-button" aria-label="Open mission journal">J ${icon('arrow')}</button></div>
      <div class="mission-progress"><span id="mission-count">0 OF 6</span><div><i id="mission-progress-bar"></i></div><span>OPTIONAL. MOSTLY.</span></div>
      <div id="mission-list"></div>
      <div class="mission-footnote">${icon('pin')} Select an objective to track it.</div>
    </section>
    <section class="player-stats glass" aria-label="Employee status">
      <div class="employee-line"><div class="avatar-mini" id="avatar-mini">AC</div><div><strong id="employee-name">Alex Chen</strong><span id="performance-label">MEETS SOME EXPECTATIONS</span></div><button id="cast-btn" class="icon-button" title="Customize characters" aria-label="Customize characters">${icon('people')}</button></div>
      <div class="stat-row"><span>${icon('bolt')} ENERGY</span><div class="stat-track"><i id="energy-bar"></i></div><b id="energy-value">88</b></div>
      <div class="stat-row stress"><span>${icon('heart')} STRESS</span><div class="stat-track"><i id="stress-bar"></i></div><b id="stress-value">18</b></div>
      <div class="stat-row bladder"><span>${icon('coffee')} URGENCY</span><div class="stat-track"><i id="bladder-bar"></i></div><b id="bladder-value">12</b></div>
      <div class="stat-footer"><span>REP <b id="rep-value">36</b></span><span>INFLUENCE <b id="influence-value">18</b></span><span>HEAT <b id="heat-value">0</b></span></div>
    </section>
    <section class="minimap-panel glass">
      <button id="map-btn" class="map-heading">${icon('map')} FLOOR 04 / THE ECOSYSTEM <span>M ↗</span></button>
      <canvas id="minimap" width="260" height="188" aria-label="Office map. Mint triangle is you; orange dots are managers."></canvas>
      <div class="map-legend"><span><i class="legend-player"></i> YOU</span><span><i class="legend-manager"></i> MANAGEMENT</span><span id="coords">F04</span></div>
    </section>
    <section class="feed-panel glass">
      <div class="panel-heading"><span>${icon('chat')} WATERCOOLER</span><span class="feed-live">ANONYMOUS · FICTIONAL</span></div>
      <div id="feed-content"></div>
      <button id="feed-next" class="feed-next">Another completely unverified take ${icon('arrow')}</button>
    </section>
    <div id="incident-banner" class="incident-banner hidden" role="status"></div>
    <div id="interaction" class="interaction hidden"><span class="keycap large">E</span><div><span class="eyebrow">YOU’RE IN RANGE</span><strong id="interaction-name"></strong><span id="interaction-subtitle"></span></div><button id="interact-btn" aria-label="Interact with nearby location">${icon('arrow')}</button></div>
    <div id="navigation" class="navigation"><span id="nav-icon">◇</span><span id="navigation-text">Your workstation</span><b id="navigation-distance">18m</b></div>
    <div class="controls-bar"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> MOVE</span><span><kbd>SHIFT</kbd> SPRINT</span><span><kbd>E</kbd> INTERACT</span><span><kbd>C</kbd> HIDE</span><span>RIGHT DRAG <b>ORBIT</b></span><span>SCROLL <b>ZOOM</b></span></div>
    <div class="touch-controls" aria-label="Touch movement"><button data-move="KeyW" aria-label="Move forward">↑</button><button data-move="KeyA" aria-label="Move left">←</button><button data-move="KeyS" aria-label="Move back">↓</button><button data-move="KeyD" aria-label="Move right">→</button></div>
  </main>
  <div id="toasts" aria-live="polite" aria-atomic="false"></div>
  <dialog id="modal"><div id="modal-body"></div></dialog>
  <div id="loading"><div class="loading-symbol">${icon('cog')}</div><span>Provisioning your workspace…</span><small>At least this onboarding is quick.</small></div>
`;

let world: OfficeWorld;
try {
  world = new OfficeWorld($('#world'));
  world.setMap($('#minimap'));
  $('#loading').classList.add('loaded');
  setTimeout(() => $('#loading').remove(), 600);
} catch (error) {
  $('#loading').innerHTML = `<h2>Your office needs WebGL.</h2><p>Enable hardware acceleration in a current desktop browser, then reload.</p><button class="primary-button" onclick="location.reload()">Try again</button>`;
  throw error;
}

const modal = $<HTMLDialogElement>('#modal');
function showModal(content: string, wide = false) {
  world.keys.clear();
  returnFocus = document.activeElement as HTMLElement;
  $('#modal-body').innerHTML = content;
  modal.classList.toggle('wide', wide);
  if (!modal.open) modal.showModal();
}
function closeModal() {
  modal.close(); activeTarget = null; world.keys.clear();
  returnFocus?.focus();
}
modal.addEventListener('close', () => {
  // Native close events are queued; a fast E press may already have reopened the dialog.
  if (modal.open) return;
  activeTarget = null; world.keys.clear(); world.setMap($('#minimap'));
});
modal.addEventListener('click', event => {
  if (event.target === modal) {
    const rect = modal.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeModal();
  }
});
const modalHeader = (eyebrow: string, title: string, subtitle: string) => `<div class="modal-top"><span class="eyebrow">${eyebrow}</span><button class="icon-button" data-close aria-label="Close dialog">${icon('close')}</button></div><h2>${title}</h2><p class="modal-subtitle">${subtitle}</p>`;

function toast(outcome: Outcome) {
  const div = document.createElement('div'); div.className = `toast ${outcome.tone}`;
  div.innerHTML = `${icon(outcome.tone === 'good' ? 'check' : outcome.tone === 'bad' ? 'bolt' : 'chat')}<span>${escape(outcome.text)}</span>`;
  $('#toasts').append(div);
  while ($('#toasts').children.length > 3) $('#toasts').firstElementChild?.remove();
  setTimeout(() => { div.classList.add('leaving'); setTimeout(() => div.remove(), 300); }, 7500);
}
function save(notify = false) {
  if (!state) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    if (notify) toast({ text: 'Progress saved on this browser. Your badge will still work tomorrow.', tone: 'good' });
  } catch {
    if (notify || !saveWarningShown) { toast({ text: 'Browser storage is unavailable. This shift is playable, but progress cannot be saved here.', tone: 'info' }); saveWarningShown = true; }
  }
}
function start(game: GameState) {
  state = game; nearest = null; world.syncCharacter(state); world.resetPosition();
  (document.activeElement as HTMLElement)?.blur();
  $('#interaction').classList.add('hidden');
  $('#intro').classList.add('hidden'); $('#hud').classList.remove('hidden'); document.body.classList.add('playing');
  $('#campus-label').textContent = `${state.company.toUpperCase()} / ${CAMPUSES[state.campus].label.toUpperCase()}`;
  trackedMission = MISSIONS.find(m => !state!.completed.includes(m.id))?.id || 'ship';
  updateFeed(); updateHud(); save();
  toast({ text: `Welcome, ${state.name}. WASD to explore, E to interact. Your first stop is the glowing mint marker at your workstation.`, tone: 'info' });
}
$('#start-form').addEventListener('submit', e => {
  e.preventDefault();
  start(newGame($<HTMLInputElement>('#player-name').value, $<HTMLSelectElement>('#role').value as Role, $<HTMLSelectElement>('#campus').value as Campus));
});
$('#role').addEventListener('change', () => { $('#role-flavor').textContent = ROLES[$<HTMLSelectElement>('#role').value as Role].title; });
$('#campus').addEventListener('change', () => {
  const campus = CAMPUSES[$<HTMLSelectElement>('#campus').value as Campus];
  $('#campus-label').textContent = `MONOLITH / ${campus.label.toUpperCase()}`;
});
document.querySelector('#resume-btn')?.addEventListener('click', () => { if (saved) start(saved); });
$('.brand').addEventListener('click', e => { e.preventDefault(); if (state) openMenu(); });
$('#music-btn').addEventListener('click', async () => {
  try {
    const enabled = await audio.toggle();
    $('#music-btn').classList.toggle('enabled', enabled);
    $('#music-btn').setAttribute('aria-pressed', String(enabled));
    $('#music-btn').setAttribute('aria-label', enabled ? 'Turn off ambient music' : 'Turn on ambient music');
    toast({ text: enabled ? 'Now playing: Harbour After Hours · original procedural ambient.' : 'Ambient music off. Enjoy the sound of alignment.', tone: 'info' });
  } catch { toast({ text: 'Audio is unavailable in this browser.', tone: 'info' }); }
});

function updateFeed() {
  const feed = FEED[currentFeed % FEED.length];
  $('#feed-content').innerHTML = `<div class="feed-author"><span class="anonymous-avatar">a/</span><span>${feed.author}</span><span class="feed-tag">${feed.tag}</span></div><p>“${feed.text}”</p><span class="feed-reactions">♡ ${42 + currentFeed * 13} <span>↳ ${8 + currentFeed * 3} fellow cogs relate</span></span>`;
}
$('#feed-next').addEventListener('click', () => { currentFeed++; updateFeed(); });

function targetInfo(id: string) {
  const station = STATIONS.find(s => s.id === id);
  if (station) return { name: station.name, subtitle: station.subtitle, color: station.color, marker: station.marker };
  const npc = COLLEAGUES.find(c => c.id === id)!;
  return { name: state?.names[id] || npc.name, subtitle: `${npc.role} · ${npc.personality}`, color: npc.color, marker: 'PEER' };
}
function interaction(target: string) {
  if (!state) return;
  activeTarget = target;
  const info = targetInfo(target), colleague = COLLEAGUES.find(c => c.id === target);
  const actions = actionsFor(state, target);
  showModal(`${modalHeader(`${colleague ? 'A FELLOW COG' : `FLOOR 04 / ${info.marker}`} <span class="paused-label">TIME PAUSED</span>`, escape(info.name), escape(info.subtitle))}
    ${colleague ? `<div class="relationship"><span>RELATIONSHIP</span><div class="stat-track"><i style="width:${state.relationships[target]}%"></i></div><b>${state.relationships[target]} / 100</b></div>` : ''}
    ${target === 'server' && state.incident !== 'stable' ? `<div class="context-banner ${state.incident === 'resolved' ? '' : 'danger'}">${icon('bolt')} ${state.incident === 'resolved' ? 'Service restored. You saved the day.' : `SEV-1 · ${Math.ceil(state.incidentRemaining)}s remaining · ${state.incident === 'diagnosed' ? 'Root cause isolated. Roll back.' : 'Diagnosis required.'}`}</div>` : ''}
    ${target === 'desk' && state.pip ? `<div class="context-banner danger">PIP · ${Math.ceil(state.pip)}s remaining · ${state.pipWork}/3 deliverables</div>` : ''}
    <div class="action-list">${actions.map(a => `<button class="action-card" data-action="${a.id}" ${a.disabled ? 'disabled' : ''}><span><strong>${escape(a.label)}</strong><small>${escape(a.description)}</small></span><span class="action-tag">${a.disabled ? ((state!.cooldowns[a.id] || 0) > state!.elapsed ? `WAIT ${Math.ceil(state!.cooldowns[a.id] - state!.elapsed)}s` : 'UNAVAILABLE') : a.tag || 'CHOOSE'} ${icon('arrow')}</span></button>`).join('')}</div>
    <div class="modal-bottom"><span>${icon('eye')} Every choice has an org-chart-shaped consequence.</span><button class="text-button" data-close>BACK TO WORK <kbd>ESC</kbd></button></div>`);
}
function interact() { if (state && nearest && !modal.open) interaction(nearest); }
$('#interact-btn').addEventListener('click', interact);
$('#interaction').addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) interact(); });

function updateHud() {
  if (!state) return;
  const hour = Math.floor(state.time / 60), minute = Math.floor(state.time % 60);
  $('#time-label').textContent = `${String(hour > 12 ? hour - 12 : hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
  $('#day-label').textContent = `DAY ${String(state.day).padStart(2, '0')} / ${['MONDAY, AGAIN.', 'TUESDAY. STILL HERE.', 'WEDNESDAY. HALFWAY.', 'THURSDAY. ALMOST.', 'FRIDAY. DON’T DEPLOY.'][(state.day - 1) % 5]}`;
  $('#employee-name').textContent = state.name; $('#avatar-mini').textContent = state.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
  $('#role-label').textContent = ROLES[state.role].short;
  $('#performance-label').textContent = performanceLabel(state);
  for (const stat of ['energy', 'stress', 'bladder'] as const) {
    $(`#${stat}-bar`).style.width = `${state[stat]}%`; $(`#${stat}-value`).textContent = String(Math.round(state[stat]));
    $(`#${stat}-value`).classList.toggle('warning', stat === 'energy' ? state[stat] < 20 : state[stat] > 80);
  }
  $('#rep-value').textContent = String(Math.round(state.reputation));
  $('#influence-value').textContent = String(Math.round(state.influence));
  $('#heat-value').textContent = String(Math.round(state.heat));
  $('#heat-value').classList.toggle('warning', state.heat > 50);
  $('#stock-symbol').textContent = `${state.company.toUpperCase()}: ${CAMPUSES[state.campus].stock}`;
  $('#stock-value').textContent = `$${state.stock.toFixed(2)}`;
  const delta = (state.stock - 138) / 138 * 100;
  $('#stock-change').textContent = `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}%`;
  $('#stock-change').classList.toggle('negative', delta < 0);
  const min = Math.min(...state.stockHistory) - 1, max = Math.max(...state.stockHistory) + 1;
  const points = state.stockHistory.map((n, i) => `${i / Math.max(1, state!.stockHistory.length - 1) * 180},${30 - (n - min) / (max - min) * 28}`).join(' ');
  $('#stock-line').setAttribute('points', points);
  $('#stock-fill').setAttribute('d', `M0 34 L${points.replaceAll(' ', ' L')} L180 34 Z`);
  $('#mission-count').textContent = `${state.completed.length} OF 6`;
  $('#mission-progress-bar').style.width = `${state.completed.length / 6 * 100}%`;
  $('#mission-list').innerHTML = MISSIONS.map((m, i) => `<button class="mission-item ${state!.completed.includes(m.id) ? 'complete' : ''} ${trackedMission === m.id ? 'tracked' : ''}" data-track="${m.id}"><span class="mission-number">${state!.completed.includes(m.id) ? icon('check') : `0${i + 1}`}</span><span>${m.title}</span>${trackedMission === m.id ? '<i class="tracking-dot"></i>' : ''}</button>`).join('');
  const watchedLabel = state.hidden ? `HIDDEN · ${Math.floor(state.hiddenTime)}s` : wasWatched ? 'MANAGEMENT HAS LINE OF SIGHT' : state.heat > 55 ? 'YOUR NAME IS IN A DOCUMENT' : 'FLYING UNDER THE RADAR';
  $('#watch-status span').textContent = watchedLabel;
  $('#watch-status').classList.toggle('watched', wasWatched || state.heat > 55);
  const banners = [];
  if (['active', 'diagnosed'].includes(state.incident)) banners.push(`SEV-1 · ${Math.ceil(state.incidentRemaining)}s · HEAD TO PRODUCTION`);
  if (state.pip) banners.push(`PIP · ${Math.ceil(state.pip)}s · ${state.pipWork}/3 DELIVERABLES`);
  if (state.bladder > 85) banners.push('BIO BREAK REQUIRED · FIND THE BLUE MARKER');
  $('#incident-banner').classList.toggle('hidden', !banners.length);
  $('#incident-banner').textContent = banners.join(' / ');
  const mission = MISSIONS.find(m => m.id === trackedMission)!;
  const station = STATIONS.find(s => s.id === mission.station)!;
  const distance = Math.hypot(world.position.x - station.x, world.position.z - station.z);
  $('#navigation-text').textContent = state.completed.length === 6 ? 'All done. Clock out at the elevators.' : station.name;
  $('#navigation-distance').textContent = state.completed.length === 6 ? '' : `${Math.round(distance)}m`;
  $('#coords').textContent = `${state.clan || 'UNAFFILIATED'}`.toUpperCase();
}

function openJournal() {
  if (!state) return;
  showModal(`${modalHeader('YOUR PERSONAL ROADMAP', 'The Monday agenda.', 'Six ways to leave this place slightly better—or at least more interesting.')}
    <div class="journal-grid">${MISSIONS.map((m, i) => `<button class="journal-card ${state!.completed.includes(m.id) ? 'done' : ''}" data-journal-track="${m.id}"><span class="eyebrow">${state!.completed.includes(m.id) ? '✓ COMPLETE' : `SIDE QUEST 0${i + 1}`}</span><h3>${m.title}</h3><p>${m.text}</p><span class="reward">${m.reward} ${icon('arrow')}</span></button>`).join('')}</div>
    <div class="context-banner">Free roam is the point. Try different decisions, switch roles, or clock out whenever you want.</div>`, true);
}
$('#journal-btn').addEventListener('click', openJournal);

function openMap() {
  if (!state) return;
  showModal(`${modalHeader('FLOOR 04 / MONOLITH TECHNOLOGIES', 'The corporate ecosystem.', 'Mint is you. Orange is management. Most doors are metaphorical.')}
    <div class="map-layout"><canvas id="large-map" width="620" height="480" aria-label="Expanded office map"></canvas><div class="map-directory">${STATIONS.map(s => `<div><span style="color:${s.color}">${s.marker}</span><strong>${s.name}</strong></div>`).join('')}</div></div>
    <div class="modal-bottom">${icon('pin')} Use WASD to explore. Room markers match the map.</div>`, true);
  world.setMap($('#large-map')); world.drawMap(nearest, true);
}
$('#map-btn').addEventListener('click', openMap);

function openHelp() {
  showModal(`${modalHeader('EMPLOYEE ONBOARDING / THE USEFUL PART', 'A quick orientation.', 'Corporate survival is a contact sport. Start with the controls.')}
    <div class="help-grid"><div><kbd>W A S D</kbd><span>Move relative to the camera</span></div><div><kbd>SHIFT</kbd><span>Sprint (costs energy and attracts managers)</span></div><div><kbd>E</kbd><span>Interact near glowing room markers or colleagues</span></div><div><kbd>C</kbd><span>Hide near a focus pod; move to leave cover</span></div><div><kbd>RIGHT DRAG</kbd><span>Orbit the camera · scroll to zoom</span></div><div><kbd>J / M / TAB</kbd><span>Mission journal / floor map / character editor</span></div><div><kbd>H / ESC</kbd><span>Help / pause menu</span></div></div>
    <h3>How to survive your first shift</h3><ol class="help-steps"><li>Go to your workstation. Review the patch, then ship it.</li><li>Explore the café, meeting room, and executive office for side quests.</li><li>Find a focus pod. Hide for 10 seconds to get off the radar.</li><li>Visit Production for a timed incident. Diagnose before rolling back.</li><li>Watch your energy, stress, and bathroom urgency. Take breaks.</li><li>Clock out at the elevators to see your score and start another day.</li></ol>
    <div class="context-banner">${icon('save')} Progress saves locally every five seconds. Menus pause simulation timers. The office reopens at the lobby when you resume.</div>`);
}
$('#help-btn').addEventListener('click', openHelp);

function openMenu() {
  showModal(`${modalHeader('YOUR CALENDAR CAN WAIT', state ? 'Temporarily unavailable.' : 'Welcome to the office.', state ? 'Time is paused. This meeting has no action items.' : 'A playable first chapter of a much larger corporate adventure.')}
    <div class="menu-actions">${state ? `<button class="primary-button" data-close>Back to the floor ${icon('arrow')}</button><button class="secondary-button" data-menu="save">${icon('save')} Save progress</button><button class="secondary-button" data-menu="cast">${icon('people')} Characters & role</button><button class="secondary-button" data-menu="journal">${icon('briefcase')} Mission journal</button><button class="secondary-button" data-menu="end">${icon('clock')} End shift & see score</button>` : ''}<button class="secondary-button" data-menu="help">${icon('help')} How to play</button><button class="secondary-button" data-menu="about">${icon('chat')} About this prototype</button>${state ? '<button class="text-button new-game" data-menu="restart">Return to badge-in screen</button>' : ''}</div>`);
}
$('#menu-btn').addEventListener('click', openMenu);

function openAbout() {
  showModal(`${modalHeader('COG IN A CORP / VERTICAL SLICE 0.1', 'Small cog. Big ambitions.', 'An original, systems-driven satire about work, power, and the things a dashboard cannot measure.')}
    <div class="prose"><p>This browser prototype is a playable foundation for the larger 3D game. It includes an explorable office, office politics, patrol stealth, meetings, food alliances, career choices, a stock simulation, and timed incident response.</p><p>The watercooler posts and all companies and characters are fictional. Broad themes draw on public workplace conversations, including Blind discussions about performance reviews, work–life balance, and promotion incentives. Anonymous reports are anecdotes, not verified claims.</p><p>Character expressions and personalities are individual traits. Campus variants change setting details and perks. The music is an original procedural loop called <em>Harbour After Hours</em>.</p><p>See <code>docs/GAME_DESIGN.md</code> for the full feature roadmap, and <code>docs/RESEARCH.md</code> for source links.</p></div>`);
}

function openCast() {
  if (!state) return;
  showModal(`${modalHeader('THE ORG CHART IS YOURS', 'Every cog has a face.', 'Rename your cast, add local face portraits, or try a different level of corporate power.')}
    <form id="cast-form">
      <div class="cast-player"><div><label class="field-label" for="edit-name">Your name</label><input id="edit-name" name="name" maxlength="24" value="${escape(state.name)}" required /></div><div><label class="field-label" for="edit-role">Switch role</label><select id="edit-role" name="role">${Object.entries(ROLES).map(([key, role]) => `<option value="${key}" ${state!.role === key ? 'selected' : ''}>${role.name}</option>`).join('')}</select></div></div>
      <div class="appearance-row"><label>Shirt <input type="color" id="shirt-color" value="${escape(state.playerColor)}" /></label><label>Skin tone <input type="color" id="skin-color" value="${escape(state.playerSkin)}" /></label><label class="upload-button">Your face ${icon('people')}<input type="file" accept="image/*" data-face="player" /></label><button type="button" class="text-button" data-remove-face="player">RESET FACE</button></div>
      <div class="cast-list">${COLLEAGUES.map(c => `<div class="cast-row"><span class="cast-avatar" style="background:${c.color}">${icon(c.manager ? 'briefcase' : 'people')}</span><div><input aria-label="Name for ${c.name}" name="npc-${c.id}" value="${escape(state!.names[c.id] || c.name)}" maxlength="24"/><small>${c.role} · ${c.personality}</small></div><label class="upload-button" title="Choose a local face portrait">FACE +<input type="file" accept="image/*" data-face="${c.id}" /></label><button type="button" class="icon-button" data-remove-face="${c.id}" aria-label="Reset ${c.name}'s face">${icon('close')}</button></div>`).join('')}</div>
      <p class="subtle">Portraits are resized and saved only in this browser. Role changes update influence and available management decisions.</p>
      <button class="primary-button" type="submit">Update the org chart ${icon('check')}</button>
    </form>`, true);
}
$('#cast-btn').addEventListener('click', openCast);

function openScorecard() {
  if (!state) return;
  const evidence = [
    { id: 'alex', score: 5, text: 'Restored checkout, mentored two peers, and eliminated a recurring incident. Evidence supports 5/5.' },
    { id: 'sam', score: 4, text: 'Shipped the accessible redesign and resolved cross-team usability gaps. Evidence supports 4/5.' },
    { id: 'jules', score: 4, text: 'Reduced scope, clarified ownership, and delivered the launch on time. Evidence supports 4/5.' },
  ];
  showModal(`${modalHeader('PERFORMANCE CALIBRATION / YOUR DIRECT REPORTS', 'Put a number on it.', 'Rate demonstrated impact. Your team remembers whether the score matched the work.')}
    <form id="scorecard-form"><div class="scorecard-list">${evidence.filter(c => state!.reports[c.id] !== 'laid-off').map(c => `<div class="scorecard-row"><div><strong>${escape(state!.names[c.id] || COLLEAGUES.find(n => n.id === c.id)!.name)}</strong><p>${c.text}</p></div><label><span class="field-label">Impact score</span><select name="rating-${c.id}" aria-label="${c.id} performance score">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === c.score ? 'selected' : ''}>${n} / 5</option>`).join('')}</select></label></div>`).join('')}</div>
    <div class="context-banner">Evidence-aligned ratings earn trust. Arbitrary low scores and inflated ratings cost credibility. There is no required bottom bucket.</div><button class="primary-button" type="submit">Publish performance scores ${icon('check')}</button></form>`);
}

function endShift() {
  if (!state) return;
  const score = dailyScore(state), rating = score > 1200 ? 'Actually made an impact.' : score > 700 ? 'More than a status dot.' : 'You made it through.';
  const ranking = [
    { name: state.name, score, you: true }, { name: state.names.alex || 'Alex', score: 1120 },
    { name: state.names.sam || 'Sam', score: 930 }, { name: state.names.jules || 'Jules', score: 710 },
    { name: state.names.morgan || 'Morgan', score: 580 },
  ].sort((a, b) => b.score - a.score);
  showModal(`${modalHeader(`DAY ${String(state.day).padStart(2, '0')} / YOUR SHIFT IN REVIEW`, rating, 'Your value as a person remains impossible to express as a quarterly metric.')}
    <div class="review-score"><span>${score}<small>IMPACT POINTS</small></span><div>${state.completed.length}/6 <small>STORIES COMPLETED</small></div><div>${Math.floor(state.credits)} <small>CREDITS EARNED · TOTAL</small></div></div>
    <div class="review-highlights"><span>REPUTATION <b>${Math.round(state.reputation)}</b></span><span>STOCK <b>$${state.stock.toFixed(2)}</b></span><span>ALLIANCE <b>${state.clan || 'Independent'}</b></span></div>
    <h3>The deeply imperfect leaderboard</h3><div class="leaderboard">${ranking.map((r, i) => `<div class="${r.you ? 'is-you' : ''}"><span>0${i + 1}</span><strong>${escape(r.name)} ${r.you ? '<small>YOU</small>' : ''}</strong><b>${r.score}</b></div>`).join('')}</div>
    <p class="subtle">Rest resets your needs. Reputation, relationships, credits, and stock carry over. A new day resets the six sandbox stories.</p>
    <button class="primary-button" data-next-day>Clock in for day ${state.day + 1} ${icon('arrow')}</button><button class="text-button debrief-back" data-close>NOT DONE YET · RETURN TO THIS SHIFT</button>`, true);
}

document.addEventListener('click', e => {
  const button = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!button) return;
  if (button.hasAttribute('data-close')) closeModal();
  if (button.dataset.track) { trackedMission = button.dataset.track; updateHud(); }
  if (button.dataset.journalTrack) { trackedMission = button.dataset.journalTrack; closeModal(); updateHud(); }
  if (button.dataset.action && state && activeTarget) {
    const target = activeTarget, action = button.dataset.action;
    if (action === 'end-day') { endShift(); return; }
    if (action === 'review-team') { openScorecard(); return; }
    const completedBefore = state.completed.length;
    const outcome = applyAction(state, target, action);
    closeModal(); toast(outcome);
    if (action === 'jump') { world.resetPosition(); $('#campus-label').textContent = `${state.company.toUpperCase()} / ${CAMPUSES[state.campus].label.toUpperCase()}`; }
    if (state.completed.length > completedBefore) trackedMission = MISSIONS.find(m => !state!.completed.includes(m.id))?.id || trackedMission;
    updateHud(); save();
  }
  if (button.hasAttribute('data-next-day') && state) {
    nextDay(state); world.resetPosition(); trackedMission = 'ship'; closeModal(); updateHud(); save();
    toast({ text: 'A fresh day. Your calendar has already made other plans.', tone: 'info' });
  }
  if (button.dataset.removeFace && state) {
    delete state.faces[button.dataset.removeFace]; world.syncCharacter(state); save(); toast({ text: 'Default character face restored.', tone: 'info' });
  }
  switch (button.dataset.menu) {
    case 'save': save(true); break;
    case 'cast': openCast(); break;
    case 'journal': openJournal(); break;
    case 'help': openHelp(); break;
    case 'about': openAbout(); break;
    case 'end': endShift(); break;
    case 'restart': save(); saved = state; closeModal(); state = null; $('#intro').classList.remove('hidden'); $('#hud').classList.add('hidden'); document.body.classList.remove('playing');
      if (!document.querySelector('#return-resume')) {
        const resume = document.createElement('button'); resume.id = 'return-resume'; resume.className = 'resume-button'; resume.type = 'button'; resume.textContent = 'Continue your saved shift →'; resume.addEventListener('click', () => { if (saved) start(saved); }); $('#start-form').append(resume);
      }
      break;
  }
});

document.addEventListener('submit', e => {
  if ((e.target as HTMLElement).id === 'scorecard-form' && state) {
    e.preventDefault();
    const data = new FormData(e.target as HTMLFormElement);
    const ratings = Object.fromEntries(['alex', 'sam', 'jules'].map(id => [id, Number(data.get(`rating-${id}`))]));
    const outcome = applyAction(state, 'executive', 'review-team', ratings);
    closeModal(); toast(outcome); updateHud(); save(); return;
  }
  if ((e.target as HTMLElement).id !== 'cast-form' || !state) return;
  e.preventDefault();
  const data = new FormData(e.target as HTMLFormElement), role = data.get('role') as Role;
  state.name = String(data.get('name')).trim().slice(0, 24) || 'New hire';
  if (role !== state.role) {
    state.role = role; state.influence = ROLES[role].influence;
    state.completed = state.completed.filter(m => m !== 'review'); state.reports = {}; state.reviewScores = {};
  }
  state.playerColor = $<HTMLInputElement>('#shirt-color').value; state.playerSkin = $<HTMLInputElement>('#skin-color').value;
  COLLEAGUES.forEach(c => { state!.names[c.id] = String(data.get(`npc-${c.id}`)).trim().slice(0, 24) || c.name; });
  world.syncCharacter(state); closeModal(); updateHud(); save(); toast({ text: 'Org chart updated. Same office, a different perspective.', tone: 'good' });
});

document.addEventListener('change', async e => {
  const input = e.target as HTMLInputElement;
  if (!input.dataset.face || !input.files?.length || !state) return;
  const id = input.dataset.face, file = input.files[0];
  if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) { toast({ text: 'Choose an image smaller than 10 MB.', tone: 'info' }); return; }
  try {
    const image = await createImageBitmap(file);
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d')!, side = Math.min(image.width, image.height);
    ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128);
    if (state) { state.faces[id] = canvas.toDataURL('image/jpeg', 0.8); world.syncCharacter(state); save(); }
    image.close(); toast({ text: 'Portrait applied to the 3D character and saved locally.', tone: 'good' });
  } catch { toast({ text: 'That image could not be read. Try a JPEG or PNG.', tone: 'info' }); }
});

window.addEventListener('keydown', event => {
  if ((event.target as HTMLElement).matches('input, select, textarea')) return;
  if (event.code === 'Escape') {
    if (!modal.open) { event.preventDefault(); openMenu(); }
    return;
  }
  if (modal.open) return;
  if (!state) { if (event.code === 'KeyH') openHelp(); return; }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Space'].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  world.keys.add(event.code);
  if (event.code === 'KeyH') openHelp();
  if (event.code === 'KeyE') interact();
  if (event.code === 'KeyJ') openJournal();
  if (event.code === 'KeyM') openMap();
  if (event.code === 'Tab') openCast();
  if (event.code === 'KeyC') {
    const pod = STATIONS.find(s => s.id === 'pod')!;
    if (state.hidden || Math.hypot(world.position.x - pod.x, world.position.z - pod.z) < 3.5) {
      toast(applyAction(state, 'pod', 'hide')); updateHud();
    } else toast({ text: 'Find the mint focus-pod marker on the west side of the office to hide.', tone: 'info' });
  }
});
window.addEventListener('keyup', event => world.keys.delete(event.code));
window.addEventListener('blur', () => { world.keys.clear(); save(); });
document.addEventListener('visibilitychange', () => { world.keys.clear(); if (document.hidden) save(); });
window.addEventListener('pagehide', () => save());
document.querySelectorAll<HTMLElement>('[data-move]').forEach(button => {
  button.addEventListener('pointerdown', e => { e.preventDefault(); world.keys.add(button.dataset.move!); button.setPointerCapture(e.pointerId); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => world.keys.delete(button.dataset.move!));
});

let previous = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
  if (document.hidden) return;
  const active = !!state && !modal.open;
  const result = world.update(dt, state, active);
  wasWatched = result.watched;
  if (state && active) {
    const completedBefore = state.completed.length;
    tick(state, dt, result.moving, result.sprinting, result.watched).forEach(toast);
    if (state.completed.length > completedBefore) trackedMission = MISSIONS.find(m => !state!.completed.includes(m.id))?.id || trackedMission;
    const target = world.nearest();
    if (target !== nearest) {
      nearest = target; $('#interaction').classList.toggle('hidden', !nearest);
      if (nearest) { const info = targetInfo(nearest); $('#interaction-name').textContent = info.name; $('#interaction-subtitle').textContent = info.subtitle; }
    }
    if (now - lastHud > 200) { updateHud(); world.drawMap(nearest); lastHud = now; }
    if (now - lastSave > 5000) { save(); lastSave = now; }
  }
}
requestAnimationFrame(frame);

// Explicit development-only inspection API for level design and browser integration checks.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { __COG__: {
    snapshot: () => state ? structuredClone(state) : null,
    position: () => ({ x: world.position.x, z: world.position.z }),
    warp: (x: number, z: number) => { world.position.set(x, 0, z); world.keys.clear(); },
    colliders: () => structuredClone(world.colliders),
    renderStats: () => ({ calls: world.renderer.info.render.calls, triangles: world.renderer.info.render.triangles }),
  } });
}

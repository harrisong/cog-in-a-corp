import './style.css';
import './work-life.css';
import './agent.css';
import './office.css';
import type { CompanyWorld, Goal } from './company-world';
import { startCoffeeArcade } from './coffee-arcade';
import { AGENT_PROMPTS, advanceAgent, agentVerdict, isAgentReady, isAgentRunning, newAgentSession, reviewBranch, ticketOf, type AgentChoice } from './agent';
import { CAMPUSES, COLLEAGUES, FEED, MISSIONS, ROLES, missionsFor, stationsFor, type Campus, type Role } from './data';
import { activeEvent, resolveEvent, standupOpen, STANDUP_DEADLINE } from './office';
import { actionsFor, applyAction, clamp, connectStock, dailyScore, displayQuote, loadGame, newGame, nextDay, performanceLabel, SAVE_KEY, tick, type GameState, type Outcome } from './simulation';
import { CAREFUL_REVIEW_MINUTES, MOOD_LINES, PILOT_SYNC_DEADLINE, REVIEW_PROMISE_DEADLINE, applySocialAction, teammateActions, demoHandoff, moodOf, nameOf, openPrs, pilotCoverOwner, present, resolvePr, reviewerFor } from './teammates';
import { WORK_SCHEDULES, nextWorkplace, planWork, scheduledWorkplace, workdayForecast, workPattern, type WorkSchedule, type Workplace } from './work-life';
import { OfficeWorld } from './world';
import { reportingTree } from './org-tree';
import { OfficeAudio } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const icons: Record<string, string> = {
  cog: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8m0-12.8-2.8 2.8m-7.2 7.2-2.8 2.8"/><circle cx="12" cy="12" r="4"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  play: '<path d="m7 4 13 8-13 8Z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="1"/>',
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
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-14 4h2m4 0h2m-8 3h2"/>',
  home: '<path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  review: '<path d="M4 4h11l5 5v11H4z"/><path d="M15 4v5h5M8 13h8m-8 3h5"/>',
  bell: '<path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10.5 20a2 2 0 0 0 3 0"/>',
  memory: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2M3 12h2m14 0h2"/>',
};
const timeLabel = (minutes: number) => {
  const hour = Math.floor(minutes / 60), minute = Math.floor(minutes % 60);
  return `${String(hour > 12 ? hour - 12 : hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
};
const icon = (name: string, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.cog}</svg>`;
let saved: GameState | null = null;
try { saved = loadGame(localStorage.getItem(SAVE_KEY)); } catch { /* Private-mode storage can be unavailable. */ }
let state: GameState | null = null;
let network: CompanyWorld | undefined;
let personalSlot = SAVE_KEY;
let lastPresence = 0;
let openingWorld = false;
let nearest: string | null = null;
let activeTarget: string | null = null;
let trackedMission = 'ship';
let currentFeed = 0;
let lastHud = 0;
let lastSave = 0;
let wasWatched = false;
let saveWarningShown = false;
let returnFocus: HTMLElement | null = null;
let plannerReturnsToReview = false;
let agentConsoleOpen = false;
const audio = new OfficeAudio();

$('#app').innerHTML = `
  <div id="world"></div>
  <div class="vignette"></div>
  <header class="topbar">
    <a class="brand" href="#" aria-label="Cog in a Corp home">${icon('cog', 'brand-symbol')}<span>cog<span class="brand-light"> in a </span>corp<small>A WORKPLACE SURVIVAL SANDBOX</small></span></a>
    <div class="top-location"><span class="live-dot"></span><span id="campus-label">MONOLITH / RAINIER CAMPUS</span><span class="top-divider"></span><span class="build-label">0.3 / THE TEAMMATES UPDATE</span></div>
    <nav class="top-actions" aria-label="Game tools">
      <button class="icon-button attention hidden" id="event-btn" title="Something needs your attention (G)" aria-label="Something needs your attention">${icon('bell')}</button>
      <button class="icon-button hidden" id="review-btn" title="Code review queue (R)" aria-label="Code review queue"><span class="review-count" id="review-count">0</span>${icon('review')}</button>
      <button class="icon-button" id="autopilot-btn" title="Start autopilot (P)" aria-label="Autopilot" aria-pressed="false">${icon('play')}</button>
      <button class="icon-button" id="planner-btn" title="Work-life planner (B)" aria-label="Work-life planner" disabled>${icon('calendar')}</button>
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
        <label class="field-label" for="work-schedule">Where do you work?</label>
        <select id="work-schedule" name="work-schedule">${Object.entries(WORK_SCHEDULES).map(([id, schedule]) => `<option value="${id}">${schedule.name}</option>`).join('')}</select>
        <p class="role-flavor" id="schedule-flavor">${WORK_SCHEDULES.office.description}</p>
        <button class="primary-button start-button" type="button" data-world="auto"><span>Badge into the open world ${icon('arrow')}</span><span class="button-note">FIND AN OFFICE</span></button>
        <button class="resume-button" type="button" data-world="browse">Scan companies / return to my office</button>
        <button class="resume-button" type="submit">Play a solo shift offline</button>
        ${saved ? `<button class="resume-button" type="button" id="resume-btn">${icon('save')} Continue as ${escape(saved.name)} · Day ${saved.day} ${icon('arrow')}</button>` : ''}
      </form>
      <div class="intro-footer"><span>${icon('briefcase')} PEER-TO-PEER OFFICES</span><span>${icon('map')} FREE ROAM</span><span>${icon('coffee')} QUESTIONABLE PERKS</span></div>
    </div>
    <div class="world-caption"><span class="caption-line"></span><div><span class="eyebrow">MONOLITH TECHNOLOGIES</span><strong>Great place to work.<sup>™</sup></strong><small>*According to the slide deck.</small></div></div>
    <div class="intro-version"><span class="live-dot"></span> PLAYABLE 3D PROTOTYPE <span>01 / THE MONDAY BUILD</span></div>
  </section>

  <main id="hud" class="hidden" aria-label="Game heads-up display">
    <section class="day-panel">
      <div class="eyebrow"><span class="live-dot"></span><span id="day-label">MONDAY, AGAIN.</span></div>
      <h1 id="day-heading">Another day.<br><span>Another deliverable.</span></h1>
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
      <button id="map-btn" class="map-heading">${icon('map')} <span id="map-title">FLOOR 04 / THE ECOSYSTEM</span> <span>M ↗</span></button>
      <canvas id="minimap" width="260" height="188" aria-label="Office map. Mint triangle is you; orange dots are managers."></canvas>
      <div class="map-legend"><span><i class="legend-player"></i> YOU</span><span id="management-legend"><i class="legend-manager"></i> MANAGEMENT</span><span id="coords">F04</span></div>
    </section>
    <section class="feed-panel glass">
      <div class="panel-heading"><span>${icon('chat')} WATERCOOLER</span><span class="feed-live">ANONYMOUS · FICTIONAL</span></div>
      <div id="feed-content"></div>
      <button id="feed-next" class="feed-next">Another completely unverified take ${icon('arrow')}</button>
    </section>
    <section class="worklife-panel glass" aria-label="Work-life balance">
      <button id="worklife-btn"><span id="workplace-label">${icon('briefcase')} OFFICE DAY</span><span>PLAN YOUR WEEK ${icon('calendar')}</span></button>
      <div class="worklife-metrics"><span>PERSONAL TIME<b id="free-time-value">120m</b></span><span>HAPPINESS<b id="happiness-value">65</b></span><span>BURNOUT<b id="burnout-value">0</b></span><span>TEAM TRUST<b id="trust-value">65</b></span><span>TEAM SPIRIT<b id="spirit-value">70</b></span></div>
    </section>
    <div id="incident-banner" class="incident-banner hidden" role="status"></div>
    <div id="interaction" class="interaction hidden"><span class="keycap large">E</span><div><span class="eyebrow">YOU’RE IN RANGE</span><strong id="interaction-name"></strong><span id="interaction-subtitle"></span></div><button id="interact-btn" aria-label="Interact with nearby location">${icon('arrow')}</button></div>
    <div id="navigation" class="navigation"><span id="nav-icon">◇</span><span id="navigation-text">Your workstation</span><b id="navigation-distance">18m</b></div>
    <div class="controls-bar"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> MOVE</span><span><kbd>SHIFT</kbd> SPRINT</span><span><kbd>E</kbd> INTERACT</span><span><kbd>C</kbd> HIDE</span><span><kbd>R</kbd> REVIEWS</span><span><kbd>G</kbd> EVENT</span><span>RIGHT DRAG <b>ORBIT</b></span></div>
    <div class="touch-controls" aria-label="Touch movement"><button data-move="KeyW" aria-label="Move forward">↑</button><button data-move="KeyA" aria-label="Move left">←</button><button data-move="KeyS" aria-label="Move back">↓</button><button data-move="KeyD" aria-label="Move right">→</button></div>
  </main>
  <div id="toasts" aria-live="polite" aria-atomic="false"></div>
  <dialog id="modal"><div id="modal-body"></div></dialog>
  <div id="loading"><div class="loading-symbol">${icon('cog')}</div><span>Provisioning your workspace…</span><small>At least this onboarding is quick.</small></div>
`;

let world: OfficeWorld;
let roomMembers: import('./room-protocol').RoomMember[] = [];
let localOrgId = '@you';
let promotionStandings = 'Waiting for the next room update.';
let checkInNearby: (() => boolean) | undefined;
try {
  world = new OfficeWorld($('#world'));
  world.setMap($('#minimap'));
  const roomId = new URLSearchParams(location.search).get('room');
  if (roomId) void import('./online-office').then(({ joinOffice }) => { checkInNearby = joinOffice(world, roomId, history => {
    if (state) { state.stock = history[history.length - 1]; state.stockHistory = [...history]; }
  }, () => state?.workplace === 'office' ? state.name : '', text => {
    if (!state) return;
    state.teamTrust = Math.min(100, state.teamTrust + 1);
    toast({ text, tone: 'good' });
  }, openOnlineCoworker, (members, selfId) => { roomMembers = members; localOrgId = selfId; renderRoomChart(); }, {
    progress: () => state && ({ role: state.role, day: state.day, completed: state.completed }),
    promote: role => {
      if (!state) return;
      state.role = role; state.influence = Math.max(state.influence, ROLES[role].influence);
      save(); updateHud(); renderRoomChart(); toast({ text: `You earned a promotion to ${ROLES[role].name}.`, tone: 'good' });
    },
    standings: text => {
      promotionStandings = text;
      const panel = document.getElementById('promotion-standings');
      if (panel) panel.textContent = text;
    },
  }); });
  $('#loading').classList.add('loaded');
  setTimeout(() => $('#loading').remove(), 600);
} catch (error) {
  $('#loading').innerHTML = `<h2>Your office needs WebGL.</h2><p>Enable hardware acceleration in a current desktop browser, then reload.</p><button class="primary-button" onclick="location.reload()">Try again</button>`;
  throw error;
}

const modal = $<HTMLDialogElement>('#modal');
const playgroundUrl = 'https://harrisonng.dev/playground.html#snake';
function showModal(content: string, wide = false) {
  world.keys.clear();
  agentConsoleOpen = false;
  returnFocus = document.activeElement as HTMLElement;
  $('#modal-body').innerHTML = content;
  modal.classList.toggle('wide', wide);
  if (!modal.open) modal.showModal();
}
function closeModal() {
  modal.close(); activeTarget = null; agentConsoleOpen = false; world.keys.clear();
  returnFocus?.focus();
}
modal.addEventListener('close', () => {
  // Native close events are queued; a fast E press may already have reopened the dialog.
  if (modal.open) return;
  modal.querySelector('.playground-screen')?.remove();
  activeTarget = null; agentConsoleOpen = false; world.keys.clear(); world.setMap($('#minimap'));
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
    const resumePosition = { workplace: state.workplace, x: world.position.x, z: world.position.z };
    localStorage.setItem(personalSlot, JSON.stringify({ ...state, resumePosition }));
    if (notify) toast({ text: 'Progress saved on this browser. Your badge will still work tomorrow.', tone: 'good' });
  } catch {
    if (notify || !saveWarningShown) { toast({ text: 'Browser storage is unavailable. This shift is playable, but progress cannot be saved here.', tone: 'info' }); saveWarningShown = true; }
  }
}
function start(game: GameState, restorePosition = false) {
  state = game; world.syncCharacter(state); syncWorkplace();
  if (restorePosition) {
    try {
      const p = JSON.parse(localStorage.getItem(personalSlot) || 'null')?.resumePosition;
      if (p?.workplace === game.workplace && Number.isFinite(p.x) && Number.isFinite(p.z) && !world.blocked(p.x, p.z)) world.position.set(p.x, 0, p.z);
    } catch { /* A missing or stale position resumes at the entrance. */ }
  }
  (document.activeElement as HTMLElement)?.blur();
  $('#interaction').classList.add('hidden');
  $('#intro').classList.add('hidden'); $('#hud').classList.remove('hidden'); document.body.classList.add('playing');
  $<HTMLButtonElement>('#planner-btn').disabled = false;
  trackedMission = MISSIONS.find(m => !state!.completed.includes(m.id))?.id || 'ship';
  updateFeed(); updateHud(); save();
  toast({ text: `Welcome, ${state.name}. ${state.workplace === 'home' ? 'WFH today: no commute, +90 personal minutes. Find your home workstation.' : 'WASD to explore, E to interact. Find the mint workstation marker.'} B opens your work-life planner.`, tone: 'info' });
}
function syncWorkplace() {
  if (!state) return;
  world.setWorkplace(state.workplace); world.resetPosition(); nearest = null;
  $('#interaction').classList.add('hidden');
  document.body.classList.toggle('working-home', state.workplace === 'home');
  $('#campus-label').textContent = `${state.company.toUpperCase()} / ${state.workplace === 'home' ? 'HOME OFFICE · ' + CAMPUSES[state.campus].name.toUpperCase() : CAMPUSES[state.campus].label.toUpperCase()}`;
  $('#day-heading').innerHTML = state.workplace === 'home' ? 'Home office.<br><span>Same deliverables.</span>' : 'Another day.<br><span>Another deliverable.</span>';
  $('#map-title').textContent = state.workplace === 'home' ? 'HOME / YOUR OWN ECOSYSTEM' : 'FLOOR 04 / THE ECOSYSTEM';
  $('#management-legend').classList.toggle('hidden', state.workplace === 'home');
}
function badgeGame() {
  return newGame($<HTMLInputElement>('#player-name').value, $<HTMLSelectElement>('#role').value as Role, $<HTMLSelectElement>('#campus').value as Campus, $<HTMLSelectElement>('#work-schedule').value as WorkSchedule);
}

async function openDistrict(auto = false) {
  if (openingWorld) return;
  openingWorld = true;
  try {
    const { CompanyWorld, teamGoals, companyName, companySaveKey, lastCompany, savedCompanies } = await import('./company-world');
    const render = () => {
      const panel = document.querySelector('#world-directory');
      if (!network) return;
      const previous = lastCompany();
      const offices = network.offices();
      const offline = savedCompanies().filter(id => id !== previous && !offices.some(o => o.id === id));
      if (network.company) world.setOfficeDoors([...offices.map(o => o.id).filter(id => id !== network!.company), ...offline]);
      if (!panel || !modal.open) return;
      panel.innerHTML = `<p role="status">${escape(network.status)}</p>
        ${previous && previous !== network.company ? `<button class="primary-button" data-office="${previous}">Resume ${companyName(previous)}</button>` : ''}
        <h3>Online offices</h3><div class="action-list">${offices.map(o => `<button class="action-card" data-office="${o.id}" ${o.id === network!.company ? 'disabled' : ''}>${companyName(o.id)} · ${o.count} online ${o.id === network!.company ? '· YOU ARE HERE' : ''}</button>`).join('') || '<p>No offices visible yet. Badge in to find one or open the first office.</p>'}</div>
        ${offline.length ? `<h3>Your saved offices</h3><div class="action-list">${offline.map(id => `<button class="action-card" data-office="${id}">Reopen ${companyName(id)}</button>`).join('')}</div>` : ''}
        ${network.company ? `<h3>Team launch checklist</h3><div class="memory-list">${Object.entries(teamGoals).map(([id, label]) => `<p>${label}: ${escape(network!.board[id as Goal]?.name || 'Open')}</p>`).join('')}</div>
          <h3>Coworkers online</h3><p>${[state?.name || 'You', ...[...network.people.values()].map(p => `${p.name} (${p.office ? 'office' : 'WFH'})`)].map(escape).join(' · ')}</p>
          <button class="secondary-button" data-wave ${network.people.size ? '' : 'disabled'}>Wave to coworkers</button>` : `<button class="secondary-button" data-match>Find me an office</button>`}
        <button class="secondary-button" data-found>${network.founding ? 'Cancel founding request' : 'Found another office with a second player'}</button>`;
    };
    if (!network) {
      network = new CompanyWorld({
        quote: price => { if (state) { displayQuote(state, price); updateHud(); } },
        enter: id => {
          save(); if (state && personalSlot === SAVE_KEY) saved = state;
          personalSlot = companySaveKey(id);
          let resumed: GameState | null = null;
          try { resumed = loadGame(localStorage.getItem(personalSlot)); } catch { /* Session can still be played. */ }
          const game = resumed || (state ? newGame(state.name, state.role, state.campus, state.workSchedule) : badgeGame()); game.company = companyName(id);
          const companyWorld = network!;
          displayQuote(game, companyWorld.market.price);
          connectStock(game, delta => companyWorld.moveStock(delta));
          if (modal.open) closeModal(); start(game, !!resumed);
        }, changed: render, notice: text => toast({ text, tone: 'info' }),
        position: () => state ? { name: state.name, x: world.position.x, z: world.position.z, office: state.workplace === 'office' } : null,
        peer: (id, p) => world.setCoworker(id, p),
      });
      await network.ready();
    }
    showModal(`${modalHeader('OPEN WORLD / ELEVATOR DIRECTORY', 'Company district', 'Travel between offices here. Online players share the floor and team checklist; your shift saves separately in each company.')}<section id="world-directory"></section>`);
    render();
    if (auto) {
      const previous = lastCompany();
      if (previous) network.enter(previous); else network.autoJoin();
    }
  } catch {
    network?.stop(); network = undefined;
    showModal(`${modalHeader('OPEN WORLD', 'Could not connect', 'Peer-to-peer play needs WebRTC and a secure browser connection. Try again or play a solo shift.')}`);
  } finally { openingWorld = false; }
}

modal.addEventListener('close', () => { if (!modal.open && network && !network.company) { network.stop(); network = undefined; } });

$('#start-form').addEventListener('submit', e => {
  e.preventDefault(); start(badgeGame());
});
$('#work-schedule').addEventListener('change', () => { $('#schedule-flavor').textContent = WORK_SCHEDULES[$<HTMLSelectElement>('#work-schedule').value as WorkSchedule].description; });
$('#role').addEventListener('change', () => { $('#role-flavor').textContent = ROLES[$<HTMLSelectElement>('#role').value as Role].title; });
$('#campus').addEventListener('change', () => {
  const campus = CAMPUSES[$<HTMLSelectElement>('#campus').value as Campus];
  $('#campus-label').textContent = `MONOLITH / ${campus.label.toUpperCase()}`;
});
document.querySelector('#resume-btn')?.addEventListener('click', () => { if (saved) start(saved, true); });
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
  if (id.startsWith('office:')) return { name: `Office ${id.slice(7, 15).toUpperCase()}`, subtitle: 'Ride the lift to this company', color: '#8fe8ed', marker: 'LIFT' };
  const station = stationsFor(state?.workplace).find(s => s.id === id);
  if (station) return { name: station.name, subtitle: station.subtitle, color: station.color, marker: station.marker };
  const npc = COLLEAGUES.find(c => c.id === id)!;
  return { name: state?.names[id] || npc.name, subtitle: `${npc.role} · ${state?.workplace === 'home' ? 'Remote call' : npc.personality}`, color: npc.color, marker: 'PEER' };
}
/** What this person remembers about you, and what their day looks like. */
function teammatePanel(id: string) {
  if (!state) return '';
  const relationship = Math.round(state.relationships[id] ?? 50);
  const notes = state.memory[id] ?? [];
  const favor = state.favors[id] ?? 0;
  const gone = state.departed.includes(id);
  const laidOff = state.reports[id] === 'laid-off';
  const band = relationship >= 70 ? 'strong' : relationship >= 40 ? 'workable' : 'damaged';
  return `
    <div class="relationship"><span>RELATIONSHIP</span><div class="stat-track"><i style="width:${relationship}%"></i></div><b>${relationship} / 100</b></div>
    ${gone || laidOff ? `<div class="context-banner danger">${icon('people')} ${gone ? 'They resigned. Their tickets are on your plate and this conversation is no longer available.' : 'You cut this role. There is nobody at this desk.'}</div>` : `
      <div class="teammate-state">
        <span class="mood-chip ${band}">${escape(moodOf(state, id).toUpperCase())}</span>
        <span>${escape(MOOD_LINES[moodOf(state, id)])}</span>
        ${favor ? `<span class="favor-chip">${favor} FAVOUR${favor > 1 ? 'S' : ''} OWED TO YOU</span>` : ''}
      </div>
      ${notes.length ? `<div class="memory-list"><span class="eyebrow">${icon('memory')} WHAT THEY REMEMBER</span>${notes.map(note => `<p>${escape(note)}</p>`).join('')}</div>` : `<div class="memory-list empty"><span class="eyebrow">${icon('memory')} WHAT THEY REMEMBER</span><p>Nothing in particular yet. Everything you do from here is the first entry.</p></div>`}
    `}`;
}

function openOnlineCoworker(id: string, name: string, send: (action: string) => Promise<string>) {
  if (!state) return;
  const shift = state;
  shift.relationships[id] ??= 50;
  shift.names[id] = name;
  const actions = teammateActions(shift, id, true).filter(a => ['talk', 'pair', 'help', 'credit', 'apologize'].includes(a.id.split(':')[0]));
  showModal(`${modalHeader('A FELLOW COG · ONLINE', escape(name), 'Your shift is paused while you choose.')}${teammatePanel(id)}
    <div class="action-list">${actions.map((a, i) => `<button class="action-card" data-online-choice="${i}" ${a.disabled ? 'disabled' : ''}><span><strong>${escape(a.label)}</strong><small>${escape(a.description)}</small></span><span class="action-tag">${escape(a.tag ?? '')}</span></button>`).join('')}</div>
    <div class="modal-bottom"><button class="text-button" data-close>BACK TO WORK <kbd>ESC</kbd></button></div>`);
  for (const button of modal.querySelectorAll<HTMLButtonElement>('[data-online-choice]')) button.onclick = async () => {
    const type = actions[Number(button.dataset.onlineChoice)].id.split(':')[0];
    modal.querySelectorAll<HTMLButtonElement>('[data-online-choice]').forEach(b => b.disabled = true);
    try {
      if (!await send(type)) throw new Error('Unavailable');
      if (state !== shift) return;
      const outcome = applySocialAction(shift, type, id);
      if (outcome) toast(outcome);
      save();
    } catch { toast({ text: `${name} is unavailable. Try again shortly.`, tone: 'info' }); }
    if (button.isConnected && modal.open) closeModal();
  };
}

function interaction(target: string) {
  if (!state) return;
  if (target.startsWith('office:')) { network?.enter(target.slice(7)); return; }
  activeTarget = target;
  if (target === 'arcade' && state.workplace === 'office') {
    showModal(`${modalHeader('OFFICE ARCADE · SHIFT PAUSED', 'Harrison’s Playground', 'Pick a game from Explore below. Your shift will be here when you get back.')}
      <div class="playground-controls"><button class="secondary-button" data-close>Leave the cabinet</button><a href="${playgroundUrl}" target="_blank" rel="noopener noreferrer">Open Playground in a new tab ↗</a></div>
      <iframe class="playground-screen" title="Harrison’s Playground games" src="${playgroundUrl}" sandbox="allow-scripts allow-same-origin allow-downloads"></iframe>`, true);
    return;
  }
  const info = targetInfo(target), colleague = COLLEAGUES.find(c => c.id === target);
  const actions = actionsFor(state, target).filter(action => !network?.company || action.id !== 'jump');
  const demoReview = state.prs.find(pr => pr.demoOriginDay);
  showModal(`${modalHeader(`${colleague ? 'A FELLOW COG' : `${state.workplace === 'home' ? 'HOME' : 'FLOOR 04'} / ${info.marker}`} <span class="paused-label">TIME PAUSED</span>`, escape(info.name), escape(info.subtitle))}
    ${colleague ? teammatePanel(target) : ''}
    ${target === 'exit' ? '<button class="secondary-button" data-world="browse">Travel to another company</button>' : ''}
    ${colleague && demoReview?.author === target ? `<div class="context-banner">${icon('people')} ${escape(demoHandoff(state))}</div>` : ''}
    ${actions.some(a => a.id.startsWith('pilot-cover:')) ? `<div class="context-banner">${icon('chat')} “The pilot customer wants an update at 14:00, right when I need to prep the demo. Can you cover?”</div>` : ''}
    ${target === 'cafe' ? `<button class="action-card" data-coffee-arcade><span><strong>Break-room arcade: Brew Bisect</strong><small>Find the commit that broke the coffee machine before CI cuts you off.</small></span><span class="action-tag">PLAY ${icon('arrow')}</span></button>` : ''}
    ${target === 'cafe' && state.completed.includes('clan') ? `<div class="context-banner">${icon('coffee')} Today’s lunch table: ${escape(state.clan)}.</div>` : ''}
    ${target === 'standup' ? `<div class="context-banner ${state.standup === 'done' || standupOpen(state) ? '' : 'danger'}">${icon('people')} ${state.standup === 'done' ? escape(state.standupRecap || 'Today’s standup is done.') : standupOpen(state) ? `The huddle is live until 10:30. It is ${timeLabel(state.time)} — you have ${Math.max(0, Math.round((STANDUP_DEADLINE - state.time) / 0.8))} seconds of real time to get there.` : 'You missed the window. Standup happened; nobody is sure what you are working on.'}</div>` : ''}
    ${target === 'desk' && openPrs(state).length ? `<div class="context-banner">${icon('review')} ${openPrs(state).length} review${openPrs(state).length > 1 ? 's' : ''} waiting on you — ${openPrs(state).map(pr => escape(`${pr.key} (${nameOf(state!, pr.author)})`)).join(', ')}.</div>` : ''}
    ${target === 'server' && state.incident !== 'stable' ? `<div class="context-banner ${state.incident === 'resolved' ? '' : 'danger'}">${icon('bolt')} ${state.incident === 'resolved' ? 'Service restored. You saved the day.' : `SEV-1 · ${Math.ceil(state.incidentRemaining)}s remaining · ${state.incident === 'diagnosed' ? 'Root cause isolated. Roll back.' : 'Diagnosis required.'}`}</div>` : ''}
    ${target === 'desk' && state.pip ? `<div class="context-banner danger">PIP · ${Math.ceil(state.pip)}s remaining · ${state.pipWork}/3 deliverables</div>` : ''}
    ${target === 'desk' && state.agent && state.agent.status !== 'shipped' ? `<div class="context-banner ${state.agent.slop > 60 ? 'danger' : ''}">${icon('terminal')} ${ticketOf(state.agent).key} · turn ${state.agent.turn} · ${Math.round(state.agent.progress)}% done · ${Math.round(state.agent.slop)}% of the diff unreviewed${state.agent.pending ? ' · the agent is waiting on a decision' : ''}</div>` : ''}
    <div class="action-list">${actions.map(a => `<button class="action-card" data-action="${a.id}" ${a.disabled ? 'disabled' : ''}><span><strong>${escape(a.label)}</strong><small>${escape(a.description)}</small></span><span class="action-tag">${a.disabled ? ((state!.cooldowns[a.id] || 0) > state!.elapsed ? `WAIT ${Math.ceil(state!.cooldowns[a.id] - state!.elapsed)}s` : 'UNAVAILABLE') : a.tag || 'CHOOSE'} ${icon('arrow')}</span></button>`).join('')}</div>
    ${target === 'meeting' && state.workplace === 'home' ? `<div class="remote-contacts"><span class="eyebrow">CALL A TEAMMATE</span>${present(state).map(c => `<button class="secondary-button" data-contact="${c.id}">${icon('chat')} ${escape(nameOf(state!, c.id))}${c.id === demoReview?.author ? ` · Demo owner (${escape(demoReview.key)})` : ''}</button>`).join('')}</div>` : ''}
    <div class="modal-bottom"><span>${icon('eye')} Every choice has an org-chart-shaped consequence.</span><button class="text-button" data-close>BACK TO WORK <kbd>ESC</kbd></button></div>`);
}
function interact() { if (state && nearest && !modal.open) interaction(nearest); }
$('#interact-btn').addEventListener('click', interact);
$('#interaction').addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) interact(); });

function updateHud() {
  if (!state) return;
  $('#time-label').textContent = timeLabel(state.time);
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
  $('#workplace-label').innerHTML = `${icon(state.workplace === 'home' ? 'home' : 'briefcase')} ${state.workplace === 'home' ? `WFH · DAY ${state.wfhStreak + 1} IN A ROW` : 'OFFICE DAY'}`;
  $('#free-time-value').textContent = `${state.freeTime}m`;
  for (const [id, value, warning] of [['happiness', state.happiness, state.happiness < 35], ['burnout', state.burnout, state.burnout >= 60], ['trust', state.teamTrust, state.teamTrust < 40], ['spirit', state.teamSpirit, state.teamSpirit < 40]] as const) {
    $(`#${id}-value`).textContent = String(Math.round(value)); $(`#${id}-value`).classList.toggle('warning', warning);
  }
  $('#stock-symbol').textContent = `${state.company.toUpperCase()}: ${CAMPUSES[state.campus].stock}`;
  $('#stock-value').textContent = `$${state.stock.toFixed(2)}`;
  const delta = (state.stock - 138) / 138 * 100;
  $('#stock-change').textContent = `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}%`;
  $('#stock-change').classList.toggle('negative', delta < 0);
  const min = Math.min(...state.stockHistory) - 1, max = Math.max(...state.stockHistory) + 1;
  const points = state.stockHistory.map((n, i) => `${i / Math.max(1, state!.stockHistory.length - 1) * 180},${30 - (n - min) / (max - min) * 28}`).join(' ');
  $('#stock-line').setAttribute('points', points);
  $('#stock-fill').setAttribute('d', `M0 34 L${points.replaceAll(' ', ' L')} L180 34 Z`);
  $('#mission-count').textContent = `${state.completed.length} OF ${MISSIONS.length}`;
  $('#mission-progress-bar').style.width = `${state.completed.length / MISSIONS.length * 100}%`;
  $('#mission-list').innerHTML = missionsFor(state.workplace).map((m, i) => `<button class="mission-item ${state!.completed.includes(m.id) ? 'complete' : ''} ${trackedMission === m.id ? 'tracked' : ''}" data-track="${m.id}"><span class="mission-number">${state!.completed.includes(m.id) ? icon('check') : `0${i + 1}`}</span><span>${m.title}</span>${trackedMission === m.id ? '<i class="tracking-dot"></i>' : ''}</button>`).join('');
  const watchedLabel = state.hidden ? `${state.workplace === 'home' ? 'DO NOT DISTURB' : 'HIDDEN'} · ${Math.floor(state.hiddenTime)}s` : wasWatched ? 'MANAGEMENT HAS LINE OF SIGHT' : state.heat > 55 ? 'YOUR NAME IS IN A DOCUMENT' : state.workplace === 'home' ? 'NO COMMUTE. STILL CONNECTED.' : 'FLYING UNDER THE RADAR';
  $('#watch-status span').textContent = watchedLabel;
  $('#watch-status').classList.toggle('watched', wasWatched || state.heat > 55);
  const banners = [];
  if (pilotCoverOwner(state) && !state.flags.includes('pilot-kept')) banners.push(state.time <= PILOT_SYNC_DEADLINE ? `PILOT CALL BY 14:00 · ${state.workplace === 'home' ? 'VIDEO-CALL NOOK' : 'ALIGNMENT ROOM'}` : 'MISSED PILOT CALL · RENEWAL AT RISK');
  if (state.incident === 'active' || state.incident === 'diagnosed') {
    const nextStep = state.incident === 'diagnosed' ? 'ROLL BACK' : 'INSPECT METRICS';
    const consoleName = state.workplace === 'home' ? 'REMOTE INCIDENT CONSOLE' : 'PRODUCTION';
    banners.push(`SEV-1 · ${Math.ceil(state.incidentRemaining)}s · ${nextStep} AT ${consoleName}`);
  }
  if (state.pip) banners.push(`PIP · ${Math.ceil(state.pip)}s · ${state.pipWork}/3 DELIVERABLES`);
  if (state.agent?.pending) banners.push(`AGENT WAITING ON YOU · ${ticketOf(state.agent).key}`);
  else if (state.agent?.status === 'ready') banners.push(`AGENT BRANCH READY · ${agentVerdict(state.agent, state.teamTrust < 40).label}`);
  const waitingReviews = openPrs(state).length;
  $('#event-btn').classList.toggle('hidden', !state.event);
  $('#event-btn').setAttribute('title', state.event ? `${activeEvent(state)?.title} (G)` : 'Nothing needs your attention');
  $('#review-btn').classList.remove('hidden');
  const reviewLabel = waitingReviews ? 'Code review queue' : 'Today’s review notes';
  $('#review-btn').setAttribute('aria-label', reviewLabel);
  $('#review-btn').title = `${reviewLabel} (R)`;
  $('#review-count').classList.toggle('hidden', !waitingReviews);
  $('#review-count').textContent = String(waitingReviews);
  if (state.event) banners.push(`${activeEvent(state)?.title.toUpperCase()} · PRESS G`);
  if (standupOpen(state)) banners.push(`STANDUP OPEN UNTIL 10:30 · ${timeLabel(state.time)}`);
  if (state.pendingIncident > 0) banners.push(`${state.pendingIncidentPr || 'AN APPROVED PR'} IS DEGRADING · ${Math.ceil(state.pendingIncident)}s`);
  if (openPrs(state).length) banners.push(`${openPrs(state).length} REVIEW${openPrs(state).length > 1 ? 'S' : ''} BLOCKING SOMEBODY`);
  if (state.bladder > 85) banners.push('BIO BREAK REQUIRED · FIND THE BLUE MARKER');
  $('#incident-banner').classList.toggle('hidden', !banners.length);
  $('#incident-banner').textContent = banners.join(' / ');
  const total = MISSIONS.length, allDone = state.completed.length === total;
  const mission = MISSIONS.find(m => m.id === trackedMission)!;
  const station = stationsFor(state.workplace).find(s => s.id === (allDone ? 'exit' : mission.station))!;
  const distance = Math.hypot(world.position.x - station.x, world.position.z - station.z);
  $('#navigation-text').textContent = allDone ? `All done. ${state.workplace === 'home' ? 'Close the laptop.' : 'Clock out at the elevators.'}` : station.name;
  $('#navigation-distance').textContent = `${Math.round(distance)}m`;
  $('#coords').textContent = `${state.clan || 'UNAFFILIATED'}`.toUpperCase();
}

function openJournal() {
  if (!state) return;
  const recaps: Record<string, string> = {
    standup: state.standupRecap || 'Attended today’s standup.',
    hero: 'You isolated the bad deploy, rolled it back, and verified that checkout was healthy again.',
  };
  showModal(`${modalHeader('YOUR PERSONAL ROADMAP', 'The Monday agenda.', `${MISSIONS.length} ways to leave this place slightly better—or at least more interesting.`)}
    <div class="journal-grid">${missionsFor(state.workplace).map((m, i) => {
      const done = state!.completed.includes(m.id);
      return `<button class="journal-card ${done ? 'done' : ''}" data-journal-track="${m.id}"><span class="eyebrow">${done ? '✓ COMPLETE' : `SIDE QUEST 0${i + 1}`}</span><h3>${m.title}</h3><p>${escape(done ? recaps[m.id] ?? m.text : m.text)}</p><span class="reward">${m.reward} ${icon('arrow')}</span></button>`;
    }).join('')}</div>
    <div class="context-banner">Free roam is the point. Try different decisions, switch roles, or clock out whenever you want.</div>`, true);
}
$('#journal-btn').addEventListener('click', openJournal);

function openMap() {
  if (!state) return;
  showModal(`${modalHeader(state.workplace === 'home' ? 'HOME / NO BADGE REQUIRED' : 'FLOOR 04 / MONOLITH TECHNOLOGIES', state.workplace === 'home' ? 'Your own ecosystem.' : 'The corporate ecosystem.', state.workplace === 'home' ? 'Mint is you. Your teammates are a video call away.' : 'Mint is you. Orange is management. Most doors are metaphorical.')}
    <div class="map-layout"><canvas id="large-map" width="620" height="480" aria-label="Expanded workplace map"></canvas><div class="map-directory">${stationsFor(state.workplace).map(s => `<div><span style="color:${s.color}">${s.marker}</span><strong>${s.name}</strong></div>`).join('')}</div></div>
    <div class="modal-bottom">${icon('pin')} ${state.workplace === 'office' && new URLSearchParams(location.search).has('room') ? 'Blue dots are online coworkers. ' : ''}Use WASD to explore. Room markers match the map.</div>`, true);
  world.setMap($('#large-map')); world.drawMap(nearest, true);
}
$('#map-btn').addEventListener('click', openMap);

function openHelp() {
  showModal(`${modalHeader('EMPLOYEE ONBOARDING / THE USEFUL PART', 'A quick orientation.', 'Corporate survival is a contact sport. Start with the controls.')}
    <div class="help-grid"><div><kbd>W A S D</kbd><span>Move relative to the camera</span></div><div><kbd>SHIFT</kbd><span>Sprint (costs energy and attracts managers)</span></div><div><kbd>E</kbd><span>Interact near glowing room markers or colleagues</span></div><div><kbd>C</kbd><span>Hide near a focus pod; move to leave cover</span></div><div><kbd>G</kbd><span>Deal with whatever the office just threw at you</span></div><div><kbd>R</kbd><span>Open your code-review queue from anywhere</span></div><div><kbd>RIGHT DRAG</kbd><span>Orbit the camera · scroll to zoom</span></div><div><kbd>J / M / TAB</kbd><span>Mission journal / floor map / character editor</span></div><div><kbd>H / ESC</kbd><span>Help / pause menu</span></div></div>
    <h3>How to survive your first shift</h3><ol class="help-steps"><li>Get to the standup huddle (pink marker) before <strong>10:30</strong>. Naming a real blocker, or someone else’s, is worth more than “no blockers”.</li><li>Go to your workstation. Open the agent console and press <kbd>ENTER</kbd> until the ticket is done — or review the patch by hand and ship it yourself.</li><li>Clear your review queue with <kbd>R</kbd>. Reading a risky PR properly is the single highest-trust thing you can do all day.</li><li>Explore the café, meeting room, and executive office for side quests.</li><li>Find a focus pod. Hide for 10 seconds to get off the radar.</li><li>Visit Production for a timed incident. Diagnose before rolling back.</li><li>Watch your energy, stress, and bathroom urgency. Take breaks.</li><li>Clock out at the elevators to see your score and start another day.</li></ol>
    <div class="context-banner">${icon('review')} <strong>Reviews are a relationship, not a rota.</strong> Approving a risky PR without reading it pages you later the same shift. Blocking a clean one over naming costs a day of somebody’s life. Reviews you never open cost trust at clock-out — and somebody has to approve <em>your</em> branch, which only happens if you have earned it.</div>
    <div class="context-banner">${icon('people')} <strong>Teammates remember.</strong> Every colleague keeps a short list of what you did: pairing, credit, cover, apologies, smirks, blame, stolen work. Bad behaviour spreads to everyone else at reduced strength. Two consecutive shifts at rock-bottom trust and they resign — permanently — and their tickets become yours.</div>
    <div class="context-banner">${icon('bell')} <strong>The day interrupts you.</strong> Twice a shift something happens that is not on the roadmap: cake, a fire drill, a red build with your name on it, a critical CVE, a recruiter, a reorg rumour. Press <kbd>G</kbd> to deal with it. Ignoring it is also an answer.</div>
    <div class="context-banner">${icon('terminal')} At your workstation, the coding agent does the typing. <kbd>ENTER</kbd> runs one turn; each turn costs three minutes, some energy, and a little unreviewed code. Stopping to review, compacting the context, or writing a part yourself costs more and breaks less. Merge a branch under 30% unreviewed and it is genuinely yours; over 60% and production finds out for you.</div>
    <div class="context-banner">${icon('calendar')} B opens your work-life planner. Pick office, WFH, or a 3/2 hybrid week. Calendar changes apply to the next shift. WFH gives +90 personal minutes and +10 happiness; prolonged remote runs build burnout and erode team connection.</div>
    <div class="context-banner">${icon('save')} Progress saves locally every five seconds. Menus pause your shift clock. Resume returns to your saved location, or the entrance for an older save.</div>`);
}
$('#help-btn').addEventListener('click', openHelp);

function openMenu() {
  showModal(`${modalHeader('YOUR CALENDAR CAN WAIT', state ? 'Temporarily unavailable.' : 'Welcome to the office.', state ? 'Time is paused. This meeting has no action items.' : 'A playable first chapter of a much larger corporate adventure.')}
    <div class="menu-actions">${state ? `<button class="primary-button" data-close>Back to the floor ${icon('arrow')}</button><button class="secondary-button" data-menu="schedule">${icon('calendar')} Work-life planner · office / WFH / hybrid</button><button class="secondary-button" data-menu="save">${icon('save')} Save progress</button><button class="secondary-button" data-menu="cast">${icon('people')} Characters & role</button><button class="secondary-button" data-menu="journal">${icon('briefcase')} Mission journal</button><button class="secondary-button" data-menu="end">${icon('clock')} End shift & see score</button>` : ''}<button class="secondary-button" data-menu="help">${icon('help')} How to play</button><button class="secondary-button" data-menu="about">${icon('chat')} About this prototype</button>${state ? '<button class="text-button new-game" data-menu="restart">Return to badge-in screen</button>' : ''}</div>`);
  $('.menu-actions').insertAdjacentHTML('beforeend', '<button class="secondary-button" data-world="browse">Company district · travel and coworkers</button>');
}
$('#menu-btn').addEventListener('click', openMenu);

function openAbout() {
  showModal(`${modalHeader('COG IN A CORP / 0.3 · THE TEAMMATES UPDATE', 'Small cog. Big ambitions.', 'An original, systems-driven satire about work, power, and the things a dashboard cannot measure.')}
    <div class="prose"><p>This browser prototype is a playable foundation for the larger 3D game. It includes an explorable office, a daily standup, a code-review queue with real consequences, teammates who remember what you did, unscripted office events, patrol stealth, meetings, food alliances, career choices, a stock simulation, and timed incident response.</p><p>The watercooler posts and all companies and characters are fictional. Broad themes draw on public workplace conversations, including Blind discussions about performance reviews, work–life balance, and promotion incentives. Anonymous reports are anecdotes, not verified claims.</p><p>Character expressions and personalities are individual traits. Campus variants change setting details and perks. The music is an original procedural loop called <em>Harbour After Hours</em>.</p><p>See <code>docs/GAME_DESIGN.md</code> for the full feature roadmap, and <code>docs/RESEARCH.md</code> for source links.</p></div>`);
}

function renderRoomChart() {
  const chart = document.getElementById('room-org-chart');
  if (!chart || !state) return;
  const members: { id: string; name: string; label: string; role?: Role; color: string }[] = [
    { id: localOrgId, name: state.name, label: 'You', role: state.role, color: state.playerColor },
    ...present(state).map(c => ({ id: c.id, name: nameOf(state!, c.id), label: c.role, role: (c.id === 'devon' ? 'vp' : c.manager ? 'middle' : 'ic') as Role, color: c.color })),
    ...roomMembers.map(m => ({ ...m, label: m.human ? 'Player' : 'Autopilot bot', color: m.human ? '#b7f4d0' : '#a6b9eb' }))];
  const expanded = new Set(Array.from(chart.querySelectorAll<HTMLDetailsElement>('details[open]'), d => d.dataset.person));
  const { roots, reports, size } = reportingTree(members);
  const firstRender = !chart.firstElementChild;
  const firstKing = !chart.querySelector('[data-rank="ceo"]');
  function branch(person: typeof members[number], preview: boolean): string {
    const children = reports.get(person.id) ?? [];
    const badge = `<span class="cast-avatar" style="background:${escape(person.color)}">${person.role === 'ceo' ? '<span aria-hidden="true">♛</span>' : icon(children.length ? 'briefcase' : 'people')}</span>`;
    const title = `<span><strong>${escape(person.name)}</strong><small>${person.role ? ROLES[person.role].name : 'Role pending'} · ${escape(person.label)}</small></span>`;
    if (!children.length) return `<li class="cast-row org-person">${badge}${title}</li>`;
    const open = expanded.has(person.id) || (firstRender && preview) || (person.role === 'ceo' && firstKing);
    return `<li><details class="org-tier" data-rank="${person.role}" data-person="${escape(person.id)}" ${open ? 'open' : ''}><summary>${badge}${title}<em>${children.length} direct · ${size.get(person.id)! - 1} total</em></summary><ul class="org-branches">${children.map((child,i) => branch(child, preview && i === 0)).join('')}</ul></details></li>`;
  }
  chart.innerHTML = `<div class="org-root"><span class="eyebrow">COMPANY HIERARCHY</span><strong>${escape(state.company)}</strong><small>${members.length} people</small></div><ul class="org-branches">${roots.map((p,i) => branch(p, i === 0)).join('')}</ul>`;
}

function openCast() {
  if (!state) return;
  showModal(`${modalHeader('PEOPLE DIRECTORY', 'Organization chart', 'Expand a manager to see their direct reports. Promotions update the reporting tree live.')}
    ${new URLSearchParams(location.search).get('room') ? `<aside class="context-banner"><div><span class="eyebrow">PROMOTION RACE · EVERY MINUTE</span><span id="promotion-standings">${escape(promotionStandings)}</span></div></aside>` : ''}
    <section id="room-org-chart"></section><details class="org-editor"><summary>Edit your badge and local cast</summary>
    <form id="cast-form">
      <div class="cast-player"><div><label class="field-label" for="edit-name">Your name</label><input id="edit-name" name="name" maxlength="24" value="${escape(state.name)}" required /></div><div><label class="field-label" for="edit-role">Switch role</label><select id="edit-role" name="role">${Object.entries(ROLES).map(([key, role]) => `<option value="${key}" ${state!.role === key ? 'selected' : ''}>${role.name}</option>`).join('')}</select></div></div>
      <div class="appearance-row"><label>Shirt <input type="color" id="shirt-color" value="${escape(state.playerColor)}" /></label><label>Skin tone <input type="color" id="skin-color" value="${escape(state.playerSkin)}" /></label><label class="upload-button">Your face ${icon('people')}<input type="file" accept="image/*" data-face="player" /></label><button type="button" class="text-button" data-remove-face="player">RESET FACE</button></div>
      <div class="cast-list">${COLLEAGUES.map(c => `<div class="cast-row"><span class="cast-avatar" style="background:${c.color}">${icon(c.manager ? 'briefcase' : 'people')}</span><div><input aria-label="Name for ${c.name}" name="npc-${c.id}" value="${escape(state!.names[c.id] || c.name)}" maxlength="24"/><small>${c.role} · ${c.personality}</small></div><label class="upload-button" title="Choose a local face portrait">FACE +<input type="file" accept="image/*" data-face="${c.id}" /></label><button type="button" class="icon-button" data-remove-face="${c.id}" aria-label="Reset ${c.name}'s face">${icon('close')}</button></div>`).join('')}</div>
      <p class="subtle">Portraits are resized and saved only in this browser. Role changes update influence and available management decisions.</p>
      <button class="primary-button" type="submit">Update the org chart ${icon('check')}</button>
    </form></details>`, true);
  renderRoomChart();
}
$('#cast-btn').addEventListener('click', openCast);

function lifeSummary() {
  if (!state) return '';
  const forecast = workdayForecast(state);
  const metrics = [
    ['Happiness', state.happiness, forecast.happiness], ['Burnout', state.burnout, forecast.burnout],
    ['Team trust', state.teamTrust, forecast.trust], ['Team spirit', state.teamSpirit, forecast.spirit],
  ] as const;
  return `<div class="life-summary">${metrics.map(([name, value, delta]) => {
    const change = Math.round(clamp(value + delta) - value);
    return `<div><span>${name}</span><strong>${Math.round(value)}<small>${change > 0 ? '+' : ''}${change} at clock-out</small></strong></div>`;
  }).join('')}</div><p class="subtle life-summary-note">${state.freeTime} personal minutes left today · WFH streak: ${forecast.streak} · Recent shifts at home (including today): ${forecast.recentHome}/${Math.min(5, state.workHistory.length + 1)}.</p>`;
}

function schedulePreview(schedule: WorkSchedule, override: Workplace | null) {
  if (!state) return '';
  const history = [...state.workHistory, state.workplace];
  let streak = workdayForecast(state).streak;
  return Array.from({ length: 5 }, (_, i) => {
    const day = state!.day + i + 1, place = i === 0 && override ? override : scheduledWorkplace(schedule, day);
    const pattern = workPattern(place, streak, history);
    streak = pattern.streak;
    history.push(place);
    const warning = pattern.strain ? `<small class="schedule-strain">Strain: ${streak >= 3 ? `${streak} straight WFH` : `${pattern.recentHome} of 5 WFH`}</small>` : '';
    const exception = i === 0 && override ? '<small>One-day override</small>' : '';
    return `<div class="calendar-day ${place}"><span>${['MON', 'TUE', 'WED', 'THU', 'FRI'][(day - 1) % 5]} · ${day}</span>${icon(place === 'home' ? 'home' : 'briefcase')}<strong>${place === 'home' ? 'WFH' : 'OFFICE'}</strong>${exception}${warning}</div>`;
  }).join('');
}

function openPlanner(fromReview = false) {
  if (!state) return;
  plannerReturnsToReview = fromReview;
  showModal(`${modalHeader('WORK-LIFE PLANNER / THE HYBRID UPDATE', 'Where you work changes things.', `Today: ${state.workplace === 'home' ? 'working from home' : 'at the office'}. Plan your next shift; today’s location is already locked in.`)}
    ${lifeSummary()}
    <form id="schedule-form"><div class="schedule-fields"><div><label class="field-label" for="plan-schedule">Recurring work week</label><select id="plan-schedule" name="schedule">${Object.entries(WORK_SCHEDULES).map(([id, schedule]) => `<option value="${id}" ${state!.workSchedule === id ? 'selected' : ''}>${schedule.name}</option>`).join('')}</select></div><div><label class="field-label" for="plan-next">Next shift only · day ${state.day + 1}</label><select id="plan-next" name="next"><option value="auto" ${state.nextWorkplace === null ? 'selected' : ''}>Follow my schedule</option><option value="home" ${state.nextWorkplace === 'home' ? 'selected' : ''}>Take a WFH day</option><option value="office" ${state.nextWorkplace === 'office' ? 'selected' : ''}>Go to the office</option></select></div></div>
    <div id="schedule-preview" class="schedule-preview">${schedulePreview(state.workSchedule, state.nextWorkplace)}</div>
    <div class="worklife-rules"><div><h3>${icon('home')} The short-term win</h3><p>A home day gives +90 personal minutes, +10 happiness, and −8 stress. Explore your apartment, join video meetings, and respond to incidents remotely.</p></div><div><h3>${icon('people')} The long-term tradeoff</h3><p>From the third WFH day in a row, or four home days in five shifts, burnout rises and trust and team spirit fall. Office days rebuild connection and lower burnout.</p></div></div>
    <p class="subtle">High burnout reduces next-day energy and accelerates fatigue. Below 40 trust, shipped work earns less recognition; below 40 spirit, meetings are less effective and incidents lose 30 seconds. Spend personal time on a team check-in, a shutdown boundary, or a real break to help recover.</p>
    <button class="primary-button" type="submit">Save next-shift plan ${icon('check')}</button></form>
    ${state.workHistory.length ? `<div class="work-history"><span class="eyebrow">RECENT SHIFTS</span>${state.workHistory.map((place, i) => `<span class="${place}">D${state!.day - state!.workHistory.length + i} · ${place === 'home' ? 'WFH' : 'OFFICE'}</span>`).join('')}</div>` : ''}`, true);
}
$('#event-btn').addEventListener('click', () => openEvent());
$('#review-btn').addEventListener('click', () => openReviewQueue());
$('#planner-btn').addEventListener('click', () => openPlanner());
$('#worklife-btn').addEventListener('click', () => openPlanner());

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

/** The day interrupting you: cake, drills, broken coffee, a recruiter, a red build. */
function openEvent() {
  if (!state) return;
  const event = activeEvent(state);
  if (!event) { toast({ text: 'Nothing is currently demanding your attention. Enjoy it.', tone: 'info' }); return; }
  showModal(`${modalHeader(`${escape(event.tag)} / THE WORKING DAY <span class="paused-label">TIME PAUSED</span>`, escape(event.title), escape(event.text))}
    <div class="action-list">${event.options.map(option => `<button class="action-card" data-event-option="${option.id}"><span><strong>${escape(option.label)}</strong><small>${escape(option.note)}</small></span><span class="action-tag">${escape(option.tag || 'CHOOSE')} ${icon('arrow')}</span></button>`).join('')}</div>
    <div class="modal-bottom"><span>${icon('bell')} Nothing here is on the roadmap. All of it is the job.</span></div>`);
}

/** Other people's branches, and the four ways to handle a review request. */
function openReviewQueue() {
  if (!state) return;
  activeTarget = 'desk';
  const waiting = openPrs(state);
  const handled = state.prs.filter(pr => pr.status !== 'open');
  const reviewFinish = Math.min(23 * 60 + 59, state.time + CAREFUL_REVIEW_MINUTES);
  const demo = demoHandoff(state);
  showModal(`${modalHeader('CODE REVIEW / YOUR QUEUE <span class="paused-label">TIME PAUSED</span>', waiting.length ? 'Somebody is blocked on you.' : 'Your review queue is clear.', waiting.length ? 'Approving takes two minutes, reading takes eleven, and the difference can show up in production later this shift.' : 'Revisit today’s decisions and check how the team demo is going.')}
    ${waiting.map(pr => `<div class="pr-card ${pr.risk}">
      ${pr.demoOriginDay ? '<div class="eyebrow">BLOCKS TEAM DEMO</div>' : ''}
      ${pr.promised ? `<div class="eyebrow">DUE BY 12:00 · YOU PROMISED TO READ THIS ONE</div>` : ''}
      <div class="pr-head"><strong>${pr.key} · ${escape(pr.title)}</strong><span>${escape(nameOf(state!, pr.author))} · +${pr.lines} lines · ${moodOf(state!, pr.author) === 'blocked' ? 'BLOCKED AND WAITING' : 'OPEN'}</span></div>
      <div class="pr-actions">
        <button class="action-card" data-pr="${pr.id}" data-pr-choice="approve"><span><strong>LGTM 🚀</strong><small>Two minutes. They are unblocked. You have read the title.</small></span><span class="action-tag">FAST ${icon('arrow')}</span></button>
        <button class="action-card" data-pr="${pr.id}" data-pr-choice="review"><span><strong>Actually read it</strong><small>${CAREFUL_REVIEW_MINUTES} minutes and five energy. Finish by ${timeLabel(Math.ceil(reviewFinish))}.${pr.promised ? (reviewFinish <= REVIEW_PROMISE_DEADLINE ? ' In time for your lunch promise.' : ' Too late for your lunch promise.') : ''}</small></span><span class="action-tag">+TRUST ${icon('arrow')}</span></button>
        <button class="action-card" data-pr="${pr.id}" data-pr-choice="block"><span><strong>Request changes · naming, mostly</strong><small>Twenty-three comments about variable names. They lose a day.</small></span><span class="action-tag">−TRUST ${icon('arrow')}</span></button>
      </div>
    </div>`).join('')}
    ${handled.length ? `<div class="pr-history"><span class="eyebrow">${icon('check')} TODAY’S REVIEW NOTES</span>${handled.map(pr => `<details class="pr-note">
      <summary><span class="pr-chip ${pr.status}">${escape(pr.key)} · ${pr.status.toUpperCase()}</span> ${escape(nameOf(state!, pr.author))} · ${escape(pr.title)}</summary>
      <p>${pr.status === 'reviewed' ? escape(pr.detail) : pr.status === 'approved' ? 'Approved from the title. No diff notes recorded.' : 'Requested changes on naming. The author is waiting on another round.'}</p>
    </details>`).join('')}</div>` : ''}
    ${demo ? `<div class="context-banner" data-demo-handoff>${icon('people')} ${escape(demo)}</div>` : ''}
    ${!waiting.length ? `<div class="context-banner">${icon('check')} No open reviews left in your queue.</div>` : ''}
    <div class="context-banner">${icon('review')} A review you wave through does not stay waved through. Risky changes you approve without reading page you later the same shift — with your name in the approval log.</div>`, true);
}

function agentConsoleBody() {
  const session = state!.agent!, ticket = ticketOf(session);
  const verdict = agentVerdict(session, state!.teamTrust < 40);
  const approver = reviewerFor(state!);
  const prompt = session.pending ? AGENT_PROMPTS[session.pending] : null;
  const meter = (label: string, value: string, fill: number, cls = '') =>
    `<div class="${cls} ${fill > 60 ? 'high' : ''}"><span>${label}</span><b>${value}</b><div class="stat-track"><i style="width:${clamp(fill)}%"></i></div></div>`;
  const options = prompt
    ? prompt.options.map((option, i) => `<button class="action-card" data-agent-choice="${option.choice}"><span><strong>${escape(option.label)}</strong><small>${escape(option.note)}</small></span><span class="action-tag">${i === 0 ? '⏎ DEFAULT' : option.choice.toUpperCase()} ${icon('arrow')}</span></button>`).join('')
    : [
      { choice: 'review', label: 'Stop and read the diff yourself', note: 'Costs a turn and some energy. Removes unreviewed code.' },
      { choice: 'steer', label: 'Compact the context and re-prompt', note: 'Clears context rot before it starts inventing things.' },
      { choice: 'handoff', label: 'Take the keyboard and write it yourself', note: 'The slowest, most reliable button in the room.' },
    ].map(option => `<button class="action-card" data-agent-choice="${option.choice}"><span><strong>${option.label}</strong><small>${option.note}</small></span><span class="action-tag">${option.choice.toUpperCase()} ${icon('arrow')}</span></button>`).join('');

  return `${modalHeader(`AGENT CONSOLE / AUTO-ACCEPT ${session.pending ? 'PAUSED' : 'ON'} <span class="paused-label">TIME PAUSED</span>`, 'Supervising, allegedly.', 'You do not write the patch any more. You decide how much of it you are willing to read.')}
    <div class="agent-ticket"><div><strong>${ticket.key} · ${escape(ticket.title)}</strong><span>${escape(ticket.scope).toUpperCase()} · ${session.accepts} ACCEPTED · ${session.reviews} REVIEWED · ${session.handoffs} BY HAND</span></div><div class="agent-ticket-status"><span>TURN</span><strong>${session.turn}</strong></div></div>
    <div class="agent-meters">
      ${meter('TICKET PROGRESS', `${Math.round(session.progress)}%`, session.progress)}
      ${meter('CONTEXT USED', `${Math.round(session.context)}%`, session.context, 'rot')}
      ${meter('UNREVIEWED CODE', `${Math.round(session.slop)}%`, session.slop, 'slop')}
      ${meter('TOKENS', `${session.tokens}k`, Math.min(100, session.tokens / 6))}
    </div>
    <div class="agent-log" id="agent-log">${session.log.map(line => `<p class="${line.kind}">${escape(line.text)}</p>`).join('')}${session.status === 'running' && !session.pending ? '<p class="agent-cursor">waiting for your next keypress…</p>' : ''}</div>
    ${prompt ? `<p class="agent-question">${icon('bolt')} ${escape(prompt.question)}</p>` : ''}
    ${session.status === 'running'
      ? `<button class="agent-continue" data-agent-choice="continue"><span><strong>${prompt ? escape(prompt.options[0].label) : 'Keep going · accept the next turn'}</strong><small>${prompt ? 'Accepting is the default. It usually is.' : 'One keypress, one agent turn. It costs three minutes and a little of you.'}</small></span><kbd>ENTER ⏎</kbd></button>
         <div class="agent-choices">${options}</div>`
      : `<button class="agent-continue agent-done" data-agent-merge><span><strong>Merge ${ticket.key} · ${verdict.label}</strong><small>${escape(verdict.summary)} ${approver ? escape(`${nameOf(state!, approver)} is willing to approve it.`) : 'Nobody is willing to review it — this would be a self-approval: −6 reputation, +12 heat.'}</small></span><kbd>SHIP ↗</kbd></button>
         ${session.status === 'ready' && session.slop > 0 ? `<div class="agent-choices"><button class="action-card" data-agent-review><span><strong>Read the branch before you merge it</strong><small>Eight minutes and some energy for roughly 18% less unreviewed code. Repeatable while the clock lasts.</small></span><span class="action-tag">LAST EXIT ${icon('arrow')}</span></button></div>` : ''}`}
    <p class="agent-footnote">Unreviewed code is the bill, not the feature. Over 60% and the branch takes production with it; under 30% and the diff is still something you can defend in a review.</p>
    <div class="modal-bottom"><span>${icon('terminal')} ${session.tokens}k tokens · ${session.turn} turns · ${Math.round(state!.energy)} energy left</span><button class="text-button" data-close>LEAVE IT RUNNING <kbd>ESC</kbd></button></div>`;
}

function renderAgentConsole(firstOpen = false) {
  if (!state?.agent) return;
  if (firstOpen) showModal(agentConsoleBody(), true);
  else $('#modal-body').innerHTML = agentConsoleBody();
  agentConsoleOpen = true;
  const log = document.querySelector('#agent-log');
  if (log) log.scrollTop = log.scrollHeight;
}

function openAgentConsole() {
  if (!state) return;
  activeTarget = 'desk';
  if (!state.agent) {
    state.agent = newAgentSession(state.day);
    toast({ text: `Agent console open: ${ticketOf(state.agent).key}. Press Enter to run a turn. The quieter buttons cost more and break less.`, tone: 'info' });
  }
  renderAgentConsole(true);
  save();
}

function agentTurn(choice: AgentChoice) {
  if (!state || !agentConsoleOpen || !isAgentRunning(state)) return;
  const energyBefore = state.energy;
  advanceAgent(state, choice);
  renderAgentConsole();
  updateHud(); save();
  const session = state.agent;
  if (session && isAgentReady(state)) {
    const verdict = agentVerdict(session, state.teamTrust < 40);
    toast({ text: `${ticketOf(session).key} is pushed: ${verdict.label.toLowerCase()}. Merging it is a separate decision.`, tone: verdict.tier === 'broken' ? 'bad' : 'info' });
  }
  if (energyBefore >= 12 && state.energy < 12) toast({ text: 'You have supervised yourself into exhaustion. The agent is fine. You are not.', tone: 'info' });
}

/** What the people around you will carry into tomorrow, and what it will cost. */
function teamDebrief() {
  if (!state) return '';
  const reviewed = state.prs.filter(pr => pr.status === 'reviewed');
  const stamped = state.prs.filter(pr => pr.status === 'approved');
  const blocked = state.prs.filter(pr => pr.status === 'blocked');
  const ignored = openPrs(state);
  const atRisk = present(state).filter(c => !c.manager && (state!.relationships[c.id] ?? 50) <= 20);
  let standupSummary = 'missed — −4 team spirit, −2 team trust at clock-out.';
  if (state.standup === 'done') standupSummary = escape(state.standupRecap || 'Attended.');
  else if (standupOpen(state)) standupSummary = 'still open until 10:30. Return to this shift to attend; clocking out now costs 4 team spirit and 2 team trust.';
  const lines = [
    `${icon('review')} Reviews: ${reviewed.length} read properly, ${stamped.length} waved through, ${blocked.length} blocked. ${ignored.length ? `${ignored.length} still open. Return to this shift to review them before clock-out.` : 'Your queue is clear.'}`,
    `${icon('people')} Standup: ${standupSummary}`,
  ];
  const demo = demoHandoff(state);
  if (demo) lines.push(`${icon('people')} ${escape(demo)}`);
  const pilotOwner = pilotCoverOwner(state);
  if (pilotOwner) lines.push(`${icon('calendar')} ${escape(nameOf(state, pilotOwner))}’s pilot call: ${state.flags.includes('pilot-kept') ? 'covered; the customer renewed.' : 'uncovered. Clocking out now leaves the customer waiting and delays renewal.'}`);
  if (state.inheritedWork) lines.push(`${icon('bolt')} You are carrying the work of ${state.inheritedWork} ${state.inheritedWork > 1 ? 'people' : 'person'} who left. It costs energy every day and 15 personal minutes every morning.`);
  if (atRisk.length) lines.push(`${icon('heart')} ${atRisk.map(c => escape(nameOf(state!, c.id))).join(' and ')} ${atRisk.length > 1 ? 'are' : 'is'} one more bad shift from resigning.`);
  return `<div class="team-debrief ${ignored.length || state.standup !== 'done' || atRisk.length ? 'warn' : ''}">${lines.map(line => `<p>${line}</p>`).join('')}</div>`;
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
    <div class="review-score"><span>${score}<small>IMPACT POINTS</small></span><div>${state.completed.length}/${missionsFor(state.workplace).length} <small>STORIES COMPLETED</small></div><div>${Math.floor(state.credits)} <small>CREDITS EARNED · TOTAL</small></div></div>
    <div class="review-highlights"><span>REPUTATION <b>${Math.round(state.reputation)}</b></span><span>STOCK <b>$${state.stock.toFixed(2)}</b></span><span>ALLIANCE <b>${state.clan || 'Independent'}</b></span></div>
    ${state.agent ? `<div class="context-banner ${state.agent.status === 'shipped' && agentVerdict(state.agent).tier === 'broken' ? 'danger' : ''}">${icon('terminal')} ${ticketOf(state.agent).key} · ${state.agent.turn} agent turns · ${state.agent.tokens}k tokens · ${state.agent.accepts} accepted, ${state.agent.reviews} reviewed, ${state.agent.handoffs} written by hand · ${state.agent.status === 'shipped' ? `merged as ${agentVerdict(state.agent).label.toLowerCase()}` : state.agent.status === 'ready' ? 'left unmerged on a branch' : 'left mid-session'}</div>` : ''}
    ${teamDebrief()}
    ${lifeSummary()}
    <h3>The deeply imperfect leaderboard</h3><div class="leaderboard">${ranking.map((r, i) => `<div class="${r.you ? 'is-you' : ''}"><span>0${i + 1}</span><strong>${escape(r.name)} ${r.you ? '<small>YOU</small>' : ''}</strong><b>${r.score}</b></div>`).join('')}</div>
    <p class="subtle">Happiness, burnout, team connection, and your career carry over. The forecast above is applied once when you start the next shift. New-day energy depends on burnout.</p>
    <div class="next-shift-plan"><span>NEXT SHIFT <b>${nextWorkplace(state) === 'home' ? 'WORK FROM HOME' : 'OFFICE'}</b></span><button class="text-button" data-menu="schedule" data-return="review">CHANGE PLAN ${icon('calendar')}</button></div>
    <button class="primary-button" data-next-day>Start day ${state.day + 1} · ${nextWorkplace(state) === 'home' ? 'Home' : 'Office'} ${icon('arrow')}</button><button class="text-button debrief-back" data-close>NOT DONE YET · RETURN TO THIS SHIFT</button>`, true);
}

document.addEventListener('click', e => {
  const button = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!button) return;
  if (button.dataset.world) { void openDistrict(button.dataset.world === 'auto'); return; }
  if (button.dataset.office) { network?.enter(button.dataset.office); return; }
  if (button.hasAttribute('data-found')) { network?.toggleFounding(); return; }
  if (button.hasAttribute('data-match')) { network?.autoJoin(); return; }
  if (button.hasAttribute('data-wave')) { network?.wave(); toast({ text: 'You waved to the office.', tone: 'info' }); return; }
  if (button.hasAttribute('data-coffee-arcade')) {
    showModal(`${modalHeader('BREAK-ROOM ARCADE · TIME PAUSED', 'Brew Bisect', 'Sixteen commits. Four CI runs. One very long coffee queue.')}<section id="coffee-arcade"></section><button class="text-button" data-cafe>Back to the lunch menu</button>`);
    startCoffeeArcade($('#coffee-arcade')); return;
  }
  if (button.hasAttribute('data-cafe')) { interaction('cafe'); return; }
  if (button.hasAttribute('data-close')) closeModal();
  if (button.dataset.track) { trackedMission = button.dataset.track; updateHud(); }
  if (button.dataset.journalTrack) { trackedMission = button.dataset.journalTrack; closeModal(); updateHud(); }
  if (button.dataset.contact && state?.workplace === 'home') interaction(button.dataset.contact);
  if (button.dataset.agentChoice) { button.blur(); agentTurn(button.dataset.agentChoice as AgentChoice); return; }
  if (button.hasAttribute('data-agent-review') && state && isAgentReady(state)) {
    button.blur(); reviewBranch(state); renderAgentConsole(); updateHud(); save(); return;
  }
  if (button.hasAttribute('data-agent-merge') && state?.agent?.status === 'ready') {
    const outcome = applyAction(state, 'desk', 'agent-ship');
    if (state.completed.includes('ship')) network?.contribute('ship', state.name);
    closeModal(); toast(outcome); updateHud(); save(); return;
  }
  if (button.dataset.eventOption && state) {
    const outcome = resolveEvent(state, button.dataset.eventOption);
    closeModal(); toast(outcome); updateHud(); save(); return;
  }
  if (button.dataset.pr && button.dataset.prChoice && state) {
    const outcome = resolvePr(state, button.dataset.pr, button.dataset.prChoice as 'approve' | 'review' | 'block');
    if (button.dataset.prChoice === 'review') network?.contribute('review', state.name);
    toast(outcome); updateHud(); save();
    if (openPrs(state).length) openReviewQueue(); else closeModal();
    return;
  }
  if (button.dataset.action && state && activeTarget) {
    const target = activeTarget, action = button.dataset.action;
    if (action === 'end-day') { endShift(); return; }
    if (action === 'review-team') { openScorecard(); return; }
    if (action === 'agent-console') { openAgentConsole(); return; }
    if (action === 'pr-queue') { openReviewQueue(); return; }
    const completedBefore = state.completed.length;
    const outcome = applyAction(state, target, action);
    if (action === 'standup-blockers') network?.contribute('standup', state.name);
    if (action === 'recover') network?.contribute('hero', state.name);
    if (action === 'ship') network?.contribute('ship', state.name);
    closeModal(); toast(outcome);
    if (action === 'jump') syncWorkplace();
    if (state.completed.length > completedBefore) trackedMission = MISSIONS.find(m => !state!.completed.includes(m.id))?.id || trackedMission;
    updateHud(); save();
  }
  if (button.hasAttribute('data-next-day') && state) {
    const consequences = nextDay(state);
    syncWorkplace(); trackedMission = 'standup'; closeModal(); updateHud(); save();
    consequences.forEach(toast);
    toast({ text: `${state.lastWorkday} Today: ${state.workplace === 'home' ? 'home, with 90 extra personal minutes.' : 'back at the office.'} Standup is open until 10:30.`, tone: 'info' });
  }
  if (button.dataset.removeFace && state) {
    delete state.faces[button.dataset.removeFace]; world.syncCharacter(state); save(); toast({ text: 'Default character face restored.', tone: 'info' });
  }
  switch (button.dataset.menu) {
    case 'schedule': openPlanner(button.dataset.return === 'review'); break;
    case 'save': save(true); break;
    case 'cast': openCast(); break;
    case 'journal': openJournal(); break;
    case 'help': openHelp(); break;
    case 'about': openAbout(); break;
    case 'end': endShift(); break;
    case 'restart': save(); if (personalSlot === SAVE_KEY) saved = state; network?.stop(); network = undefined; world.setOfficeDoors([]); personalSlot = SAVE_KEY; closeModal(); state = null; world.setWorkplace('office'); $('#intro').classList.remove('hidden'); $('#hud').classList.add('hidden'); document.body.classList.remove('playing', 'working-home'); $<HTMLButtonElement>('#planner-btn').disabled = true;
      $('#event-btn').classList.add('hidden'); $('#review-btn').classList.add('hidden');
      if (saved && !document.querySelector('#return-resume')) {
        const resume = document.createElement('button'); resume.id = 'return-resume'; resume.className = 'resume-button'; resume.type = 'button'; resume.textContent = 'Continue your saved solo shift →'; resume.addEventListener('click', () => { if (saved) start(saved, true); }); $('#start-form').append(resume);
      }
      break;
  }
});

document.addEventListener('submit', e => {
  if ((e.target as HTMLElement).id === 'schedule-form' && state) {
    e.preventDefault();
    const data = new FormData(e.target as HTMLFormElement), next = data.get('next');
    if (!planWork(state, data.get('schedule') as WorkSchedule, next === 'auto' ? null : next as Workplace)) return;
    const fromReview = plannerReturnsToReview;
    closeModal(); updateHud(); save();
    if (fromReview) endShift();
    else toast({ text: `Schedule saved. Day ${state.day + 1}: ${nextWorkplace(state) === 'home' ? 'work from home' : 'office'}. Today’s benefits and history stay locked.`, tone: 'good' });
    return;
  }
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
  if (['plan-schedule', 'plan-next'].includes(input.id) && state) {
    const next = $<HTMLSelectElement>('#plan-next').value;
    $('#schedule-preview').innerHTML = schedulePreview($<HTMLSelectElement>('#plan-schedule').value as WorkSchedule, next === 'auto' ? null : next as Workplace);
  }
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

let autopilot = false;
let leg: ReturnType<typeof walkingLeg>;
let nextDecision = 0;
function toggleAutopilot() {
  autopilot = !autopilot;
  world.keys.clear(); leg = undefined;
  $('#autopilot-btn').setAttribute('aria-pressed', String(autopilot));
  $('#autopilot-btn').innerHTML = icon(autopilot ? 'stop' : 'play');
  $('#autopilot-btn').title = autopilot ? 'Stop autopilot (P)' : 'Start autopilot (P)';
  $('#autopilot-btn').classList.toggle('enabled', autopilot);
  if (autopilot && !state) {
    const resume = document.querySelector<HTMLButtonElement>('#return-resume, #resume-btn');
    if (resume) resume.click(); else $<HTMLFormElement>('#start-form').requestSubmit();
  }
}
$('#autopilot-btn').addEventListener('click', toggleAutopilot);

function drive(now: number) {
  if (!state || !autopilot) return;
  world.faceNorth();
  if (leg && !modal.open && nearest !== objective()?.id && leg.sign * (world.position[leg.axis] - leg.destination) < -0.12 && now < nextDecision) return;
  world.keys.clear();
  if (!leg && now < nextDecision) return;
  leg = undefined;
  nextDecision = now + 350;
  if (modal.open) {
    const action = modal.querySelector<HTMLButtonElement>(':is([data-next-day],[data-action=standup-blockers],[data-action=ship],[data-action=review-patch],[data-action=meeting-evidence],[data-action=clan-noodle],[data-action=hide],[data-action=incident-start],[data-action=diagnose],[data-action=recover],[data-action=review-self],[data-action=review-team],[data-action=end-day],button[type=submit]):not(:disabled)');
    if (action) action.click(); else closeModal();
    return;
  }
  const goal = objective();
  if (!goal || (goal.id === 'pod' && state.hidden)) return;
  if (nearest === goal.id) { interact(); return; }
  leg = route(goal);
  if (leg) { world.keys.add(`Key${leg.key.toUpperCase()}`); nextDecision = now + 5000; }
}

window.addEventListener('keydown', event => {
  if (event.code === 'KeyP' && !event.repeat && !(event.target as HTMLElement).matches('input, textarea, select')) { toggleAutopilot(); return; }
  if ((event.target as HTMLElement).matches('input, select, textarea')) return;
  if (event.code === 'Escape') {
    if (!modal.open) { event.preventDefault(); openMenu(); }
    return;
  }
  if (modal.open) {
    // The whole point of 2026: hold Enter, watch the agent work, decide what you accept.
    if (agentConsoleOpen && !event.repeat && (event.code === 'Enter' || event.code === 'NumpadEnter')) { event.preventDefault(); agentTurn('continue'); }
    return;
  }
  if (!state) { if (event.code === 'KeyH') openHelp(); return; }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Space'].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  world.keys.add(event.code);
  if (event.code === 'KeyH') openHelp();
  if (event.code === 'KeyE' && !checkInNearby?.()) interact();
  if (event.code === 'KeyG') openEvent();
  if (event.code === 'KeyR') openReviewQueue();
  if (event.code === 'KeyJ') openJournal();
  if (event.code === 'KeyM') openMap();
  if (event.code === 'KeyB') openPlanner();
  if (event.code === 'Tab') openCast();
  if (event.code === 'KeyC') {
    const pod = stationsFor(state.workplace).find(s => s.id === 'pod')!;
    if (state.hidden || Math.hypot(world.position.x - pod.x, world.position.z - pod.z) < 3.5) {
      toast(applyAction(state, 'pod', 'hide')); updateHud();
    } else toast({ text: state.workplace === 'home' ? 'Find the mint sofa marker to protect a focus block.' : 'Find the mint focus-pod marker on the west side of the office to hide.', tone: 'info' });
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
  drive(now);
  const active = !!state && !modal.open;
  const result = world.update(dt, state, active);
  wasWatched = result.watched;
  if (state && active) {
    if (network?.company && now - lastPresence > 250) { network.broadcastPosition(); lastPresence = now; }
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
  } else if (modal.open && now - lastHud > 200 && document.getElementById('large-map')) {
    world.drawMap(nearest, true); lastHud = now;
  }
}
requestAnimationFrame(frame);

function objective() {
  if (!state) return null;
  const mission = missionsFor(state.workplace).find(m => !state!.completed.includes(m.id) && (m.id !== 'standup' || standupOpen(state!)));
  return stationsFor(state.workplace).find(s => s.id === (mission?.station ?? 'exit'));
}
function route(goal: { x: number; z: number }) {
  return walkingLeg(world.position, goal, (x, z) => world.blocked(x, z));
}
if (new URLSearchParams(location.search).has('playbot')) {
  Object.assign(window, { playbotMap: {
    blocked: (x: number, z: number) => world.blocked(x, z),
    position: () => ({ x: world.position.x, z: world.position.z }),
    objective, route,
  } });
}
if (import.meta.env.DEV && new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { __COG__: {
    snapshot: () => state ? structuredClone(state) : null,
    // Advance idle simulation without making software WebGL render a minute of frames.
    idle: (seconds: number) => {
      if (!state || modal.open || document.hidden || !Number.isFinite(seconds)) return;
      for (let remaining = Math.min(seconds, 120); remaining > 0; remaining -= 0.25) {
        tick(state, Math.min(remaining, 0.25), false, false, wasWatched).forEach(toast);
      }
      updateHud();
    },
    position: () => ({ x: world.position.x, z: world.position.z }),
    warp: (x: number, z: number) => { world.position.set(x, 0, z); world.keys.clear(); },
    colliders: () => structuredClone(world.colliders),
    renderStats: () => ({ calls: world.renderer.info.render.calls, triangles: world.renderer.info.render.triangles }),
  } });
}
import { walkingLeg } from './autopilot';

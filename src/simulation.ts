import { agentVerdict, newAgentSession, ticketForDay, ticketOf, validAgentSave, type AgentSession } from './agent';
import { OPENING_STOCK } from './company-market';
import { CAMPUSES, COLLEAGUES, MISSIONS, ROLES, type Campus, type MissionId, type Role, type StationId } from './data';
import {
  eventById, newEventQueue, resolveDeskRitual, resolveStandup, standupActions,
  validOfficeSave, STANDUP_DEADLINE,
} from './office';
import {
  applySocialAction, isPresent, nameOf, newReviewQueue, openPrs, remember, settleDemo, settleTeammates,
  teammateActions, reviewerFor, validTeammateSave, pilotCoverOwner, PILOT_SYNC_DEADLINE, type PullRequest,
} from './teammates';
import { adjustTeam, beginWorkday, newWorkLife, nextWorkplace, settleWorkday, validWorkLifeSave, type WorkLifeState, type WorkSchedule } from './work-life';

export const SAVE_KEY = 'cog-in-a-corp-v1';
export interface GameState extends WorkLifeState {
  version: 1;
  name: string;
  role: Role;
  campus: Campus;
  day: number;
  time: number;
  energy: number;
  stress: number;
  bladder: number;
  heat: number;
  reputation: number;
  influence: number;
  stock: number;
  stockHistory: number[];
  credits: number;
  clan: string;
  completed: MissionId[];
  reviewed: boolean;
  incident: 'stable' | 'active' | 'diagnosed' | 'resolved';
  incidentRemaining: number;
  pip: number;
  pipWork: number;
  hidden: boolean;
  hiddenTime: number;
  idleTime: number;
  elapsed: number;
  relationships: Record<string, number>;
  names: Record<string, string>;
  faces: Record<string, string>;
  playerColor: string;
  playerSkin: string;
  cooldowns: Record<string, number>;
  lastResult: string;
  lastDayScore: number;
  company: string;
  mining: boolean;
  score: number;
  reports: Record<string, 'promoted' | 'laid-off' | 'coached' | 'reviewed'>;
  reviewScores: Record<string, number>;
  flags: string[];
  agent: AgentSession | null;
  agentShipped: number;
  agentTokens: number;
  /** Other people's code, waiting on you. */
  prs: PullRequest[];
  /** What each colleague remembers about you, most recent first. */
  memory: Record<string, string[]>;
  grievances: Record<string, string[]>;
  /** Help you have earned the right to ask for. */
  favors: Record<string, number>;
  /** Colleagues who resigned rather than keep working with you. */
  departed: string[];
  resignWatch: Record<string, number>;
  /** Work inherited from people who left. It never goes away. */
  inheritedWork: number;
  /** Who agreed to review your branch today. */
  approver: string;
  standup: 'pending' | 'done' | 'missed';
  standupRecap: string;
  event: string | null;
  eventQueue: string[];
  eventsSeen: string[];
  nextEventAt: number;
  /** A rubber-stamped risky PR, counting down to the page it will cause. */
  pendingIncident: number;
  pendingIncidentPr: string;
}
export interface Outcome { text: string; tone: 'good' | 'bad' | 'info'; }
export interface Action { id: string; label: string; description: string; disabled?: boolean; tag?: string; }
export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));

export function newGame(name: string, role: Role, campus: Campus, schedule: WorkSchedule = 'office'): GameState {
  const state: GameState = {
    ...newWorkLife(schedule),
    version: 1, name: name.trim().slice(0, 24) || 'New hire', role, campus,
    day: 1, time: 9 * 60, energy: 88, stress: 18, bladder: 12, heat: 0,
    reputation: 36, influence: ROLES[role].influence, stock: OPENING_STOCK,
    stockHistory: [138, 139.5, 138.8, 141, 140.5, 142.8], credits: 0,
    clan: '', completed: [], reviewed: false, incident: 'stable', incidentRemaining: 150,
    pip: 0, pipWork: 0, hidden: false, hiddenTime: 0, idleTime: 0, elapsed: 0,
    relationships: Object.fromEntries(COLLEAGUES.map(c => [c.id, 50])), names: {}, faces: {},
    playerColor: '#b7f4d0', playerSkin: '#c58f6b', cooldowns: {},
    lastResult: 'Your badge works. A promising start.', lastDayScore: 0,
    company: 'Monolith', mining: false, score: 0, reports: {}, reviewScores: {}, flags: [],
    agent: null, agentShipped: 0, agentTokens: 0,
    prs: [], memory: {}, grievances: {}, favors: {}, departed: [], resignWatch: {}, inheritedWork: 0,
    approver: '', standup: 'pending', standupRecap: '', event: null, eventQueue: [], eventsSeen: [], nextEventAt: 75,
    pendingIncident: 0, pendingIncidentPr: '',
  };
  state.prs = newReviewQueue(state);
  state.eventQueue = newEventQueue(state.day, state.workplace);
  beginWorkday(state);
  return state;
}

export function loadGame(raw: string | null): GameState | null {
  try {
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.version !== 1 || typeof s.name !== 'string' || !Object.hasOwn(ROLES, s.role) || !Object.hasOwn(CAMPUSES, s.campus)) return null;
    const base = newGame(s.name, s.role, s.campus);
    if (!validWorkLifeSave(s)) return null;
    for (const [key, value] of Object.entries(base)) {
      if (s[key] === undefined) continue;
      if (typeof value === 'number' && (typeof s[key] !== 'number' || !Number.isFinite(s[key]))) return null;
      if (typeof value === 'boolean' && typeof s[key] !== 'boolean') return null;
      if (typeof value === 'string' && typeof s[key] !== 'string') return null;
    }
    if (!Array.isArray(s.completed) || !s.completed.every((id: unknown) => MISSIONS.some(m => m.id === id))) return null;
    if (!Array.isArray(s.stockHistory) || !s.stockHistory.length || !s.stockHistory.every((n: unknown) => typeof n === 'number' && Number.isFinite(n))) return null;
    if (s.flags !== undefined && (!Array.isArray(s.flags) || s.flags.length > 64 || !s.flags.every((f: unknown) => typeof f === 'string' && f.length <= 60))) return null;
    if (!validTeammateSave(s) || !validOfficeSave(s)) return null;
    for (const key of ['relationships', 'names', 'faces', 'cooldowns', 'reports', 'reviewScores']) {
      if (s[key] === undefined) continue;
      if (!s[key] || typeof s[key] !== 'object' || Array.isArray(s[key])) return null;
      const numeric = ['relationships', 'cooldowns', 'reviewScores'].includes(key);
      if (!Object.values(s[key]).every(v => numeric ? typeof v === 'number' && Number.isFinite(v) : typeof v === 'string')) return null;
    }
    if (!['stable', 'active', 'diagnosed', 'resolved'].includes(s.incident)) return null;
    if (!validAgentSave(s.agent)) return null;
    for (const key of ['playerColor', 'playerSkin']) if (s[key] && !/^#[0-9a-f]{6}$/i.test(s[key])) return null;
    const restored = { ...base, ...s, relationships: { ...base.relationships, ...s.relationships }, hidden: false, hiddenTime: 0 };
    for (const key of ['energy', 'stress', 'bladder', 'heat', 'reputation', 'influence'] as const) restored[key] = clamp(restored[key]);
    for (const id of Object.keys(restored.relationships)) restored.relationships[id] = clamp(restored.relationships[id]);
    restored.completed = [...new Set(restored.completed)];
    restored.day = Math.max(1, Math.floor(restored.day));
    restored.departed = [...new Set(restored.departed)];
    restored.inheritedWork = Math.max(0, Math.min(COLLEAGUES.length, Math.floor(restored.inheritedWork)));
    if (restored.event && !eventById(restored.event)) restored.event = null;
    return restored;
  } catch { return null; }
}

function complete(s: GameState, mission: MissionId) {
  if (!s.completed.includes(mission)) { s.completed.push(mission); s.score += 150; }
}
const companyTickers = new WeakMap<GameState, (delta: number) => void>();
export function connectStock(s: GameState, move: (delta: number) => void) { companyTickers.set(s, move); }

export function displayQuote(s: GameState, price: number) {
  if (s.stock === price) return;
  s.stock = price;
  s.stockHistory.push(s.stock);
  s.stockHistory = s.stockHistory.slice(-24);
}

function market(s: GameState, change: number) {
  const price = Math.max(10, Math.round((s.stock + change) * 100) / 100);
  const ticker = companyTickers.get(s);
  if (ticker) ticker(price - s.stock);
  else displayQuote(s, price);
}
function effect(s: GameState, values: Partial<Pick<GameState, 'energy' | 'stress' | 'bladder' | 'heat' | 'reputation' | 'influence'>>) {
  for (const [key, value] of Object.entries(values)) {
    const k = key as keyof typeof values;
    s[k] = clamp(s[k] + value!);
  }
}
const act = (id: string, label: string, description: string, tag?: string, disabled = false): Action => ({ id, label, description, tag, disabled });
const incidentWindow = (s: GameState) => (s.teamSpirit < 40 ? 120 : 150) + (s.clan === 'Night owls' ? 30 : 0);

/** The day's agent ticket, described for whichever stage of supervision you are at. */
function agentConsoleAction(s: GameState): Action {
  const ticket = ticketForDay(s.day), session = s.agent;
  if (!session) return act('agent-console', 'Open the coding agent console', `Today’s ticket: ${ticket.key} · ${ticket.title}. Press Enter and supervise.`, 'AGENT');
  if (session.status === 'running') {
    const label = session.pending ? 'The agent is waiting on you' : `Resume the agent · turn ${session.turn}`;
    return act('agent-console', label, `${ticketOf(session).key} · ${Math.round(session.progress)}% done · ${Math.round(session.slop)}% unreviewed.`, session.pending ? 'DECISION' : 'IN PROGRESS');
  }
  if (session.status === 'ready') return act('agent-console', 'Reread the finished branch', `${ticketOf(session).key} is pushed and waiting for a human to take responsibility for it.`, 'READY');
  return act('agent-console', 'Today’s agent work is merged', `${ticketOf(session).key} shipped after ${session.turn} turns and ${session.tokens}k tokens.`, 'DONE', true);
}

/** Merging is its own decision: the reward is whatever share of the diff you can explain. */
function agentShipAction(s: GameState): Action {
  if (s.agent?.status !== 'ready') {
    return act('agent-ship', 'Merge the agent’s branch', 'Available once the agent has a branch you are willing to put your name on.', 'NEEDS A BRANCH', true);
  }
  const verdict = agentVerdict(s.agent, s.teamTrust < 40), reviewer = reviewerFor(s);
  const approval = reviewer ? `${nameOf(s, reviewer)} is willing to approve it.` : 'Nobody is willing to review it, so this would be a self-approval.';
  return act('agent-ship', reviewer ? 'Merge the agent’s branch' : 'Self-approve the agent’s branch', `${verdict.label} · ${verdict.summary} ${approval}`, reviewer ? verdict.label : 'SELF-APPROVED');
}

/** Other people's branches. Ignoring the queue is also a decision, with its own bill. */
function reviewQueueAction(s: GameState): Action {
  const waiting = openPrs(s);
  if (!waiting.length) {
    const handled = s.prs.filter(pr => pr.status !== 'open').length;
    return act('pr-queue', 'Your review queue is empty', handled ? `${handled} review${handled > 1 ? 's' : ''} handled today. Somebody is unblocked because of you.` : 'Nobody has asked you for a review today.', 'CLEAR', true);
  }
  const risky = waiting.some(pr => pr.risk === 'risky');
  return act('pr-queue', `Review the queue · ${waiting.length} waiting`, `${nameOf(s, waiting[0].author)} opened ${waiting[0].key} and is blocked on you.${risky ? ' One of these deserves a careful read.' : ''}`, `${waiting.length} OPEN`);
}

const shipLabel = (s: GameState) => {
  if (s.completed.includes('ship')) return 'Shipping objective complete this shift';
  if (!s.reviewed) return 'Ship a tested fix · review the AI-generated patch first';
  const reviewer = reviewerFor(s);
  return reviewer ? `Ship a tested fix · ${nameOf(s, reviewer)} approves it` : 'Self-approve and ship a tested fix';
};

export function actionsFor(s: GameState, target: StationId | string): Action[] {
  const done = (id: MissionId) => s.completed.includes(id);
  const cooling = (id: string) => (s.cooldowns[id] ?? 0) > s.elapsed;
  const home = s.workplace === 'home';
  switch (target) {
    case 'standup': return standupActions(s);
    case 'desk': return [
      agentConsoleAction(s),
      agentShipAction(s),
      reviewQueueAction(s),
      act('review-patch', 'Review the AI-generated patch', 'The cache key ignores the customer ID. What could go wrong?', s.reviewed ? 'REVIEWED' : 'CODE REVIEW', s.reviewed),
      act('ship', shipLabel(s), s.teamTrust < 40 ? 'Low team trust makes your impact harder to get recognized.' : 'Real work. Measurable impact. Suspiciously few slides.', reviewerFor(s) ? (s.teamTrust < 40 ? '+12 REP' : '+18 REP') : 'SELF-APPROVED', !s.reviewed || done('ship')),
      act('rubber-duck', 'Explain it out loud to the rubber duck', 'The duck has no opinions, no calendar, and a remarkable debugging record.', '−STRESS', cooling('rubber-duck')),
      act('write-runbook', 'Write the runbook nobody asked for', 'Symptoms, dashboards, the three commands, and the thing that looks broken but is fine.', '+TRUST', s.flags.includes('runbook')),
      act('slop', 'Approve all 800 generated lines', 'Fast delivery. Slow consequences. Skips the actual review.', '+HEAT', done('ship') || cooling('slop')),
      act('pip-work', 'Document your PIP deliverable', 'Write evidence, request feedback, and close a measurable task.', s.pip ? `${s.pipWork}/3 DONE` : 'PIP ONLY', !s.pip || cooling('pip-work')),
      act('idle', 'Set status to “deep work”', 'Take a breather. Managers may interpret the silence creatively.', '+ENERGY', cooling('idle')),
      act('work-boundary', 'Set a hard end-of-day boundary', 'Spend 30 personal minutes planning a shutdown ritual. −4 burnout at clock-out.', 'ONCE / DAY', s.freeTime < 30 || s.flags.includes('work-boundary')),
    ];
    case 'meeting': return [
      ...(pilotCoverOwner(s) && !s.flags.includes('pilot-kept') ? [act('pilot-call', 'Take the promised pilot call', 'Join by 14:00. Spend 20 minutes on an honest delivery plan and secure the pilot renewal.', 'CUSTOMER', s.time > PILOT_SYNC_DEADLINE)] : []),
      act('meeting-evidence', 'Bring evidence and a smaller scope', 'Weekly ops: propose a rollback, an owner, and a realistic deadline.', s.teamSpirit < 40 ? '+6 INFLUENCE' : '+12 INFLUENCE', done('meeting')),
      act('meeting-buzz', '“Let’s leverage an AI-first north star”', 'The VP nods. The engineer quietly opens another job board.', '+INFLUENCE', done('meeting')),
      act('meeting-blame', 'Make it someone else’s action item', 'You escape a task. Your teammates remember.', '+HEAT', done('meeting')),
      act('team-checkin', home ? 'Make time for a real team video call' : 'Reconnect with the team in person', 'Spend 30 personal minutes. +3 team trust, +4 team spirit. A little connection helps.', 'ONCE / DAY', s.freeTime < 30 || s.flags.includes('team-checkin')),
    ];
    case 'cafe': return [
      act('clan-noodle', `${home ? 'Virtual builders’ lunch' : 'Join the builders'} · ${CAMPUSES[s.campus].food}`, 'Engineers trading debugging stories. +energy, +peer trust.', 'BUILDERS', done('clan')),
      act('clan-salad', 'Join the networkers · salad bowls', 'Everyone knows someone on the promotion committee.', 'NETWORKERS', done('clan')),
      act('clan-coffee', 'Join the night owls · coffee & toast', 'Get 30 extra seconds to respond to an incident. Coffee has a bathroom cost.', 'NIGHT OWLS', done('clan')),
      act('coffee', 'One more coffee', 'Borrow some energy from your future self.', '+16 ENERGY', cooling('coffee')),
      act('overtime', 'Claim the free overtime dinner', home ? 'A campus-only perk. Your own kitchen does not submit expense reports.' : `Available after ${CAMPUSES[s.campus].mealHour}:00. Stay late, eat free, burn out a little.`, home ? 'OFFICE ONLY' : 'GOLDEN HANDCUFFS', home || s.time < CAMPUSES[s.campus].mealHour * 60 || cooling('overtime')),
    ];
    case 'pod': return [
      act('hide', s.hidden ? 'Leave your focus block' : home ? 'Set do-not-disturb and settle into the sofa' : 'Become temporarily unavailable', 'Stay here for 10 seconds. Walking ends your focus block.', home ? 'DO NOT DISTURB' : 'STEALTH'),
      act('rest', 'Take a real, unproductive break', 'An audacious investment in being a person.', '+24 ENERGY', cooling('rest')),
      act('personal-time', 'Spend an hour on your own life', 'Use 60 personal minutes. +8 happiness, −3 burnout, −8 stress.', 'ONCE / DAY', s.freeTime < 60 || s.flags.includes('personal-time')),
    ];
    case 'server': return [
      act('incident-start', 'Start the hero-mode incident drill', `A bad deploy is taking checkout down. You have ${incidentWindow(s)} seconds.`, 'SEV-1', s.incident !== 'stable'),
      act('diagnose', 'Inspect metrics and isolate the bad deploy', 'The error rate jumped at release 4.2. Establish the cause first.', 'STEP 01', s.incident !== 'active'),
      act('recover', 'Roll back, verify, and credit the team', 'Restore service. Put the fix in a blameless postmortem.', '+25 REP', s.incident !== 'diagnosed'),
      act('reboot', 'Restart everything and hope', 'A dramatic gesture is not a recovery plan.', 'RISKY', !['active', 'diagnosed'].includes(s.incident)),
      act('mine', s.mining ? 'Stop the unauthorized crypto job' : 'Run an unauthorized crypto job', 'A fictional side hustle: credits accumulate, as do audit flags.', s.mining ? 'STOP JOB' : '+CREDITS'),
    ];
    case 'hr': return [
      act('hr-report', 'Report micromanagement with evidence', 'Specific dates and documented patterns beat office rumors.', '−HEAT', cooling('hr-report')),
      act('hr-support', 'Request a sustainable workload', 'Set a boundary. No leadership principle replaces sleep.', '−18 STRESS', cooling('hr-support')),
      act('pip-start', 'Try the PIP survival challenge', 'Complete three documented deliverables before 180 seconds expire.', 'CHALLENGE', !!s.pip || s.flags.includes('pip-complete')),
    ];
    case 'executive': return s.role === 'ic' ? [
      act('review-self', 'Present your impact, not your hours', 'A review packet with shipped work and peer feedback.', '+12 REP', done('review') || !done('ship')),
      act('review-flatter', 'Recite the leadership principles', '“Be frugal. Think enormous. Disagree, then calendar.”', '+INFLUENCE', done('review')),
    ] : [
      act('review-team', 'Calibrate your reports with evidence', 'Rate impact, collaboration, and delivery. No forced bottom bucket.', '+TRUST', done('review')),
      act('promote', 'Promote Alex for demonstrated impact', 'Spend 15 influence to reward the teammate doing the work.', '+TEAM TRUST', s.influence < 15 || ['promoted', 'laid-off'].includes(s.reports.alex)),
      act('layoff', 'Cut headcount to hit the margin target', 'Short-term stock gain. Reputation, capacity, and trust take a hit.', '+STOCK / −TRUST', ['promoted', 'laid-off'].includes(s.reports.alex)),
      act('raise', 'Fund a team pay increase', 'A little less margin. A lot less attrition.', 'VP / CEO', !['ceo', 'vp'].includes(s.role) || cooling('raise')),
    ];
    case 'bathroom': return [act('bathroom', 'Take care of actual business', 'An essential dependency. Finally, a private meeting.', 'RESET URGENCY', cooling('bathroom'))];
    case 'rooftop': return [
      act('network', 'Have an off-the-record conversation', 'A warm connection outside the org chart. Keep it mutual.', '+TRUST', cooling('network')),
      act('jump', '跳槽 · Take a competitor’s offer', s.flags.includes('warm-offer') ? 'A recruiter already named a band today, so 50 reputation is enough. New company, fresh day, +200 credits.' : 'Requires 65 reputation, or a warm introduction. New company, fresh day, +200 credits.', s.flags.includes('warm-offer') ? 'WARM OFFER' : 'CAREER MOVE', s.reputation < (s.flags.includes('warm-offer') ? 50 : 65)),
      act('leak', 'Sell a fictional corporate secret', 'A story-only choice: immediate money, audit heat, lost trust.', '+120 CREDITS', cooling('leak')),
    ];
    case 'exit': return [act('end-day', 'Clock out & see your day in review', 'Bank your progress. The office will survive without you.', 'END SHIFT')];
    default:
      return COLLEAGUES.some(c => c.id === target) ? teammateActions(s, target) : [];
  }
}

/**
 * Somebody has to put their name next to yours. Who is willing depends entirely on
 * how you have treated them — including whether you read their code this morning.
 */
function approveMerge(s: GameState): { reviewer: string | null; note: string } {
  const reviewer = reviewerFor(s);
  if (reviewer) {
    s.relationships[reviewer] = clamp(s.relationships[reviewer] + 2);
    return { reviewer, note: `${nameOf(s, reviewer)} read it and approved it.` };
  }
  effect(s, { reputation: -6, heat: 12 });
  adjustTeam(s, -3, -2);
  if (isPresent(s, 'morgan')) remember(s, 'morgan', 'You self-approved a production merge because nobody would review it.', -4);
  return { reviewer: null, note: 'Nobody on the team was willing to review it, so you approved your own merge. −6 reputation, +12 heat.' };
}

export function applyAction(s: GameState, target: string, action: string, ratings?: Record<string, number>): Outcome {
  const available = actionsFor(s, target).find(a => a.id === action);
  if (!available || available.disabled) return { text: 'That action is not available yet.', tone: 'info' };
  const standup = resolveStandup(s, action);
  if (standup) {
    if (s.standup === 'done') {
      complete(s, 'standup');
      s.standupRecap = standup.text;
    }
    s.lastResult = standup.text;
    return standup;
  }
  const ritual = resolveDeskRitual(s, action);
  if (ritual) { s.lastResult = ritual.text; return ritual; }
  let text = '', tone: Outcome['tone'] = 'good';
  const cooldown = (seconds = 40) => { s.cooldowns[action] = s.elapsed + seconds; };
  switch (action) {
    case 'pilot-call': {
      const owner = pilotCoverOwner(s)!;
      s.flags.push('pilot-kept');
      s.time = Math.min(1439, s.time + 20); effect(s, { energy: -4, influence: 3 });
      remember(s, owner, 'You showed up for the customer call you promised to cover.', 10, 3);
      market(s, 1.2);
      text = `The pilot renews. ${nameOf(s, owner)} got uninterrupted demo prep, and the team heard you kept your word. Company stock +$1.20.`;
      break;
    }
    case 'agent-console': s.agent ??= newAgentSession(s.day); text = `Agent console open: ${ticketOf(s.agent).key}. Enter runs the next turn.`; tone = 'info'; break;
    case 'agent-ship': {
      const session = s.agent!, verdict = agentVerdict(session, s.teamTrust < 40);
      const approval = approveMerge(s);
      session.status = 'shipped'; s.agentShipped++; s.agentTokens += session.tokens;
      effect(s, { reputation: verdict.reputation, heat: verdict.heat, energy: -5, stress: verdict.tier === 'broken' ? 12 : -4 });
      market(s, verdict.market); s.credits += verdict.credits;
      if (verdict.tier === 'broken') {
        s.incident = 'active'; s.incidentRemaining = incidentWindow(s); tone = 'bad';
        text = `${verdict.summary} ${s.workplace === 'home' ? 'Open the remote incident console.' : 'Head to the server room.'} You accepted ${session.accepts} agent turns and reviewed ${session.reviews}. ${approval.note}`;
      } else {
        complete(s, 'ship'); s.score += 60;
        text = `${ticketOf(session).key} merged. ${approval.note} ${verdict.summary} ${verdict.reputation > 0 ? `+${verdict.reputation} reputation, ` : ''}+${verdict.credits} credits after ${session.turn} turns and ${session.tokens}k tokens.`;
        if (verdict.tier === 'passable' || !approval.reviewer) tone = 'info';
      }
      break;
    }
    case 'pr-queue': text = 'Opening the review queue.'; tone = 'info'; break;
    case 'review-patch': s.reviewed = true; effect(s, { energy: -5, stress: 3 }); text = 'Caught it: the cache leaked results across accounts. You added a tenant-scoped key and a regression check.'; break;
    case 'ship': {
      const reward = s.teamTrust < 40 ? 12 : 18, approval = approveMerge(s);
      complete(s, 'ship'); effect(s, { reputation: reward, energy: -8, heat: -8 }); market(s, 3.7); s.credits += 40;
      text = `A tested patch is live. ${approval.note} Customers notice nothing. That is the achievement. +${reward} reputation, +40 credits.`;
      if (!approval.reviewer) tone = 'info';
      break;
    }
    case 'slop': effect(s, { heat: 22, reputation: -8, stress: 12 }); s.incident = 'active'; s.incidentRemaining = incidentWindow(s); market(s, -6); cooldown(); tone = 'bad'; text = `The AI patch broke checkout. Production is paging. You can still fix this—${s.workplace === 'home' ? 'open the remote incident console.' : 'head to the server room.'}`; break;
    case 'pip-work': s.pipWork++; effect(s, { energy: -7, reputation: 4 }); cooldown(20); text = `PIP evidence ${s.pipWork}/3 documented. Clear scope, real result, written feedback.`; if (s.pipWork >= 3) { s.pip = 0; s.flags.push('pip-complete'); effect(s, { reputation: 12, heat: -25 }); s.score += 200; text = 'PIP completed. Three documented outcomes beat a vague narrative. +12 reputation. You get to write the next chapter.'; } break;
    case 'idle': effect(s, { energy: 10, heat: 7, stress: -6 }); cooldown(); text = 'Your status is deep work. Your actual work is looking out the window. Energy restored; optics slightly worse.'; break;
    case 'meeting-evidence': complete(s, 'meeting'); effect(s, { influence: s.teamSpirit < 40 ? 6 : 12, stress: -6, energy: -6 }); text = s.teamSpirit < 40 ? 'A useful proposal, but a disconnected team struggles to rally. +6 influence. Rebuild team spirit.' : 'You brought a decision instead of another meeting. Scope reduced. Owner assigned. Twelve people get an hour back.'; break;
    case 'work-boundary': s.freeTime -= 30; s.flags.push(action); text = 'Shutdown ritual agreed: close the laptop, mute work, and leave a handoff. −4 burnout when this shift closes.'; break;
    case 'team-checkin': s.freeTime -= 30; s.flags.push(action); adjustTeam(s, 3, 4); text = 'You asked what people need, not whether their status dot is green. +3 team trust, +4 team spirit. −30 personal minutes.'; break;
    case 'personal-time': s.freeTime -= 60; s.flags.push(action); s.happiness = clamp(s.happiness + 8); s.burnout = clamp(s.burnout - 3); effect(s, { stress: -8 }); text = 'An hour for a hobby, a walk, or someone you care about. +8 happiness, −3 burnout. Time well spent.'; break;
    case 'meeting-buzz': complete(s, 'meeting'); effect(s, { influence: 8, reputation: -4, stress: 8 }); text = 'Leadership loved the north star. Nobody can find it on the roadmap. +8 influence, −4 reputation.'; tone = 'info'; break;
    case 'meeting-blame':
      complete(s, 'meeting'); effect(s, { heat: 10, reputation: -8, stress: -3 }); adjustTeam(s, -3, -4);
      remember(s, 'alex', 'You made your problem their action item, in front of the whole room.', -20, -6);
      text = `The action item belongs to ${nameOf(s, 'alex')} now. So does a very clear memory of this meeting, and so does everyone who watched it happen.`; tone = 'bad'; break;
    case 'clan-noodle': case 'clan-salad': case 'clan-coffee': {
      s.clan = action === 'clan-noodle' ? 'Builders' : action === 'clan-salad' ? 'Networkers' : 'Night owls';
      complete(s, 'clan'); effect(s, { energy: 25, stress: -10, influence: s.clan === 'Networkers' ? 10 : 3, bladder: s.clan === 'Night owls' ? 22 : 10 });
      const peer = s.clan === 'Builders' ? 'alex' : s.clan === 'Networkers' ? 'jules' : 'sam';
      text = `You found the ${s.clan}. Lunch becomes an alliance.`;
      if (isPresent(s, peer)) {
        remember(s, peer, `You joined them for ${s.workplace === 'home' ? 'a virtual lunch' : 'lunch'} with the ${s.clan}.`, 15);
        text += ` ${nameOf(s, peer)} remembers sharing lunch with you.`;
      }
      if (s.clan === 'Night owls') text += ' Incident response gets 30 extra seconds.';
      if (s.clan === 'Night owls') s.incidentRemaining += 30;
      break;
    }
    case 'coffee': effect(s, { energy: 16, bladder: 24, stress: 3 }); cooldown(); text = 'One more coffee. +16 energy. Your bladder would like to schedule a follow-up.'; break;
    case 'overtime': effect(s, { energy: 25, stress: 15 }); s.credits += 15; cooldown(150); text = 'Free dinner, paid for with an evening. +25 energy, +15 stress. The retention dashboard glows.'; break;
    case 'hide': s.hidden = !s.hidden; s.hiddenTime = 0; text = s.hidden ? `${s.workplace === 'home' ? 'Do-not-disturb is on.' : 'Focus pod occupied.'} Stay still for 10 seconds. Even your status dot deserves a break.` : 'Back in circulation. Try to look intentionally busy.'; break;
    case 'rest': effect(s, { energy: 24, stress: -20, heat: 2 }); cooldown(60); text = 'For a minute, you are a person instead of a resource. +24 energy, −20 stress.'; break;
    case 'incident-start': s.incident = 'active'; s.incidentRemaining = incidentWindow(s); effect(s, { stress: 10 }); market(s, -5); text = `SEV-1: checkout errors are climbing. Inspect the metrics before touching anything.${s.teamSpirit < 40 ? ' Low team spirit cost 30 seconds of coordination time.' : ''}`; tone = 'bad'; break;
    case 'diagnose': s.incident = 'diagnosed'; effect(s, { energy: -6, stress: 5 }); text = 'Release 4.2 exhausted the connection pool. Previous release is healthy. Roll back and verify.'; break;
    case 'recover': s.incident = 'resolved'; complete(s, 'hero'); effect(s, { reputation: 25, influence: 10, stress: -18, heat: -15 }); market(s, 9.4); s.credits += 75; s.mining = false; text = 'ALL SYSTEMS NOMINAL. You restored checkout and credited the team. The best hero leaves a runbook. +25 reputation.'; break;
    case 'reboot': {
      const lost = Math.min(25, Math.max(0, s.incidentRemaining - 10));
      s.incidentRemaining -= lost;
      s.incident = 'active'; effect(s, { stress: 12, heat: 8 }); market(s, -2.5); tone = 'bad';
      text = `The restart added a cold-cache spike. ${Math.ceil(s.incidentRemaining)} seconds remain. Diagnose the actual fault.`;
      break;
    }
    case 'mine': s.mining = !s.mining; effect(s, { heat: s.mining ? 12 : -3 }); text = s.mining ? 'Fictional mining job started. Credits trickle in. The compute audit is watching.' : 'Mining job stopped. The utilization graph is still in the audit log.'; tone = 'info'; break;
    case 'hr-report': effect(s, { heat: -20, influence: 4 }); cooldown(90); text = 'Your documented report has an owner and a follow-up date. A paper trail is less dramatic, more useful.'; break;
    case 'hr-support': effect(s, { stress: -18, energy: 5 }); cooldown(60); text = 'A workload boundary is agreed in writing. “Resilience” is not a staffing strategy.'; break;
    case 'pip-start': s.pip = 180; s.pipWork = 0; text = 'PIP challenge started: three deliverables, 180 seconds. Visit your workstation. Each task has a 20-second feedback cycle.'; tone = 'info'; break;
    case 'review-self': complete(s, 'review'); effect(s, { reputation: 12, influence: 8 }); text = 'Your impact packet connects shipped work to customer outcomes. Promotion-ready is now a documented argument.'; break;
    case 'review-flatter': complete(s, 'review'); effect(s, { influence: 6, stress: 5 }); text = 'Beautiful recitation. Your review says “strong cultural vocabulary; impact still developing.”'; tone = 'info'; break;
    case 'review-team': {
      complete(s, 'review');
      let discrepancy = 0;
      const evidence: Record<string, number> = { alex: 5, sam: 4, jules: 4 };
      const summaries: string[] = [];
      for (const [id, expected] of Object.entries(evidence)) {
        if (s.reports[id] === 'laid-off') continue;
        const input = ratings?.[id];
        const rating = typeof input === 'number' && Number.isFinite(input) ? Math.round(clamp(input, 1, 5)) : expected;
        s.reviewScores[id] = rating;
        if (s.reports[id] !== 'promoted') s.reports[id] = 'reviewed';
        const difference = Math.abs(rating - expected);
        discrepancy += difference;
        s.relationships[id] = clamp(s.relationships[id] + (difference === 0 ? 15 : -difference * 7));
        summaries.push(`${s.names[id] || COLLEAGUES.find(c => c.id === id)!.name}: ${rating}/5`);
      }
      effect(s, { reputation: discrepancy <= 1 ? 12 : -Math.min(15, discrepancy * 3), influence: 8 });
      text = `${summaries.join('. ')}. ${discrepancy <= 1 ? 'Ratings follow the evidence. Your team trusts the process.' : 'The ratings conflict with the evidence. Influence gained; credibility and team trust lost.'}`;
      tone = discrepancy <= 1 ? 'good' : 'bad';
      break;
    }
    case 'promote':
      s.reports.alex = 'promoted'; effect(s, { influence: -15, reputation: 10 }); adjustTeam(s, 5, 6);
      remember(s, 'alex', 'You spent your own influence to get them promoted.', 45, 6);
      s.relationships.alex = 95; market(s, 1);
      text = `${nameOf(s, 'alex')} is promoted. A real contributor gets real recognition, and the rest of the team updates its view of what gets rewarded here.`; break;
    case 'layoff':
      s.reports.alex = 'laid-off'; effect(s, { reputation: -22, stress: 15 }); adjustTeam(s, -12, -14);
      s.inheritedWork++; s.relationships.alex = 0;
      for (const peer of COLLEAGUES) if (peer.id !== 'alex' && isPresent(s, peer.id)) remember(s, peer.id, `You cut ${nameOf(s, 'alex')} to hit a margin target.`, -8);
      market(s, 5);
      text = 'Headcount reduced. The stock pops. The remaining staff inherit the work, the context, and the silence — and so do you.'; tone = 'bad'; break;
    case 'raise': effect(s, { reputation: 15, influence: -8 }); market(s, -2); cooldown(240); text = 'Compensation increased. Short-term margin dipped; the team can see a future here.'; break;
    case 'bathroom': s.bladder = 0; effect(s, { stress: -8 }); cooldown(15); text = 'Critical dependency resolved. No postmortem necessary.'; break;
    case 'network': effect(s, { influence: 8, stress: -9 }); s.relationships.sam = clamp(s.relationships.sam + 10); cooldown(75); text = 'An honest conversation above the org chart. Sam shares a contact—and an extremely good playlist.'; break;
    case 'jump': s.company = s.company === 'Monolith' ? 'Horizon Labs' : 'Monolith'; s.credits += 200; nextDay(s); text = `Welcome to ${s.company}. +200 signing credits. New badge, familiar acronyms. Your career progress carries over.`; break;
    case 'leak': s.credits += 120; effect(s, { heat: 45, reputation: -25, stress: 20 }); market(s, -8); cooldown(300); tone = 'bad'; text = 'The fictional secret sold. +120 credits. The audit trail did too. +45 heat, −25 reputation. No actual data left this game.'; break;
    case 'end-day': text = 'Shift complete.'; break;
    default: {
      const [type, id] = action.split(':');
      const social = applySocialAction(s, type, id);
      if (social) { s.lastResult = social.text; return social; }
      text = 'That action is not available yet.'; tone = 'info';
    }
  }
  s.lastResult = text;
  return { text, tone };
}

export function tick(s: GameState, dt: number, moving: boolean, sprinting: boolean, watched: boolean): Outcome[] {
  const events: Outcome[] = [];
  dt = clamp(dt, 0, 0.25);
  s.elapsed += dt;
  s.time = Math.min(23 * 60 + 59, s.time + dt * 0.8);
  s.energy = clamp(s.energy - dt * (sprinting ? 0.42 : moving ? 0.055 : 0.025) * (1 + s.burnout / 100 + s.inheritedWork * 0.18));
  s.bladder = clamp(s.bladder + dt * 0.085);
  s.stress = clamp(s.stress + dt * ((s.bladder > 85 ? 0.18 : s.time > 1080 ? 0.055 : 0.007) + s.burnout * 0.0008));
  if (s.burnout >= 60) s.happiness = clamp(s.happiness - dt * 0.02);
  s.idleTime = moving || s.hidden ? 0 : s.idleTime + dt;
  if (s.hidden && moving) { s.hidden = false; s.hiddenTime = 0; }
  if (s.hidden) {
    s.hiddenTime += dt;
    s.heat = clamp(s.heat - dt * 1.2);
    if (s.hiddenTime >= 10 && !s.completed.includes('hide')) {
      complete(s, 'hide'); effect(s, { heat: -20, stress: -10 });
      events.push({ text: s.workplace === 'home' ? 'FOCUS PROTECTED. Ten seconds without a ping. Your do-not-disturb block is complete.' : 'OFF THE RADAR. Ten seconds of glorious unavailability. Hide-and-seek complete.', tone: 'good' });
    }
  } else {
    s.heat = clamp(s.heat + dt * (s.workplace === 'office' && watched && (sprinting || s.idleTime > 12) ? 2.6 : -0.12));
  }
  if (s.mining) { s.credits += dt * 0.6; s.heat = clamp(s.heat + dt * 0.65); }
  if (s.heat >= 90 && !s.pip) {
    s.pip = 180; s.pipWork = 0; s.heat = 60; s.mining = false;
    events.push({ text: 'Your manager has started a PIP. Three documented workstation tasks in 180 seconds. You can recover.', tone: 'bad' });
  }
  if (s.pip > 0) {
    s.pip = Math.max(0, s.pip - dt);
    if (s.pip === 0) {
      effect(s, { reputation: -15, influence: -10, heat: -25 }); s.credits = Math.max(0, s.credits - 40);
      events.push({ text: 'PIP deadline missed. You transferred teams with a reputation penalty. A fresh start is still a start.', tone: 'bad' });
    }
  }
  // The working day interrupts you. That is most of what a working day is.
  if (!s.event && s.eventQueue.length && s.elapsed >= s.nextEventAt && !s.pip && s.incident === 'stable') {
    s.event = s.eventQueue.shift()!;
    s.nextEventAt = s.elapsed + 150;
    const event = eventById(s.event);
    if (event) events.push({ text: `${event.title}. Press G when you are ready to deal with it.`, tone: 'info' });
  }
  if (s.standup === 'pending' && s.time > STANDUP_DEADLINE && !s.flags.includes('standup-closed')) {
    s.flags.push('standup-closed');
    events.push({ text: 'It is past 10:30. Standup happened without you, and nobody is quite sure what you are working on today. It will cost you at clock-out.', tone: 'bad' });
  }
  // A review you waved through does not stay waved through. If production is already
  // on fire, the page waits its turn rather than being quietly forgotten.
  if (s.pendingIncident > 0 && s.incident === 'stable') {
    s.pendingIncident = Math.max(0, s.pendingIncident - dt);
    if (s.pendingIncident === 0) {
      s.incident = 'active'; s.incidentRemaining = incidentWindow(s);
      effect(s, { stress: 12, heat: 6 }); market(s, -4);
      events.push({ text: `${s.pendingIncidentPr || 'The PR you approved'} is paging. The change you approved without reading is now a production incident with your name in the approval log.`, tone: 'bad' });
      s.pendingIncidentPr = '';
    }
  }
  if (s.incident === 'active' || s.incident === 'diagnosed') {
    s.incidentRemaining = Math.max(0, s.incidentRemaining - dt);
    if (s.incidentRemaining === 0) {
      s.incident = 'stable'; s.incidentRemaining = 150; effect(s, { reputation: -10, stress: 15 }); market(s, -8);
      events.push({ text: 'The response team took over. −10 reputation. You can retry the incident drill in Production.', tone: 'bad' });
    }
  }
  return events;
}

export function dailyScore(s: GameState) {
  const tier = s.agent?.status === 'shipped' ? agentVerdict(s.agent).tier : null;
  const agentBonus = tier === 'clean' ? 180 : tier === 'passable' ? 90 : tier === 'broken' ? -60 : 0;
  const reviewed = s.prs.filter(pr => pr.status === 'reviewed').length * 70;
  const ignored = openPrs(s).length * 50;
  const teamBonus = Math.round((s.teamTrust - 50) * 1.5 + (s.teamSpirit - 50));
  return Math.round(s.completed.length * 150 + s.reputation * 4 + s.influence * 2 - s.heat * 2 + s.energy + agentBonus + reviewed - ignored + teamBonus);
}

/** Starts the next shift and reports what the closing one cost you socially. */
export function nextDay(s: GameState): Outcome[] {
  const workplace = nextWorkplace(s);
  s.lastDayScore = dailyScore(s);
  const consequences: Outcome[] = [];
  const pilotOwner = pilotCoverOwner(s);
  if (pilotOwner && !s.flags.includes('pilot-kept')) {
    remember(s, pilotOwner, 'You promised to take the pilot call and left their customer waiting.', -12, -4);
    adjustTeam(s, -3, -2); market(s, -1.2);
    consequences.push({ text: `Nobody covered ${nameOf(s, pilotOwner)}’s call. The pilot renewal slipped. Company stock −$1.20.`, tone: 'bad' });
  }
  consequences.push(...settleTeammates(s));
  const demoBlocker = settleDemo(s, consequences);
  const exposed = s.flags.includes('exposed');
  settleWorkday(s); s.day++; s.time = 540;
  s.workplace = workplace; s.nextWorkplace = null;
  s.energy = 90 - s.burnout * 0.4; s.stress = clamp(s.stress - 35); s.bladder = 10; s.heat = clamp(s.heat - 35);
  s.completed = []; s.reviewed = false; s.hidden = false; s.hiddenTime = 0; s.idleTime = 0;
  s.incident = 'stable'; s.incidentRemaining = 150; s.pip = 0; s.pipWork = 0;
  s.cooldowns = {}; s.mining = false; s.reports = {}; s.reviewScores = {}; s.flags = [];
  s.agent = null; // A new day, a new ticket, a fresh context window.
  s.standup = 'pending'; s.standupRecap = ''; s.approver = '';
  s.pendingIncident = 0; s.pendingIncidentPr = '';
  // Interruptions arrive a little way into the shift, not at 09:00:01.
  s.event = null; s.nextEventAt = s.elapsed + 60;
  beginWorkday(s);
  s.prs = newReviewQueue(s, demoBlocker);
  s.eventQueue = newEventQueue(s.day, s.workplace);
  // Somebody left, and their work did not leave with them.
  s.freeTime = Math.max(0, s.freeTime - 15 * s.inheritedWork);
  // You opened a window instead of sending them home. Whatever they had, it travels.
  if (exposed) {
    s.energy = clamp(s.energy - 14); s.stress = clamp(s.stress + 8);
    consequences.push({ text: 'You wake up with whatever your colleague had. Opening a window was not, in the end, a public-health strategy. −14 energy, +8 stress.', tone: 'bad' });
  }
  return consequences;
}

export function performanceLabel(s: GameState) {
  if (s.pip) return 'PIP · RECOVERY WINDOW';
  if (s.reputation >= 80) return 'EXCEEDS EXPECTATIONS';
  if (s.reputation >= 55) return 'STRONG CONTRIBUTOR';
  if (s.reputation >= 30) return 'MEETS SOME EXPECTATIONS';
  return 'NEEDS A BETTER NARRATIVE';
}

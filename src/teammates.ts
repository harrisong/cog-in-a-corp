import { COLLEAGUES } from './data';
import type { Action, GameState, Outcome } from './simulation';
import { adjustTeam } from './work-life';

/**
 * Teammates are the part of the job a dashboard cannot measure. Everything you do
 * to a colleague is written down somewhere: in their relationship score, in the
 * short list of things they remember about you, and — if you spend long enough
 * being difficult — in a resignation letter that leaves their tickets on your desk.
 */
export type Mood = 'focused' | 'blocked' | 'burned out' | 'energised' | 'guarded' | 'done with this';

export interface PullRequest {
  id: string;
  author: string;
  key: string;
  title: string;
  lines: number;
  risk: 'clean' | 'risky';
  detail: string;
  status: 'open' | 'approved' | 'reviewed' | 'blocked';
  promised?: boolean;
  demoOriginDay?: number;
  rehearsalEnds?: number;
}

/** A declarative bundle of consequences, so events and conversations share one applier. */
export interface Effects {
  energy?: number;
  stress?: number;
  bladder?: number;
  heat?: number;
  reputation?: number;
  influence?: number;
  happiness?: number;
  burnout?: number;
  trust?: number;
  spirit?: number;
  freeTime?: number;
  minutes?: number;
  credits?: number;
  slop?: number;
  progress?: number;
  score?: number;
}

const bound = (value: number, max = 100) => Math.max(0, Math.min(max, value));
const hash = (n: number) => {
  let x = Math.imul(n >>> 0, 2654435761) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
  return x >>> 0;
};

export const MOODS: Mood[] = ['focused', 'blocked', 'burned out', 'energised', 'guarded', 'done with this'];
export const PR_STATUSES: PullRequest['status'][] = ['open', 'approved', 'reviewed', 'blocked'];
export const MEMORY_LIMIT = 4;

/** Colleagues who are still at the company and still showing up. */
export const present = (s: GameState) =>
  COLLEAGUES.filter(c => !s.departed.includes(c.id) && s.reports[c.id] !== 'laid-off');
export const isPresent = (s: GameState, id: string) => present(s).some(c => c.id === id);
export const nameOf = (s: GameState, id: string) =>
  s.names[id] || COLLEAGUES.find(c => c.id === id)?.name || 'Your colleague';

export function applyEffects(s: GameState, e: Effects) {
  for (const key of ['energy', 'stress', 'bladder', 'heat', 'reputation', 'influence', 'happiness', 'burnout'] as const) {
    if (e[key] !== undefined) s[key] = bound(s[key] + e[key]!);
  }
  if (e.trust !== undefined || e.spirit !== undefined) adjustTeam(s, e.trust ?? 0, e.spirit ?? 0);
  if (e.freeTime !== undefined) s.freeTime = Math.max(0, Math.min(1440, s.freeTime + e.freeTime));
  if (e.minutes) s.time = Math.min(23 * 60 + 59, s.time + e.minutes);
  if (e.credits) s.credits = Math.max(0, s.credits + e.credits);
  if (e.score) s.score += e.score;
  // Pairing and rubber-ducking act on whatever the agent is currently producing.
  if (s.agent && s.agent.status !== 'shipped') {
    if (e.slop) s.agent.slop = bound(s.agent.slop + e.slop);
    if (e.progress) s.agent.progress = bound(s.agent.progress + e.progress);
  }
}

/**
 * Write something into a colleague's memory of you. Bad behaviour travels: `spread`
 * applies a smaller change to everyone else who was in the room, or heard about it.
 */
// Old saves only have prose. Recognize their authored negative memories until
// this teammate next records a memory with explicit sentiment.
const legacyGrievances = ['Heard how you treated', 'The smirk.', 'You LGTM\'d', 'You blocked', 'They waited the whole day', 'You only talk to them', 'You presented their work as yours', 'You went to their manager', 'You skipped standup', 'You missed standup', 'You said “no blockers”', 'You self-approved', 'You made your problem their action item', 'You cut ', 'You declined the pilot call', 'You promised to take the pilot call and left', 'You called your own breakage', 'You sent them a stale doc', 'You told them to read the code', 'You subtweeted their illness', 'You got to MONO-'];
function grievances(s: GameState, id: string) {
  return s.grievances[id] ?? (s.memory[id] ?? []).filter(note => legacyGrievances.some(prefix => note.startsWith(prefix)) || note.endsWith('A button click wasn’t what they had in mind.'));
}

function recordMemory(s: GameState, id: string, note: string, hurt: boolean) {
  const hurts = new Set(grievances(s, id));
  if (hurt) hurts.add(note); else hurts.delete(note);
  const notes = [note, ...(s.memory[id] ?? []).filter(line => line !== note)].slice(0, MEMORY_LIMIT);
  s.memory[id] = notes;
  s.grievances[id] = notes.filter(line => hurts.has(line));
}

export function remember(s: GameState, id: string, note: string, delta = 0, spread = 0) {
  if (!Object.hasOwn(s.relationships, id)) return;
  recordMemory(s, id, note, delta < 0);
  s.relationships[id] = bound(s.relationships[id] + delta);
  if (!spread) return;
  const gossip = delta < 0 ? `Heard how you treated ${nameOf(s, id)}.` : `Heard you looked after ${nameOf(s, id)}.`;
  for (const peer of present(s)) {
    if (peer.id === id) continue;
    s.relationships[peer.id] = bound(s.relationships[peer.id] + spread);
    if (Math.abs(spread) >= 4) recordMemory(s, peer.id, gossip, spread < 0);
  }
}

/** A readable, deterministic mood for the day: part personality, part how you treat them. */
export function moodOf(s: GameState, id: string): Mood {
  const relationship = s.relationships[id] ?? 50;
  if (relationship <= 18) return 'done with this';
  if (relationship < 35) return 'guarded';
  const roll = hash(Math.floor(s.day) * 31 + id.charCodeAt(0) * 7 + id.length) % 100;
  if (s.burnout >= 55 && roll < 45) return 'burned out';
  if (s.teamSpirit < 40 && roll < 55) return 'blocked';
  if (roll < 22) return 'blocked';
  if (roll < 42) return 'burned out';
  if (roll < 70 || relationship >= 80) return 'energised';
  return 'focused';
}

export const MOOD_LINES: Record<Mood, string> = {
  focused: 'Head down, headphones on, two tabs of documentation.',
  blocked: 'Waiting on a review, an approval, and someone who is on holiday.',
  'burned out': 'Running on a fourth coffee and a very thin plan.',
  energised: 'Genuinely excited about a thing they just got working.',
  guarded: 'Polite. Brief. Carefully not telling you anything.',
  'done with this': 'Camera off, CV open, counting the days.',
};

// ---------------------------------------------------------------------------
// The review queue: other people's code, and what you do with it.
// ---------------------------------------------------------------------------

interface PrTemplate { title: string; lines: number; risk: PullRequest['risk']; detail: string }
export const PR_TEMPLATES: PrTemplate[] = [
  { title: 'Add retry logic to the payments webhook', lines: 212, risk: 'risky', detail: 'The retry has no idempotency key. A duplicated webhook charges the customer twice.' },
  { title: 'Bump the logging library to 4.2', lines: 38, risk: 'clean', detail: 'A clean version bump with the changelog linked in the description.' },
  { title: 'Cache the pricing lookup for ten minutes', lines: 164, risk: 'risky', detail: 'The cache key uses the SKU but not the region. Europe gets US prices for ten minutes.' },
  { title: 'Delete the dead guest-checkout feature flag', lines: 420, risk: 'clean', detail: 'Honest cleanup: 400 of the 420 lines are deletions, and the tests still pass.' },
  { title: 'Switch the order consumer to batch mode', lines: 287, risk: 'risky', detail: 'A failed batch acknowledges every message in it. Ten orders vanish per failure.' },
  { title: 'Structured logging for the fulfilment worker', lines: 96, risk: 'clean', detail: 'Clear, tested, and it finally deletes four stray console.logs.' },
  { title: 'Agent-generated refactor of the auth middleware', lines: 1384, risk: 'risky', detail: 'Nobody has read the middle third. The session check now returns true when it throws.' },
  { title: 'Fix the timezone bug in the weekly report', lines: 54, risk: 'clean', detail: 'A real one-line fix, plus the test that would have caught it last quarter.' },
  { title: 'Raise the connection pool from 20 to 400', lines: 4, risk: 'risky', detail: 'Four lines. The database accepts 150 connections in total.' },
  { title: 'Add a dashboard for the thing we keep guessing about', lines: 143, risk: 'clean', detail: 'Unglamorous, useful, and it will save the next on-call an hour.' },
];

/** Three reviews a day, at least one of which deserves actual attention. */
export function newReviewQueue(s: GameState, carry?: PullRequest): PullRequest[] {
  const authors = present(s).filter(c => !c.manager).map(c => c.id);
  if (!authors.length) return [];
  const day = Math.max(1, Math.floor(s.day));
  const seed = hash(day);
  const picks: PrTemplate[] = [];
  for (let i = 0; picks.length < 3 && i < PR_TEMPLATES.length * 2; i++) {
    const candidate = PR_TEMPLATES[(seed + i * 3) % PR_TEMPLATES.length];
    if (!picks.includes(candidate)) picks.push(candidate);
  }
  // At least one change a day is worth reading properly. Otherwise the queue is a formality.
  if (!picks.some(p => p.risk === 'risky')) {
    const risky = PR_TEMPLATES.filter(p => p.risk === 'risky' && !picks.includes(p));
    picks[1] = risky[seed % risky.length];
  }
  const queue: PullRequest[] = picks.map((template, i) => ({
    id: `pr-${day}-${i}`,
    author: authors[(seed + i) % authors.length],
    key: `MONO-${4800 + ((day * 37 + i * 131) % 900)}`,
    title: template.title,
    lines: template.lines,
    risk: template.risk,
    detail: template.detail,
    status: 'open' as const,
    ...(i === 0 ? { demoOriginDay: day } : {}),
  }));
  if (carry) {
    queue[0] = { ...carry, author: isPresent(s, carry.author) ? carry.author : authors[0], status: 'open', promised: false };
  }
  return queue;
}

export const openPrs = (s: GameState) => s.prs.filter(pr => pr.status === 'open' && isPresent(s, pr.author));
export const CAREFUL_REVIEW_MINUTES = 11;
export const REVIEW_PROMISE_DEADLINE = 12 * 60;

const DEMO_SLOT = 15 * 60;
const REHEARSAL_MINUTES = 30;

export function settleDemo(s: GameState, events: Outcome[]): PullRequest | undefined {
  const pr = s.prs.find(pr => pr.demoOriginDay);
  if (!pr) return;
  if (pr.rehearsalEnds === undefined || !isPresent(s, pr.author)) {
    events.push({ text: `${pr.key} is still blocking the team demo. It gets the first review slot next shift.`, tone: 'info' });
    return { ...pr, rehearsalEnds: undefined };
  }
  const onTime = pr.rehearsalEnds <= DEMO_SLOT;
  const note = onTime ? `Your review of ${pr.key} gave them time to rehearse and run the 15:00 demo.` : `They had to give the ${pr.key} demo in the next morning’s make-up slot.`;
  remember(s, pr.author, note);
  events.push({ text: `${nameOf(s, pr.author)}: ${note}`, tone: onTime ? 'good' : 'info' });
}

export function demoHandoff(s: GameState): string {
  const pr = s.prs.find(pr => pr.demoOriginDay);
  if (!pr) return '';
  const owner = nameOf(s, pr.author);
  const label = `Day ${pr.demoOriginDay} team demo · ${pr.key}`;
  if (!isPresent(s, pr.author)) return `${label}: ${owner} has left the team. The demo needs a new owner.`;
  if (pr.rehearsalEnds === undefined) {
    const blocker = pr.status === 'blocked' ? 'requested changes' : pr.status === 'approved' ? 'a failing build' : 'your review';
    if (pr.status !== 'open') return `${label}: ${owner} is waiting on ${blocker}. The demo slips; this ticket reopens for review next shift.`;
    return `${label}: ${owner} is waiting on ${blocker}. ${s.time > DEMO_SLOT - REHEARSAL_MINUTES ? 'Too late for today’s 15:00 demo.' : 'Unblock them by 14:30 for a 30-minute rehearsal.'}`;
  }
  if (pr.rehearsalEnds > DEMO_SLOT) return `${label}: ${owner} missed the 15:00 slot. Make-up demo booked for tomorrow morning.`;
  if (s.time < pr.rehearsalEnds) return `${label}: ${owner} is rehearsing. ${Math.ceil(pr.rehearsalEnds - s.time)} work minutes until ready.`;
  return `${label}: ${owner} ${s.time < DEMO_SLOT ? 'finished rehearsal. Ready for 15:00.' : 'gave the 15:00 demo.'}`;
}

export function resolvePr(s: GameState, prId: string, choice: 'approve' | 'review' | 'block'): Outcome {
  const pr = s.prs.find(p => p.id === prId);
  if (!pr || pr.status !== 'open') return { text: 'That review is no longer in your queue.', tone: 'info' };
  const outcome = finishReview(s, pr, choice);
  if (pr.demoOriginDay && (choice === 'review' || (choice === 'approve' && pr.risk === 'clean'))) {
    pr.rehearsalEnds = s.time + REHEARSAL_MINUTES;
    outcome.text += ` ${nameOf(s, pr.author)} can start the demo rehearsal now.`;
  }
  if (pr.promised) {
    const kept = choice === 'review' && s.time <= REVIEW_PROMISE_DEADLINE;
    const note = kept ? `You promised to read ${pr.key} by lunch and actually did.`
      : choice === 'review' ? `You got to ${pr.key}, but lunch came and went first.`
      : `You promised to read ${pr.key}. A button click wasn’t what they had in mind.`;
    remember(s, pr.author, note, kept ? 4 : -2);
    outcome.text += ` ${note}`;
  }
  return outcome;
}

function finishReview(s: GameState, pr: PullRequest, choice: 'approve' | 'review' | 'block'): Outcome {
  const who = nameOf(s, pr.author);
  if (choice === 'approve') {
    pr.status = 'approved';
    applyEffects(s, { minutes: 2, spirit: 1 });
    if (pr.risk === 'clean') {
      remember(s, pr.author, `You unblocked their ${pr.key} the same morning they opened it.`, 4);
      return { text: `${pr.key} approved in under a minute. It was a small, safe change, and ${who} is unblocked.`, tone: 'good' };
    }
    s.pendingIncident = 55;
    s.pendingIncidentPr = pr.key;
    applyEffects(s, { heat: 8 });
    remember(s, pr.author, `You LGTM'd ${pr.lines} lines of their code in forty seconds.`, -10, -3);
    return { text: `${pr.key} approved without reading it. ${pr.detail} ${who} is going to be paged for this, and so are you.`, tone: 'bad' };
  }
  if (choice === 'review') {
    pr.status = 'reviewed';
    applyEffects(s, { minutes: CAREFUL_REVIEW_MINUTES, energy: -5, stress: 2 });
    if (pr.risk === 'risky') {
      applyEffects(s, { reputation: 4, spirit: 4 });
      s.favors[pr.author] = (s.favors[pr.author] ?? 0) + 1;
      remember(s, pr.author, `You found the bug in ${pr.key} before a customer did, and said it kindly.`, 16, 3);
      return { text: `You actually read ${pr.key}. ${pr.detail} ${who} fixed it, thanked you, and owes you one. +4 reputation.`, tone: 'good' };
    }
    applyEffects(s, { reputation: 1, spirit: 2 });
    remember(s, pr.author, `You read ${pr.key} properly and left two comments worth having.`, 8);
    return { text: `${pr.key} reviewed properly. ${pr.detail} Two useful comments, no nitpicking, approved.`, tone: 'good' };
  }
  pr.status = 'blocked';
  applyEffects(s, { minutes: 6, heat: 4, spirit: -3 });
  remember(s, pr.author, `You blocked ${pr.key} for a day over variable names.`, -14, -4);
  return {
    text: pr.risk === 'risky'
      ? `You blocked ${pr.key} over naming and accidentally stopped a real bug. ${who} will never know, and will not forgive you either.`
      : `Twenty-three comments about naming on a ${pr.lines}-line change. ${who} is blocked for a day and the bug count is unchanged.`,
    tone: 'bad',
  };
}

/**
 * Who is willing to put their name on your branch. Reviewing someone's code
 * earlier today is worth more than a year of being generally pleasant.
 */
export function reviewerFor(s: GameState): string | null {
  const scored = present(s).map(c => {
    const reviewed = s.prs.some(pr => pr.author === c.id && ['reviewed', 'approved'].includes(pr.status));
    const blocked = s.prs.some(pr => pr.author === c.id && pr.status === 'blocked');
    return { id: c.id, score: (s.relationships[c.id] ?? 0) + (reviewed ? 25 : 0) + (s.favors[c.id] ? 10 : 0) - (blocked ? 30 : 0) };
  }).sort((a, b) => b.score - a.score);
  if (s.approver && scored.some(c => c.id === s.approver && c.score >= 30)) return s.approver;
  return scored[0] && scored[0].score >= 45 ? scored[0].id : null;
}

// ---------------------------------------------------------------------------
// Conversations with consequences.
// ---------------------------------------------------------------------------

const act = (id: string, label: string, description: string, tag?: string, disabled = false): Action => ({ id, label, description, tag, disabled });

export const PILOT_SYNC_DEADLINE = 14 * 60;
export const pilotCoverOwner = (s: GameState) => COLLEAGUES.find(c => s.flags.includes(`pilot-cover:${c.id}`))?.id;

export function teammateActions(s: GameState, id: string, available = isPresent(s, id)): Action[] {
  const cooling = (action: string) => (s.cooldowns[action] ?? 0) > s.elapsed;
  const away = !available;
  const relationship = s.relationships[id] ?? 50;
  const grudge = grievances(s, id)[0];
  const favor = (s.favors[id] ?? 0) > 0;
  const mood = moodOf(s, id);
  const agent = s.agent && s.agent.status !== 'shipped' ? s.agent : null;
  const gate = (action: string, extra = false) => away || extra || cooling(action);
  return [
    ...(s.prs.some(pr => pr.author === id && pr.demoOriginDay) && !away && s.time < PILOT_SYNC_DEADLINE && !s.flags.includes('pilot-answered') ? [
      act(`pilot-cover:${id}`, '“I’ll take the pilot customer call.”', 'They need rehearsal time. Promise to go to the meeting room or video-call nook by 14:00. The customer is deciding whether to renew.', 'COMMIT'),
      act(`pilot-async:${id}`, 'Draft a candid update together instead', 'Spend 12 minutes now writing down what works and what is still blocked. No meeting promise.', 'WRITE'),
      act(`pilot-decline:${id}`, '“I can’t cover today. Keep the call.”', 'Protect your focus time. An honest no leaves the scheduling problem with them.', 'DECLINE'),
    ] : []),
    act(`talk:${id}`, 'Ask how they’re actually doing', `A small conversation that is not a status update. Today: ${MOOD_LINES[mood].toLowerCase()}`, '+TRUST', gate(`talk:${id}`)),
    act(`pair:${id}`, 'Pair on the part you both hate', agent ? 'Twenty minutes on the ugly bit of today’s ticket. Two people, one keyboard, far less slop.' : 'Twenty minutes on the ugly bit of someone’s ticket. Two people, one keyboard.', '−SLOP', gate(`pair:${id}`)),
    act(`help:${id}`, 'Admit you are stuck and ask for help', relationship >= 55 || favor ? 'They have seen this failure mode before. Asking costs nothing but pride.' : 'You have not earned this one yet. Asking anyway will be awkward for both of you.', favor ? 'FAVOR OWED' : relationship >= 55 ? 'ASK' : 'AWKWARD', gate(`help:${id}`)),
    act(`credit:${id}`, 'Give them the credit in the channel', 'Name the person, not the team. It costs you nothing and they will remember it for years.', '+14 TRUST', gate(`credit:${id}`, s.flags.includes(`credit:${id}`))),
    act(`review-ask:${id}`, 'Ask them to review your branch', s.approver === id ? 'They already agreed to review it.' : 'Someone has to put their name next to yours before this merges.', s.approver === id ? 'AGREED' : 'REQUEST', gate(`review-ask:${id}`, s.approver === id)),
    act(`cover:${id}`, 'Take their on-call page tonight', mood === 'burned out' ? 'They have been paged three nights running. You can simply make that stop.' : 'An evening of your life for an evening of theirs.', '+18 TRUST', gate(`cover:${id}`, s.flags.includes('cover-oncall'))),
    act(`apologize:${id}`, 'Apologise for a specific thing', grudge ? `They remember: “${grudge}”` : 'Nothing to apologise for yet. Give it time.', 'REPAIR', gate(`apologize:${id}`, !grudge)),
    act(`gossip:${id}`, 'Trade a little office gossip', 'Learn the unofficial org chart. Someone always hears.', '+INFLUENCE', gate(`gossip:${id}`)),
    act(`steal:${id}`, 'Present their work as your own', 'The fastest reputation in the building. The shortest-lived, too.', '+REP / −TRUST', gate(`steal:${id}`)),
    act(`smirk:${id}`, 'Deploy the passive-aggressive smirk', 'Zero words. Surprisingly high communication overhead.', '+HEAT', gate(`smirk:${id}`)),
    act(`escalate:${id}`, 'Escalate them to their manager', 'Skip the conversation, send the email. It works exactly once.', '−30 TRUST', gate(`escalate:${id}`)),
  ];
}

/** Returns null when the action is not a teammate interaction, so the caller can keep looking. */
export function applySocialAction(s: GameState, type: string, id: string): Outcome | null {
  if (!Object.hasOwn(s.relationships, id)) return null;
  const who = nameOf(s, id);
  const mood = moodOf(s, id);
  const cooldown = (seconds: number) => { s.cooldowns[`${type}:${id}`] = s.elapsed + seconds; };
  switch (type) {
    case 'pilot-cover':
      s.flags.push('pilot-answered', `pilot-cover:${id}`);
      remember(s, id, 'You put your name on the pilot call so they could rehearse.', 2);
      return { text: `${who}: “Thanks. Please take the pilot call by 14:00; they need a real answer on renewal.”`, tone: 'info' };
    case 'pilot-async':
      s.flags.push('pilot-answered');
      applyEffects(s, { minutes: 12, spirit: 3, energy: -2 });
      remember(s, id, 'You helped write the pilot update without pretending the demo was ready.', 7);
      return { text: `${who} sends the update you wrote together. The customer agrees to wait for demo evidence. You spent 12 minutes and nobody owes a meeting.`, tone: 'good' };
    case 'pilot-decline':
      s.flags.push('pilot-answered');
      remember(s, id, 'You declined the pilot call up front. They had to juggle the calendar themselves.', -2);
      return { text: `${who}: “Okay, I’ll handle it.” Your focus block stays intact. They know not to count on your help with this one.`, tone: 'info' };
    case 'talk':
      cooldown(30);
      applyEffects(s, { stress: -5, reputation: 2, spirit: 1 });
      remember(s, id, 'You asked how they were and waited for the real answer.', 12);
      return { text: `${who}: “${TALK_LINES[mood]}” +12 trust. Nobody logs this conversation, and it still counts.`, tone: 'good' };
    case 'pair': {
      cooldown(90);
      applyEffects(s, { minutes: 20, energy: -7, stress: -4, spirit: 3, slop: -18, progress: 12 });
      remember(s, id, 'You sat with them for twenty minutes and shipped the ugly bit together.', 14);
      return {
        text: s.agent && s.agent.status !== 'shipped'
          ? `Twenty minutes of pairing. ${who} spotted the thing the agent kept getting wrong — ${Math.round(s.agent.slop)}% of the diff is still unreviewed, down from before. +14 trust.`
          : `Twenty minutes of pairing on the part you both hate. It is done, and it is correct. +14 trust.`,
        tone: 'good',
      };
    }
    case 'help': {
      cooldown(120);
      const relationship = s.relationships[id] ?? 50;
      const owed = (s.favors[id] ?? 0) > 0;
      if (!owed && relationship < 55) {
        applyEffects(s, { stress: 6, minutes: 8 });
        remember(s, id, 'You only talk to them when you need something.', -4);
        return { text: `${who} says they will “try to take a look later.” They will not. You have been drawing on an account you never paid into.`, tone: 'bad' };
      }
      if (owed) s.favors[id] = (s.favors[id] ?? 0) - 1;
      applyEffects(s, { minutes: 12, energy: -2, stress: -8, slop: -22, progress: 16 });
      remember(s, id, 'You asked them for help instead of pretending you were fine.', owed ? 4 : 8);
      return { text: `${who}: “Oh, that one. It bites everyone once.” Fifteen minutes and the thing you lost two hours to is solved${owed ? '. Favour repaid.' : '.'}`, tone: 'good' };
    }
    case 'credit':
      s.flags.push(`credit:${id}`);
      applyEffects(s, { influence: 3, spirit: 4, reputation: 2 });
      remember(s, id, 'You said their name in the channel when it would have been easier not to.', 14, 4);
      return { text: `“${who} figured this out, not me.” Fourteen words, fourteen trust, and a team that now believes credit is safe here.`, tone: 'good' };
    case 'review-ask': {
      cooldown(45);
      const relationship = s.relationships[id] ?? 50;
      if (relationship < 40) {
        applyEffects(s, { stress: 4 });
        return { text: `${who} is “pretty deep in something right now.” Your branch stays unreviewed. Reviews are a relationship, not a rota.`, tone: 'bad' };
      }
      s.approver = id;
      applyEffects(s, { minutes: 4 });
      return { text: `${who} will review your branch. Someone else's name next to yours is the difference between shipping and self-approving.`, tone: 'good' };
    }
    case 'cover':
      s.flags.push('cover-oncall');
      applyEffects(s, { energy: -12, stress: 10, burnout: 3, spirit: 5 });
      s.favors[id] = (s.favors[id] ?? 0) + 2;
      remember(s, id, 'You took their pager on the week they were falling apart.', 18, 5);
      return { text: `You have the pager tonight. ${who} gets to sleep${mood === 'burned out' ? ' for the first time this week' : ''}. +18 trust, and two favours owed. It will cost you tomorrow.`, tone: 'good' };
    case 'apologize': {
      const [grudge, ...remaining] = grievances(s, id);
      if (!grudge) return { text: 'There is nothing specific to apologise for yet.', tone: 'info' };
      s.memory[id] = s.memory[id].filter(note => note !== grudge);
      s.grievances[id] = remaining;
      cooldown(120);
      applyEffects(s, { minutes: 10, stress: -6 });
      s.relationships[id] = bound((s.relationships[id] ?? 0) + 9);
      return { text: `You named the actual thing — “${grudge}” — and did not explain why it was reasonable. ${who} let it go. +9 trust.`, tone: 'good' };
    }
    case 'gossip':
      cooldown(30);
      applyEffects(s, { influence: 5, heat: 5 });
      s.relationships[id] = bound((s.relationships[id] ?? 0) + 3);
      return { text: `${who}: “The reorg has a codename. That’s how you know nobody knows what it is.” +5 influence, +5 heat.`, tone: 'info' };
    case 'steal':
      cooldown(240);
      applyEffects(s, { reputation: 10, influence: 6, heat: 15, stress: 8 });
      remember(s, id, 'You presented their work as yours in front of the people who decide promotions.', -35, -12);
      return { text: `The VP thinks it was you. ${who} was in the room. So was everyone else. +10 reputation, −35 trust, and a story that will outlive the project.`, tone: 'bad' };
    case 'smirk':
      cooldown(30);
      applyEffects(s, { heat: 8, stress: -3 });
      remember(s, id, 'The smirk. In front of other people.', -12, -3);
      return { text: `${who} noticed. So did two other people. This interaction will somehow make it into peer feedback.`, tone: 'bad' };
    case 'escalate':
      cooldown(240);
      applyEffects(s, { heat: 6, influence: 2, spirit: -6 });
      remember(s, id, 'You went to their manager before you came to them.', -30, -10);
      return { text: `The email is sent and the meeting is booked. ${who} found out from their manager, not from you. The team noticed which one you chose.`, tone: 'bad' };
    default:
      return null;
  }
}

const TALK_LINES: Record<Mood, string> = {
  focused: 'Honestly? I just want to build something useful and get home on time.',
  blocked: 'I’ve been waiting four days for a review. I could have written it twice by now.',
  'burned out': 'I’m fine. I’m just tired in a way that sleeping doesn’t fix.',
  energised: 'Come look at this — I got the whole pipeline down to four seconds.',
  guarded: 'It’s going. Everything’s going. Was there something you needed?',
  'done with this': 'I’ve got two final rounds next week. Don’t tell anyone.',
};

// ---------------------------------------------------------------------------
// Clock-out: the things you did not do also count.
// ---------------------------------------------------------------------------

export function settleTeammates(s: GameState): Outcome[] {
  const events: Outcome[] = [];
  const ignored = openPrs(s);
  // Saying a time out loud in standup and then not doing it costs double.
  // Older saves recorded the pledge without identifying its ticket.
  const legacyPromise = s.flags.includes('review-promise');
  const promised = ignored.some(pr => pr.promised || legacyPromise);
  for (const pr of ignored) {
    remember(s, pr.author, `They waited the whole day for a review on ${pr.key} that never came.`, pr.promised || legacyPromise ? -10 : -5);
  }
  if (ignored.length) {
    applyEffects(s, { spirit: -2 * ignored.length, trust: promised ? -4 : 0 });
    events.push({
      text: promised
        ? `You promised a review in standup and then left ${ignored.length} open overnight. A broken commitment costs more than silence would have.`
        : `${ignored.length} review${ignored.length > 1 ? 's' : ''} left open overnight. Somebody spent their day blocked on you.`,
      tone: 'bad',
    });
  }
  if (s.standup === 'pending' || s.standup === 'missed') {
    s.standup = 'missed';
    applyEffects(s, { spirit: -4, trust: -2 });
    remember(s, 'morgan', 'You skipped standup and nobody knew what you were working on.', -5);
    events.push({ text: 'You never showed up to standup. Fifteen minutes you saved; a day of “what is he actually doing?” you did not.', tone: 'bad' });
  }
  // Two consecutive shifts at rock bottom, with something specific to point at, and
  // a person decides you are not worth it. Ambient low morale alone is not enough.
  for (const colleague of present(s)) {
    if (colleague.manager) continue;
    const relationship = s.relationships[colleague.id] ?? 50;
    const grievance = grievances(s, colleague.id).length > 0;
    s.resignWatch[colleague.id] = relationship <= 15 && grievance ? (s.resignWatch[colleague.id] ?? 0) + 1 : 0;
    if ((s.resignWatch[colleague.id] ?? 0) >= 2) {
      s.departed.push(colleague.id);
      s.resignWatch[colleague.id] = 0;
      s.inheritedWork++;
      applyEffects(s, { trust: -6, spirit: -10, stress: 12, reputation: -4 });
      events.push({ text: `${nameOf(s, colleague.id)} resigned. Their tickets are now your tickets, their context left with them, and the exit interview was detailed.`, tone: 'bad' });
    }
  }
  return events;
}

export function validTeammateSave(data: Record<string, unknown>): boolean {
  if (data.prs !== undefined) {
    if (!Array.isArray(data.prs) || data.prs.length > 6) return false;
    for (const value of data.prs) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const pr = value as Record<string, unknown>;
      for (const key of ['id', 'author', 'key', 'title', 'detail']) {
        if (typeof pr[key] !== 'string' || (pr[key] as string).length > 200) return false;
      }
      if (!Number.isFinite(pr.lines) || !PR_STATUSES.includes(pr.status as PullRequest['status'])) return false;
      if (pr.risk !== 'clean' && pr.risk !== 'risky') return false;
      if (pr.promised !== undefined && typeof pr.promised !== 'boolean') return false;
      if (pr.demoOriginDay !== undefined && (!Number.isSafeInteger(pr.demoOriginDay) || Number(pr.demoOriginDay) < 1)) return false;
      if (pr.rehearsalEnds !== undefined && (!pr.demoOriginDay || !Number.isFinite(pr.rehearsalEnds) || Number(pr.rehearsalEnds) < 0 || Number(pr.rehearsalEnds) > 1440 + REHEARSAL_MINUTES)) return false;
    }
  }
  for (const key of ['memory', 'grievances']) {
    const entries = data[key];
    if (entries === undefined) continue;
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return false;
    for (const notes of Object.values(entries)) {
      if (!Array.isArray(notes) || notes.length > MEMORY_LIMIT) return false;
      if (!notes.every(note => typeof note === 'string' && note.length <= 300)) return false;
    }
  }
  for (const key of ['favors', 'resignWatch']) {
    const value = data[key];
    if (value === undefined) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    if (!Object.values(value as Record<string, unknown>).every(n => Number.isFinite(n) && (n as number) >= 0)) return false;
  }
  if (data.departed !== undefined) {
    if (!Array.isArray(data.departed) || data.departed.length > COLLEAGUES.length) return false;
    if (!data.departed.every(id => COLLEAGUES.some(c => c.id === id))) return false;
  }
  if (data.approver !== undefined && data.approver !== '' && !COLLEAGUES.some(c => c.id === data.approver)) return false;
  return true;
}

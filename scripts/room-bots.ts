import wrtc from '@roamhq/wrtc';
import { joinRoom } from 'trystero';
import { MISSIONS, STATIONS, type Role } from '../src/data';
import { actionsFor, applyAction, newGame, nextDay, tick } from '../src/simulation';
import { appId, botCount, snapshotAction, validCheckIn, type CheckIn } from '../src/room-protocol';
import { cellAt, point, routes } from './office-navigation';

const roomId = process.argv[2] || 'office-shift';
const visitSeconds = Number(process.env.BOT_VISIT_SECONDS ?? 0);
if (!Number.isSafeInteger(visitSeconds) || visitSeconds < 0 || visitSeconds > 86400) {
  throw new Error('BOT_VISIT_SECONDS must be an integer between 0 (unlimited) and 86400.');
}
// Trystero uses the modern no-argument setLocalDescription overload.
// node-webrtc needs the offer or answer to be created explicitly.
class RoomConnection extends wrtc.RTCPeerConnection {
  async setLocalDescription(description?: RTCSessionDescriptionInit) {
    const local = description ?? (this.signalingState === 'have-remote-offer'
      ? await this.createAnswer() : await this.createOffer());
    return super.setLocalDescription(local);
  }
}
const room = joinRoom({ appId, rtcPolyfill: RoomConnection }, roomId);
if (visitSeconds) setTimeout(async () => {
  await room.leave();
  console.log(`Finished scheduled visit to ${roomId}.`);
  process.exit(0);
}, visitSeconds * 1000);
const snapshots = room.makeAction<number[][]>(snapshotAction);
const activities = room.makeAction<string[]>('office-tasks');
const market = room.makeAction<number[]>('office-market');
const marketHistory = [142.8];
// Marginal cents per share earned when an individual finishes productive work.
const workCents: Record<string, number> = {
  'review-patch': 1, 'write-runbook': 2, ship: 4, 'meeting-evidence': 1,
  'team-checkin': 1, diagnose: 1, recover: 4, 'standup-blockers': 1,
  'review-self': 1, 'review-team': 1,
};
const workImpact = room.makeAction<number[]>('office-work-impact');
const supported = new Set(['standup-blockers', 'ship', 'review-patch', 'write-runbook', 'meeting-evidence', 'team-checkin', 'clan-noodle', 'clan-salad', 'coffee', 'rest', 'personal-time', 'incident-start', 'diagnose', 'recover', 'bathroom', 'hr-support', 'network', 'review-self', 'review-team']);
// Devon and Morgan already occupy one VP and one line-manager seat in the cast.
const leadershipSeats = { ceo: 1, vp: 4, senior: 12, middle: 32, ic: Infinity };
function startingRole(index: number): Role {
  if (index === 0) return 'ceo';
  if (index < 3) return 'vp';
  if (index < 11) return 'senior';
  if (index < 35) return 'middle';
  return 'ic';
}
function chooseTask(state: ReturnType<typeof newGame>, favorites: number[]) {
  const options = STATIONS.flatMap((station, index) => actionsFor(state, station.id)
    .filter(action => !action.disabled && supported.has(action.id))
    .map(action => {
      const urgent = (action.id === 'bathroom' && state.bladder > 72) ||
        (action.id === 'rest' && state.energy < 36) || ['diagnose', 'recover'].includes(action.id);
      const weight = urgent ? 100 : favorites[index] * (['ship', 'review-patch', 'meeting-evidence'].includes(action.id) ? 5 : 1);
      return { station, action, priority: -Math.log(1 - Math.random()) / weight };
    }));
  return options.sort((a, b) => a.priority - b.priority)[0];
}
const bots = Array.from({ length: botCount }, (_, index) => ({
  state: newGame(`Autopilot ${index + 1}`, startingRole(index), 'seattle'),
  ...point(cellAt(index % 9 / 2 - 2, 12 + Math.floor(index / 9) % 5 / 2)),
  cell: cellAt(index % 9 / 2 - 2, 12 + Math.floor(index / 9) % 5 / 2),
  favorites: STATIONS.map(() => 0.2 + Math.random() ** 2 * 4),
  task: undefined as ReturnType<typeof chooseTask> | undefined,
  working: 0, speed: 0.45 + Math.random() * 0.45, activity: 'Planning shift',
  station: '', lastConversation: -60, earnedCents: 0,
}));
console.log(`${bots.length} autopilot players running in ${roomId}`);
room.onPeerJoin(({ peerId }) => console.log(`Joined: ${peerId}`));
const checkIn = room.makeAction<CheckIn, string>('check-in', { kind: 'request' });
const humans = new Map<string, { name: string; nextGreeting: number }>();
const ladder: Role[] = ['ic', 'middle', 'senior', 'vp', 'ceo'];
const progress = room.makeAction<{ role: Role; day: number; completed: string[] }>('career-progress');
const award = room.makeAction<Role>('career-award');
const standings = room.makeAction<string>('career-standings');
const orgRoles = room.makeAction<Role[]>('org-roles');
const candidates = new Map<string, { day: number; seen: Set<string>; points: number; role: Role }>();
let productionValue = 0, lastPromotion = 'No promotions yet';
function recordWork(id: string, role: Role, day: number, completed: string[]) {
  const record = candidates.get(id) ?? { day, seen: new Set<string>(), points: 0, role };
  if (day < record.day) return;
  if (day > record.day) { record.day = day; record.seen.clear(); }
  record.role = role;
  for (const mission of completed) {
    if (record.seen.has(mission)) continue;
    record.seen.add(mission);
    const points = mission === 'ship' || mission === 'hero' ? 3 : 1;
    record.points += points;
    productionValue += points * 0.005;
  }
  candidates.set(id, record);
}
progress.onMessage((p, { peerId }) => {
  if (!humans.has(peerId) || !p || !ladder.includes(p.role) || !Number.isSafeInteger(p.day) || p.day < 1 || !Array.isArray(p.completed) || p.completed.length > MISSIONS.length || !p.completed.every(m => MISSIONS.some(mission => mission.id === m))) return;
  recordWork(peerId, p.role, p.day, p.completed);
});
room.onPeerLeave(({ peerId }) => candidates.delete(peerId));
function ranked() {
  const filled = { ceo: 0, vp: 1, senior: 0, middle: 1, ic: 0 };
  for (const bot of bots) filled[bot.state.role]++;
  for (const id of humans.keys()) {
    const human = candidates.get(id);
    if (human) filled[human.role]++;
  }
  return [...candidates.entries()].filter(([id,c]) => {
    const next = ladder[ladder.indexOf(c.role) + 1];
    return next && filled[next] < leadershipSeats[next] && c.points > 0 && (id.startsWith('bot:') || humans.has(id));
  }).sort((a,b) => b[1].points - a[1].points);
}
const candidateName = (id: string) => id.startsWith('bot:') ? bots[Number(id.slice(4))].state.name : humans.get(id)?.name;
setInterval(() => {
  const [winner] = ranked();
  if (winner) {
    const [id, record] = winner;
    const role = ladder[ladder.indexOf(record.role) + 1];
    if (id.startsWith('bot:')) bots[Number(id.slice(4))].state.role = role;
    else void award.send(role, { target: id }).catch(console.error);
    record.role = role;
    if (id.startsWith('bot:')) void orgRoles.send(bots.map(b => b.state.role)).catch(console.error);
    lastPromotion = `${candidateName(id)} promoted to ${role.toUpperCase()} with ${record.points} impact points`;
  }
  for (const c of candidates.values()) c.points = 0;
}, 60000);
room.makeAction<string>('office-badge').onMessage((name, { peerId }) => {
  if (typeof name !== 'string' || name.length > 24) return;
  if (!name) { humans.delete(peerId); return; }
  humans.set(peerId, { name, nextGreeting: humans.get(peerId)?.nextGreeting ?? Date.now() + 15000 });
});
room.onPeerLeave(({ peerId }) => humans.delete(peerId));
checkIn.onRequest((message, { peerId }) => {
  const human = humans.get(peerId);
  const bot = validCheckIn(message) && bots[message.index];
  if (!human || !bot) return '';
  const previous = bot.activity;
  const activity = ({ pair: 'Pairing with', help: 'Discussing a blocker with', credit: 'Receiving credit from', apologize: 'Hearing an apology from' } as Record<string, string>)[message.action ?? ''];
  bot.activity = `${activity ?? 'Checking in with'} ${human.name}`;
  bot.working = Math.max(bot.working, 3);
  bot.lastConversation = bot.state.elapsed;
  bot.state.teamTrust = Math.min(100, bot.state.teamTrust + 1);
  return `${bot.state.name}: Thanks for checking in! My latest assignment: ${previous}.`;
});
setInterval(() => {
  for (const [peerId, human] of humans) {
    if (Date.now() < human.nextGreeting) continue;
    human.nextGreeting = Date.now() + 90000;
    const bot = bots[Math.floor(Math.random() * bots.length)];
    checkIn.request({ index: -1, from: bot.state.name }, { target: peerId, timeoutMs: 5000 }).then(reply => {
      if (!reply) return;
      bot.activity = `Checked in with ${human.name}`;
      bot.working = Math.max(3, bot.working);
      bot.state.teamTrust = Math.min(100, bot.state.teamTrust + 1);
    }).catch(() => {});
  }
}, 5000);
let sending = false;
setInterval(() => {
  for (const bot of bots) {
    if (bot.working > 0) {
      tick(bot.state, 0.25, false, false, false);
      bot.working -= 0.25;
      continue;
    }
    if (!bot.task) {
      if (bot.state.time >= 1080) nextDay(bot.state);
      bot.task = chooseTask(bot.state, bot.favorites);
      if (!bot.task) { tick(bot.state, 0.25, false, false, false); continue; }
      bot.activity = `Heading to ${bot.task.station.name}`;
    }
    const { station, action } = bot.task;
    const next = routes.get(station.id)![bot.cell];
    if (next === -1) { bot.task = undefined; continue; }
    const waypoint = point(next);
    const dx = waypoint.x - bot.x, dz = waypoint.z - bot.z;
    const distance = Math.hypot(dx, dz);
    tick(bot.state, 0.25, next !== bot.cell, false, false);
    if (next !== bot.cell) {
      const fraction = Math.min(1, bot.speed / distance);
      bot.x += dx * fraction;
      bot.z += dz * fraction;
      if (fraction === 1) bot.cell = next;
    } else {
      if (actionsFor(bot.state, station.id).some(a => a.id === action.id && !a.disabled)) {
        applyAction(bot.state, station.id, action.id);
        bot.earnedCents += workCents[action.id] ?? 0;
        bot.activity = action.label;
        bot.station = station.id;
        bot.working = 4 + Math.random() * 12;
      }
      bot.task = undefined;
    }
  }
  if (!sending) {
    sending = true;
    snapshots.send(bots.map(b => [b.x, b.z])).catch(console.error).finally(() => { sending = false; });
  }
}, 250);
setInterval(() => {
  for (const bot of bots) {
    if (bot.working <= 0 || bot.state.elapsed - bot.lastConversation < 30) continue;
    const partner = bots.find(other => other !== bot && other.working > 0 && other.station === bot.station &&
      other.state.elapsed - other.lastConversation >= 30 && Math.hypot(other.x - bot.x, other.z - bot.z) <= 3);
    if (!partner) continue;
    const interaction = bot.station === 'desk' ? 'Pair reviewing with' : bot.station === 'server' ? 'Coordinating incident response with' : 'Sharing a work update with';
    for (const [speaker, listener] of [[bot, partner], [partner, bot]]) {
      speaker.activity = `${interaction} ${listener.state.name}`;
      speaker.lastConversation = speaker.state.elapsed;
      speaker.state.teamTrust = Math.min(100, speaker.state.teamTrust + 1);
      speaker.state.stress = Math.max(0, speaker.state.stress - 1);
    }
  }
  activities.send(bots.map(b => b.activity)).catch(console.error);
  orgRoles.send(bots.map(b => b.state.role)).catch(console.error);
  const contributions = bots.map(b => b.earnedCents);
  workImpact.send(contributions).catch(console.error);
  bots.forEach((b,i) => recordWork(`bot:${i}`, b.state.role, b.state.day, b.state.completed));
  const leaders = ranked().slice(0, 5).map(([id,c]) => `${candidateName(id)} (${c.points})`);
  standings.send(`${lastPromotion}. Current leaders: ${leaders.join(', ') || 'awaiting completed work'}.`).catch(console.error);
  // Equal-weight company price: each worker contributes the stock effects of
  // their own completed simulation actions, without multiplying them by headcount.
  const workValue = contributions.reduce((sum, cents) => sum + cents, 0) / 100;
  const price = Math.round(100 * (workValue + productionValue + bots.reduce((sum, b) => sum + b.state.stock, 0) / bots.length)) / 100;
  if (price !== marketHistory.at(-1)) {
    marketHistory.push(price);
    if (marketHistory.length > 24) marketHistory.shift();
  }
  market.send([...marketHistory]).catch(console.error);
}, 2000);

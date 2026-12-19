import { describe, expect, it } from 'vitest';
import { COLLEAGUES } from './data';
import { actionsFor, applyAction, loadGame, newGame, nextDay, tick, type GameState } from './simulation';
import { moodOf, openPrs, present, resolvePr, reviewerFor } from './teammates';

const riskyPr = (s: GameState) => s.prs.find(pr => pr.risk === 'risky')!;
const cleanPr = (s: GameState) => s.prs.find(pr => pr.risk === 'clean')!;
const advance = (s: GameState, seconds: number) => {
  const events = [];
  for (let t = 0; t < seconds; t += 0.25) events.push(...tick(s, 0.25, false, false, false));
  return events;
};
/** Close a shift without the day's unrelated interruptions interfering. */
const closeShift = (s: GameState) => { s.event = null; s.eventQueue = []; return nextDay(s); };

describe('pilot customer calendar conflict', () => {
  it('remembers a saved promise and rewards attending the call only once', () => {
    const game = newGame('Pat', 'ic', 'seattle', 'remote');
    const id = game.prs.find(pr => pr.demoOriginDay)!.author;
    applyAction(game, id, `pilot-cover:${id}`);
    const s = loadGame(JSON.stringify(game))!;
    s.time = 840;
    applyAction(s, 'meeting', 'pilot-call');
    applyAction(s, 'meeting', 'pilot-call');
    expect(s.time).toBe(860);
    expect(s.stock).toBe(144);
    expect(s.memory[id][0]).toContain('showed up');
    closeShift(s);
    expect(s.stock).toBe(144);
  });

  it('settles a missed promise at clock-out, but not a candid decline or written update', () => {
    for (const choice of ['pilot-cover', 'pilot-decline', 'pilot-async']) {
      const s = newGame('Pat', 'ic', 'seattle');
      const id = s.prs.find(pr => pr.demoOriginDay)!.author;
      applyAction(s, id, `${choice}:${id}`);
      expect(actionsFor(s, id).some(a => a.id.startsWith('pilot-'))).toBe(false);
      s.time = 841;
      applyAction(s, 'meeting', 'pilot-call');
      const summary = closeShift(s);
      expect(summary.some(e => e.text.includes('pilot renewal slipped'))).toBe(choice === 'pilot-cover');
      expect(s.stock).toBe(choice === 'pilot-cover' ? 141.6 : 142.8);
    }
  });
});

describe('teammates with memory and consequences', () => {
  it('opens a review queue every shift with at least one change worth reading', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    expect(s.prs).toHaveLength(3);
    expect(s.prs.some(pr => pr.risk === 'risky')).toBe(true);
    expect(s.prs.every(pr => present(s).some(c => c.id === pr.author && !c.manager))).toBe(true);
    expect(new Set(s.prs.map(pr => pr.id)).size).toBe(3);
    const tomorrow = newGame('Cog', 'ic', 'seattle');
    closeShift(tomorrow);
    expect(tomorrow.prs.map(pr => pr.key)).not.toEqual(s.prs.map(pr => pr.key));
  });

  it('keeps the queue valid and varied across a long career', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    const seen = new Set<string>();
    for (let day = 0; day < 20; day++) {
      expect(s.prs).toHaveLength(3);
      expect(s.prs.some(pr => pr.risk === 'risky')).toBe(true);
      expect(new Set(s.prs.map(pr => pr.title)).size).toBe(3);
      expect(new Set(s.prs.map(pr => pr.key)).size).toBe(3);
      s.prs.forEach(pr => seen.add(pr.title));
      s.standup = 'done';
      for (const pr of s.prs) resolvePr(s, pr.id, 'review');
      closeShift(s);
    }
    expect(seen.size).toBeGreaterThan(6); // The pool actually rotates.
    expect(s.departed).toEqual([]); // Reading everyone's code keeps the team together.
  });

  it('rewards reading a risky review and pages you for waving one through', () => {
    const careful = newGame('Cog', 'ic', 'seattle');
    const risky = riskyPr(careful);
    const before = careful.relationships[risky.author];
    const outcome = resolvePr(careful, risky.id, 'review');
    expect(outcome.tone).toBe('good');
    expect(careful.relationships[risky.author]).toBeGreaterThan(before + 10);
    expect(careful.favors[risky.author]).toBe(1);
    expect(careful.memory[risky.author][0]).toContain(risky.key);
    expect(careful.pendingIncident).toBe(0);
    expect(advance(careful, 120).some(e => e.text.includes('paging'))).toBe(false);

    const hasty = newGame('Cog', 'ic', 'seattle');
    const same = riskyPr(hasty);
    expect(resolvePr(hasty, same.id, 'approve').tone).toBe('bad');
    expect(hasty.relationships[same.author]).toBeLessThan(before);
    expect(hasty.pendingIncident).toBeGreaterThan(0);
    const paged = advance(hasty, 70);
    expect(paged.some(e => e.text.includes(same.key))).toBe(true);
    expect(hasty.incident).toBe('active');

    // While production is already burning, the page waits rather than being lost.
    const busy = newGame('Cog', 'ic', 'seattle');
    resolvePr(busy, riskyPr(busy).id, 'approve');
    applyAction(busy, 'server', 'incident-start');
    advance(busy, 70);
    expect(busy.pendingIncident).toBeGreaterThan(0);
    applyAction(busy, 'server', 'diagnose'); applyAction(busy, 'server', 'recover');
    busy.incident = 'stable';
    expect(advance(busy, 70).some(e => e.text.includes('approval log'))).toBe(true);
  });

  it('treats a nitpick block as the social cost it is, and refuses the same review twice', () => {
    const s = newGame('Cog', 'ic', 'london');
    const clean = cleanPr(s);
    const spirit = s.teamSpirit;
    resolvePr(s, clean.id, 'block');
    expect(s.relationships[clean.author]).toBeLessThan(40);
    expect(s.teamSpirit).toBeLessThan(spirit);
    expect(s.prs.find(pr => pr.id === clean.id)?.status).toBe('blocked');
    expect(resolvePr(s, clean.id, 'review').tone).toBe('info');
    expect(openPrs(s)).toHaveLength(2);
  });

  it('charges reputation and heat when nobody will review your own branch', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    for (const colleague of COLLEAGUES) s.relationships[colleague.id] = 20;
    expect(reviewerFor(s)).toBeNull();
    applyAction(s, 'desk', 'review-patch');
    const before = { reputation: s.reputation, heat: s.heat };
    const outcome = applyAction(s, 'desk', 'ship');
    expect(outcome.text).toContain('approved your own merge');
    expect(s.reputation).toBe(before.reputation + 18 - 6);
    expect(s.heat).toBe(before.heat + 12 - 8); // Self-approval heat, minus the credit for shipping.

    // Reading somebody's code this morning buys you an approval this afternoon.
    const earned = newGame('Cog', 'ic', 'seattle');
    for (const colleague of COLLEAGUES) earned.relationships[colleague.id] = 25;
    const pr = riskyPr(earned);
    resolvePr(earned, pr.id, 'review');
    expect(reviewerFor(earned)).toBe(pr.author);
  });

  it('spreads bad behaviour to everyone who heard about it', () => {
    const s = newGame('Cog', 'middle', 'seattle');
    const peers = present(s).filter(c => c.id !== 'alex');
    applyAction(s, 'alex', 'steal:alex');
    expect(s.relationships.alex).toBe(15);
    expect(s.memory.alex[0]).toContain('presented their work as yours');
    for (const peer of peers) {
      expect(s.relationships[peer.id]).toBeLessThan(50);
      expect(s.memory[peer.id][0]).toContain('Heard how you treated');
    }
    expect(s.heat).toBeGreaterThan(0);
  });

  it('lets a specific apology clear exactly one specific grudge', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'alex', 'smirk:alex');
    s.elapsed += 300;
    applyAction(s, 'alex', 'escalate:alex');
    expect(s.memory.alex).toHaveLength(2);
    const damaged = s.relationships.alex;
    const outcome = applyAction(s, 'alex', 'apologize:alex');
    expect(outcome.text).toContain('did not explain why it was reasonable');
    expect(s.memory.alex).toHaveLength(1);
    expect(s.relationships.alex).toBe(damaged + 9);
  });

  it('repairs a past smirk without apologising for the helpful review that followed it', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    const pr = riskyPr(s), id = pr.author;
    applyAction(s, id, `smirk:${id}`);
    resolvePr(s, pr.id, 'review');
    const helpful = s.memory[id][0];
    for (const raw of [JSON.stringify(s), JSON.stringify({ ...s, grievances: undefined })]) {
      const resumed = loadGame(raw)!;
      expect(applyAction(resumed, id, `apologize:${id}`).text).toContain('The smirk');
      expect(resumed.memory[id]).toEqual([helpful]);
      expect(actionsFor(resumed, id).find(a => a.id === `apologize:${id}`)?.disabled).toBe(true);
    }
  });

  it('turns looking after someone into help you are allowed to ask for', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'agent-console');
    s.agent!.slop = 60;
    expect(applyAction(s, 'sam', 'help:sam').tone).toBe('bad'); // Not earned yet.
    expect(s.agent!.slop).toBe(60);

    s.elapsed += 300;
    applyAction(s, 'sam', 'cover:sam');
    expect(s.favors.sam).toBe(2);
    expect(s.relationships.sam).toBeGreaterThan(60);
    s.elapsed += 300;
    expect(applyAction(s, 'sam', 'help:sam').tone).toBe('good');
    expect(s.favors.sam).toBe(1);
    expect(s.agent!.slop).toBeLessThan(60);
  });

  it('makes pairing a real alternative to accepting another agent turn', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'agent-console');
    s.agent!.slop = 50; s.agent!.progress = 40;
    applyAction(s, 'alex', 'pair:alex');
    expect(s.agent!.slop).toBe(32);
    expect(s.agent!.progress).toBe(52);
    expect(s.relationships.alex).toBe(64);
    expect(s.time).toBeGreaterThan(9 * 60);
  });

  it('lets a mistreated teammate resign, and leaves you their work for good', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.relationships.alex = 10;
    s.memory.alex = ['You made your problem their action item, in front of the whole room.'];
    s.standup = 'done'; s.prs = [];
    closeShift(s);
    expect(s.departed).not.toContain('alex');
    expect(s.resignWatch.alex).toBe(1);

    s.relationships.alex = 10;
    s.memory.alex = ['You made your problem their action item, in front of the whole room.'];
    s.standup = 'done'; s.prs = [];
    const consequences = closeShift(s);
    expect(consequences.some(e => e.text.includes('resigned'))).toBe(true);
    expect(s.departed).toContain('alex');
    expect(s.inheritedWork).toBe(1);
    expect(present(s).some(c => c.id === 'alex')).toBe(false);
    expect(actionsFor(s, 'alex').every(a => a.disabled)).toBe(true);
    expect(s.prs.every(pr => pr.author !== 'alex')).toBe(true);

    // Inherited work is permanent: less personal time every morning, and a faster drain.
    expect(s.freeTime).toBe(105);
    const carrying = newGame('Cog', 'ic', 'seattle');
    const rested = newGame('Cog', 'ic', 'seattle');
    carrying.inheritedWork = 1;
    advance(carrying, 30); advance(rested, 30);
    expect(carrying.energy).toBeLessThan(rested.energy);
  });

  it('does not let ambient low morale push anyone out on its own', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    for (const colleague of COLLEAGUES) s.relationships[colleague.id] = 5;
    s.standup = 'done'; s.prs = [];
    closeShift(s);
    s.standup = 'done'; s.prs = [];
    closeShift(s);
    expect(s.departed).toEqual([]);
    expect(s.inheritedWork).toBe(0);
  });

  it('bills you at clock-out for the reviews you never opened', () => {
    const ignored = newGame('Cog', 'ic', 'seattle');
    const cleared = newGame('Cog', 'ic', 'seattle');
    ignored.standup = 'done'; cleared.standup = 'done';
    const authors = ignored.prs.map(pr => pr.author);
    for (const pr of cleared.prs) resolvePr(cleared, pr.id, 'review');
    const consequences = closeShift(ignored);
    closeShift(cleared);
    expect(consequences.some(e => e.text.includes('left open overnight'))).toBe(true);
    expect(ignored.teamSpirit).toBeLessThan(cleared.teamSpirit);
    expect(ignored.lastDayScore).toBeLessThan(cleared.lastDayScore);
    for (const author of authors) expect(ignored.memory[author].some(note => note.includes('waited the whole day'))).toBe(true);
  });

  it('gives every colleague a readable mood and keeps the damaged ones honest', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    for (const colleague of COLLEAGUES) {
      expect(['focused', 'blocked', 'burned out', 'energised', 'guarded', 'done with this']).toContain(moodOf(s, colleague.id));
    }
    s.relationships.jules = 10;
    expect(moodOf(s, 'jules')).toBe('done with this');
    s.relationships.jules = 30;
    expect(moodOf(s, 'jules')).toBe('guarded');
  });

  it('persists the social layer and rejects malformed social state', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'alex', 'credit:alex');
    resolvePr(s, riskyPr(s).id, 'review');
    s.departed.push('nia');
    const resumed = loadGame(JSON.stringify(s))!;
    expect(resumed.memory.alex).toEqual(s.memory.alex);
    expect(resumed.favors).toEqual(s.favors);
    expect(resumed.departed).toEqual(['nia']);
    expect(resumed.prs.map(pr => pr.status)).toEqual(s.prs.map(pr => pr.status));

    for (const invalid of [
      { prs: 'nope' },
      { prs: [{ ...s.prs[0], status: 'merged' }] },
      { prs: [{ ...s.prs[0], risk: 'medium' }] },
      { prs: [{ ...s.prs[0], lines: 'lots' }] },
      { memory: { alex: 'a note' } },
      { memory: { alex: ['a', 'b', 'c', 'd', 'e'] } },
      { favors: { alex: -3 } },
      { departed: ['nobody'] },
      { approver: 'the-ceo' },
      { standup: 'maybe' },
    ]) {
      expect(loadGame(JSON.stringify({ ...s, ...invalid }))).toBeNull();
    }
  });
});

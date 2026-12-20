import { describe, expect, it } from 'vitest';
import { COLLEAGUES } from './data';
import { OFFICE_EVENTS, activeEvent, eventById, newEventQueue, resolveEvent, standupOpen, STANDUP_DEADLINE } from './office';
import { actionsFor, applyAction, loadGame, newGame, nextDay, tick, type GameState } from './simulation';
import { demoHandoff, moodOf, present, resolvePr } from './teammates';

const advance = (s: GameState, seconds: number) => {
  const events = [];
  for (let t = 0; t < seconds; t += 0.25) events.push(...tick(s, 0.25, false, false, false));
  return events;
};
const available = (s: GameState, station: string, id: string) =>
  !actionsFor(s, station).find(a => a.id === id)?.disabled;

describe('the parts of a day that are not on the roadmap', () => {
  it('queues two workplace-appropriate interruptions per shift and fires them on the clock', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    expect(s.eventQueue).toHaveLength(2);
    expect(s.eventQueue.every(id => ['any', 'office'].includes(eventById(id)!.where))).toBe(true);
    expect(s.event).toBeNull();

    const announced = advance(s, 80);
    expect(s.event).not.toBeNull();
    expect(announced.some(e => e.text.includes('Press G'))).toBe(true);
    expect(s.eventQueue).toHaveLength(1);
    // One at a time: the next one waits until this one is dealt with.
    advance(s, 200);
    expect(s.eventQueue).toHaveLength(1);
  });

  it('never offers an office-only event to someone working from home', () => {
    const home = newGame('Cog', 'ic', 'seattle', 'remote');
    expect(home.eventQueue.every(id => ['any', 'home'].includes(eventById(id)!.where))).toBe(true);
    for (let day = 1; day <= 12; day++) {
      for (const id of newEventQueue(day, 'home')) expect(eventById(id)!.where).not.toBe('office');
      for (const id of newEventQueue(day, 'office')) expect(eventById(id)!.where).not.toBe('home');
    }
  });

  it('applies an interruption’s consequences once and will not replay it', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.event = 'coffee-machine';
    const before = { energy: s.energy, time: s.time, spirit: s.teamSpirit };
    const outcome = resolveEvent(s, 'coffee-fix');
    expect(outcome.tone).toBe('good');
    expect(s.energy).toBeGreaterThan(before.energy);
    expect(s.teamSpirit).toBeGreaterThan(before.spirit);
    expect(s.time).toBe(before.time + 14);
    expect(s.event).toBeNull();
    expect(s.eventsSeen).toContain('coffee-machine');
    const settled = { ...s };
    expect(resolveEvent(s, 'coffee-fix').tone).toBe('info');
    expect(s.energy).toBe(settled.energy);
    expect(activeEvent(s)).toBeNull();
  });

  it('lets an interruption change how a teammate sees you', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.event = 'intern';
    resolveEvent(s, 'intern-rtfm');
    expect(s.relationships.nia).toBeLessThan(40);
    expect(s.memory.nia[0]).toContain('read the code');
    for (const peer of present(s).filter(c => c.id !== 'nia')) expect(s.relationships[peer.id]).toBeLessThan(50);

    const kind = newGame('Cog', 'ic', 'seattle');
    kind.event = 'intern';
    resolveEvent(kind, 'intern-pair');
    expect(kind.relationships.nia).toBe(72); // +2 from the team-wide trust bump, +20 for the conversation.
    expect(kind.time).toBe(9 * 60 + 22);
  });

  it('keeps every authored interruption playable and self-consistent', () => {
    expect(new Set(OFFICE_EVENTS.map(e => e.id)).size).toBe(OFFICE_EVENTS.length);
    for (const event of OFFICE_EVENTS) {
      expect(event.options.length).toBeGreaterThanOrEqual(2);
      expect(new Set(event.options.map(o => o.id)).size).toBe(event.options.length);
      for (const option of event.options) {
        expect(option.result.length).toBeGreaterThan(20);
        if (option.remember) expect(COLLEAGUES.some(c => c.id === option.remember!.id)).toBe(true);
        const s = newGame('Cog', 'ic', 'seattle');
        s.event = event.id;
        expect(resolveEvent(s, option.id).text).toBe(option.result);
        expect(s.event).toBeNull();
      }
    }
  });
});

describe('standup, every morning, forever', () => {
  it('completes the morning story and buys goodwill for naming a real blocker', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    expect(standupOpen(s)).toBe(true);
    const trust = s.teamTrust, spirit = s.teamSpirit;
    const outcome = applyAction(s, 'standup', 'standup-blockers');
    expect(outcome.tone).toBe('good');
    expect(s.standup).toBe('done');
    expect(s.completed).toContain('standup');
    expect(s.teamTrust).toBeGreaterThan(trust);
    expect(s.teamSpirit).toBeGreaterThan(spirit);
    expect(s.time).toBe(9 * 60 + 15);
    expect(available(s, 'standup', 'standup-green')).toBe(false);
  });

  it('punishes “no blockers” exactly when there is a blocker', () => {
    const honest = newGame('Cog', 'ic', 'seattle');
    expect(actionsFor(honest, 'standup').find(a => a.id === 'standup-green')?.tag).toBe('+2 HEAT');
    expect(applyAction(honest, 'standup', 'standup-green').tone).toBe('info');
    expect(honest.heat).toBe(2);
    expect(honest.memory.morgan).toBeUndefined();

    const hiding = newGame('Cog', 'ic', 'seattle');
    applyAction(hiding, 'desk', 'agent-console');
    hiding.agent!.slop = 70;
    expect(actionsFor(hiding, 'standup').find(a => a.id === 'standup-green')?.tag).toBe('+10 HEAT');
    const outcome = applyAction(hiding, 'standup', 'standup-green');
    expect(outcome.tone).toBe('bad');
    expect(hiding.heat).toBe(10);
    expect(hiding.memory.morgan[0]).toContain('no blockers');
    expect(hiding.completed).toContain('standup');
  });

  it('closes the window at 10:30 and charges for the miss at clock-out', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.time = STANDUP_DEADLINE - 1;
    const missed = advance(s, 5);
    expect(missed.some(e => e.text.includes('past 10:30'))).toBe(true);
    expect(available(s, 'standup', 'standup-blockers')).toBe(false);
    expect(available(s, 'standup', 'standup-late')).toBe(true);
    expect(applyAction(s, 'standup', 'standup-late').tone).toBe('bad');
    expect(s.standup).toBe('missed');
    expect(s.completed).not.toContain('standup');

    s.prs = []; s.event = null; s.eventQueue = [];
    const spirit = s.teamSpirit, trust = s.teamTrust;
    const consequences = nextDay(s);
    expect(consequences.some(e => e.text.includes('never showed up to standup'))).toBe(true);
    expect(s.teamSpirit).toBeLessThan(spirit + 7); // Office day would otherwise have added +7.
    expect(s.teamTrust).toBeLessThan(trust + 5);
    expect(s.standup).toBe('pending'); // A fresh window tomorrow.
  });

  it('lets you spend your turn on somebody else’s blocker', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.teamSpirit = 30;
    const struggling = present(s).find(c => !c.manager && moodOf(s, c.id) === 'blocked');
    expect(available(s, 'standup', 'standup-unblock')).toBe(!!struggling);
    if (!struggling) return;
    applyAction(s, 'standup', 'standup-unblock');
    expect(s.relationships[struggling.id]).toBeGreaterThan(60);
    expect(s.memory[struggling.id][0]).toContain('raised their blocker');
    expect(s.completed).toContain('standup');
  });

  it('charges nine minutes of everyone’s morning for a rambling update', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    const spirit = s.teamSpirit;
    expect(applyAction(s, 'standup', 'standup-ramble').tone).toBe('bad');
    expect(s.teamSpirit).toBeLessThan(spirit);
    expect(s.time).toBe(9 * 60 + 26);
    expect(s.completed).toContain('standup');
  });
});

describe('the small rituals that are most of the job', () => {
  it('lets the rubber duck take unreviewed code off the branch', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'agent-console');
    s.agent!.slop = 40;
    const stress = s.stress;
    const outcome = applyAction(s, 'desk', 'rubber-duck');
    expect(outcome.text).toContain('delete sixty lines');
    expect(s.agent!.slop).toBe(32);
    expect(s.stress).toBeLessThan(stress);
    expect(available(s, 'desk', 'rubber-duck')).toBe(false);
    s.elapsed += 100;
    expect(available(s, 'desk', 'rubber-duck')).toBe(true);
  });

  it('pays for the runbook nobody asked for, once per shift', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    const before = { reputation: s.reputation, trust: s.teamTrust, heat: s.heat };
    applyAction(s, 'desk', 'write-runbook');
    expect(s.reputation).toBe(before.reputation + 5);
    expect(s.teamTrust).toBe(before.trust + 5);
    expect(s.heat).toBe(Math.max(0, before.heat - 4));
    expect(available(s, 'desk', 'write-runbook')).toBe(false);
    const snapshot = structuredClone(s);
    applyAction(s, 'desk', 'write-runbook');
    expect(s.reputation).toBe(snapshot.reputation);
  });

  it('makes a broken standup commitment cost more than saying nothing', () => {
    const quiet = newGame('Cog', 'ic', 'seattle');
    const promised = newGame('Cog', 'ic', 'seattle');
    applyAction(quiet, 'standup', 'standup-blockers');
    applyAction(promised, 'standup', 'standup-review');
    expect(promised.prs[0].promised).toBe(true);
    const author = promised.prs[0].author;
    for (const s of [quiet, promised]) { s.event = null; s.eventQueue = []; }
    const consequences = nextDay(promised);
    nextDay(quiet);
    expect(consequences.some(e => e.text.includes('broken commitment'))).toBe(true);
    expect(promised.relationships[author]).toBeLessThan(quiet.relationships[author]);
    expect(promised.teamTrust).toBeLessThan(quiet.teamTrust);
  });

  it('keeps a saved standup promise when the named review finishes by noon, even with other PRs open', () => {
    const original = newGame('Cog', 'ic', 'seattle');
    applyAction(original, 'standup', 'standup-review');
    const s = loadGame(JSON.stringify(original))!;
    s.time = 12 * 60 - 11;
    const [pledge] = s.prs;
    expect(resolvePr(s, pledge.id, 'review').text).toContain('actually did');
    expect(s.memory[pledge.author].join(' ')).toContain('by lunch');
    expect(nextDay(s).some(event => event.text.includes('broken commitment'))).toBe(false);
  });

  it('counts the time spent reading against the lunch deadline', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'standup', 'standup-review');
    s.time = 12 * 60 - 10;
    expect(resolvePr(s, s.prs[0].id, 'review').text).toContain('lunch came and went');
  });

  it('keeps the same blocker across shifts until the owner can rehearse', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    const blocker = s.prs[0];
    resolvePr(s, blocker.id, 'block');
    expect(demoHandoff(s)).toContain('reopens for review next shift');
    nextDay(s);
    expect(demoHandoff(s)).toContain('Unblock them by 14:30');
    expect(s.prs[0]).toMatchObject({ id: blocker.id, author: blocker.author, status: 'open', demoOriginDay: 1 });
    s.time = 14 * 60 + 19;
    resolvePr(s, blocker.id, 'review');
    expect(demoHandoff(loadGame(JSON.stringify(s))!)).toContain('30 work minutes');
    s.time = 15 * 60;
    expect(demoHandoff(s)).toContain('gave the 15:00 demo');
    nextDay(s);
    expect(s.prs[0].demoOriginDay).toBe(3);
  });

  it('books the next morning when the review leaves too little rehearsal time', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.time = 14 * 60 + 20;
    resolvePr(s, s.prs[0].id, 'review');
    expect(demoHandoff(s)).toContain('Make-up demo');
    expect(nextDay(s).some(event => event.text.includes('make-up slot'))).toBe(true);
  });

  it('charges you tomorrow for opening a window instead of sending a sick colleague home', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.event = 'cough';
    resolveEvent(s, 'cough-nothing');
    expect(s.flags).toContain('exposed');
    s.prs = []; s.standup = 'done'; s.eventQueue = [];
    const consequences = nextDay(s);
    expect(consequences.some(e => e.text.includes('whatever your colleague had'))).toBe(true);
    expect(s.energy).toBeLessThan(90 - 14 + 1);
    expect(s.flags).not.toContain('exposed'); // Charged once, then cleared.
  });

  it('turns a named salary band into a cheaper exit from the lounge', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.reputation = 55;
    expect(available(s, 'rooftop', 'jump')).toBe(false);
    s.event = 'recruiter';
    resolveEvent(s, 'recruiter-reply');
    expect(s.flags).toContain('warm-offer');
    expect(available(s, 'rooftop', 'jump')).toBe(true);
  });

  it('persists the day’s interruptions and rejects unknown ones', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    advance(s, 80);
    const resumed = loadGame(JSON.stringify(s))!;
    expect(resumed.event).toBe(s.event);
    expect(resumed.eventQueue).toEqual(s.eventQueue);
    expect(resumed.standup).toBe('pending');
    for (const invalid of [{ event: 'a-nice-surprise' }, { eventQueue: ['cake', 'not-a-thing'] }, { eventQueue: 'cake' }, { eventsSeen: [7] }]) {
      expect(loadGame(JSON.stringify({ ...s, ...invalid }))).toBeNull();
    }
  });
});

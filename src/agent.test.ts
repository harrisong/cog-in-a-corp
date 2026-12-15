import { describe, expect, it } from 'vitest';
import { AGENT_TICKETS, advanceAgent, agentVerdict, newAgentSession, reviewBranch, ticketForDay, validAgentSave } from './agent';
import { actionsFor, applyAction, dailyScore, loadGame, newGame, nextDay } from './simulation';

const press = (s: ReturnType<typeof newGame>, times = 1, choice: Parameters<typeof advanceAgent>[1] = 'continue') => {
  for (let i = 0; i < times && s.agent?.status === 'running'; i++) advanceAgent(s, choice);
  return s.agent!;
};
function vibeToReady(s: ReturnType<typeof newGame>, choice: Parameters<typeof advanceAgent>[1] = 'continue') {
  for (let i = 0; i < 80 && s.agent!.status === 'running'; i++) advanceAgent(s, choice);
  return s.agent!;
}

describe('supervising a coding agent', () => {
  it('finishes the ticket from repeated Enter presses alone, at a cost in time and energy', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'agent-console');
    const session = s.agent!;
    expect(session.ticket).toBe(ticketForDay(1).id);
    expect(session.status).toBe('running');
    const time = s.time, energy = s.energy;
    const ready = vibeToReady(s);
    expect(ready.status).toBe('ready');
    expect(ready.progress).toBe(100);
    expect(ready.turn).toBeGreaterThan(4);
    expect(ready.turn).toBeLessThan(40);
    expect(ready.tokens).toBeGreaterThan(0);
    expect(s.time).toBeGreaterThan(time);
    expect(s.energy).toBeLessThan(energy);
    // Further presses after the branch is pushed do nothing.
    expect(advanceAgent(s, 'continue')).toEqual([]);
    expect(s.agent!.turn).toBe(ready.turn);
  });

  it('turns blind auto-accepting into unreviewable code and careful supervision into a clean diff', () => {
    const vibed = newGame('Cog', 'ic', 'seattle');
    applyAction(vibed, 'desk', 'agent-console');
    const sloppy = vibeToReady(vibed);
    expect(sloppy.slop).toBeGreaterThan(30);
    expect(sloppy.accepts).toBeGreaterThan(sloppy.reviews);

    const careful = newGame('Cog', 'ic', 'seattle');
    applyAction(careful, 'desk', 'agent-console');
    for (let i = 0; i < 80 && careful.agent!.status === 'running'; i++) {
      advanceAgent(careful, careful.agent!.pending || i % 2 ? 'review' : 'continue');
    }
    expect(careful.agent!.status).toBe('ready');
    expect(careful.agent!.slop).toBeLessThan(sloppy.slop);
    expect(careful.agent!.reviews).toBeGreaterThan(0);
    expect(careful.energy).toBeLessThan(vibed.energy);
  });

  it('keeps context rot recoverable by compacting instead of pressing on', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.agent = newAgentSession(1);
    s.agent.context = 90;
    advanceAgent(s, 'steer');
    expect(s.agent.context).toBe(60);
    s.agent.context = 95;
    s.agent.pending = 'rot';
    advanceAgent(s, 'steer');
    expect(s.agent.context).toBe(18);
    expect(s.agent.pending).toBeNull();
  });

  it('rejects a choice the pending decision does not offer and falls back to accepting', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.agent = newAgentSession(1);
    s.agent.pending = 'scope';
    const slop = s.agent.slop;
    advanceAgent(s, 'handoff'); // The scope decision has no hand-off option.
    expect(s.agent.slop).toBe(slop + 15);
    expect(s.agent.accepts).toBe(1);
    expect(s.agent.handoffs).toBe(0);
  });

  it('pays for a reviewable merge and lets an unreviewed one take down checkout', () => {
    const clean = newGame('Cog', 'ic', 'seattle');
    clean.agent = { ...newAgentSession(1), progress: 100, slop: 10, status: 'ready' };
    const outcome = applyAction(clean, 'desk', 'agent-ship');
    expect(clean.completed).toContain('ship');
    expect(clean.reputation).toBe(54);
    expect(clean.credits).toBe(45);
    expect(clean.agent!.status).toBe('shipped');
    expect(clean.agentShipped).toBe(1);
    expect(outcome.tone).toBe('good');
    expect(actionsFor(clean, 'desk').find(a => a.id === 'agent-ship')?.disabled).toBe(true);

    const broken = newGame('Cog', 'ic', 'seattle');
    broken.agent = { ...newAgentSession(1), progress: 100, slop: 95, status: 'ready' };
    const bad = applyAction(broken, 'desk', 'agent-ship');
    expect(bad.tone).toBe('bad');
    expect(broken.completed).not.toContain('ship');
    expect(broken.incident).toBe('active');
    expect(broken.heat).toBe(22);
    expect(dailyScore(broken)).toBeLessThan(dailyScore(clean));
  });

  it('offers a last exit: reading the pushed branch before merging it', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'agent-console');
    const session = vibeToReady(s);
    const slop = session.slop, time = s.time;
    expect(agentVerdict(session).tier).not.toBe('clean');
    for (let i = 0; i < 6; i++) reviewBranch(s);
    expect(session.slop).toBeLessThan(slop);
    expect(session.slop).toBe(Math.max(0, slop - 18 * 6));
    expect(s.time).toBe(time + 48);
    expect(agentVerdict(session).tier).toBe('clean');
    expect(session.status).toBe('ready');
    applyAction(s, 'desk', 'agent-ship');
    expect(s.completed).toContain('ship');
    expect(reviewBranch(s)).toEqual([]); // Nothing left to review once it is merged.
  });

  it('pays less for agent work when the team does not trust you', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    s.teamTrust = 30;
    s.agent = { ...newAgentSession(1), progress: 100, slop: 5, status: 'ready' };
    expect(agentVerdict(s.agent, true).reputation).toBe(12);
    applyAction(s, 'desk', 'agent-ship');
    expect(s.reputation).toBe(48);
  });

  it('gives every shift a new ticket and never two sessions in one day', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'agent-console');
    const first = s.agent!.ticket;
    applyAction(s, 'desk', 'agent-console');
    expect(s.agent!.ticket).toBe(first);
    expect(s.agent!.turn).toBe(0);
    press(s, 3);
    nextDay(s);
    expect(s.agent).toBeNull();
    applyAction(s, 'desk', 'agent-console');
    expect(s.agent!.ticket).toBe(ticketForDay(2).id);
    expect(s.agent!.ticket).not.toBe(first);
    expect(AGENT_TICKETS.map(t => t.id)).toContain(s.agent!.ticket);
  });

  it('persists a session across a reload and rejects a tampered one', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'agent-console');
    press(s, 5);
    const resumed = loadGame(JSON.stringify(s));
    expect(resumed?.agent).toEqual(s.agent);
    expect(loadGame(JSON.stringify({ ...s, agent: undefined }))?.agent).toBeNull();
    for (const invalid of [
      { ticket: 'not-a-ticket' }, { ticket: '__proto__' }, { progress: 140 }, { progress: null },
      { slop: -4 }, { turn: 1.5 }, { tokens: -1 }, { status: 'merged' }, { pending: 'nope' },
      { pending: '__proto__' }, { log: 'transcript' }, { log: [{ kind: 'you' }] },
      { log: [{ kind: 'exec', text: 'rm -rf' }] },
    ]) {
      expect(loadGame(JSON.stringify({ ...s, agent: { ...s.agent, ...invalid } }))).toBeNull();
    }
    expect(validAgentSave({ ...s.agent, log: Array.from({ length: 61 }, () => ({ kind: 'agent', text: 'x' })) })).toBe(false);
    expect(validAgentSave(null)).toBe(true);
    expect(validAgentSave([])).toBe(false);
  });

  it('still allows the hand-written path to ship the day’s patch', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'agent-console');
    vibeToReady(s, 'handoff');
    expect(s.agent!.slop).toBe(0);
    expect(s.agent!.handoffs).toBeGreaterThan(2);
    expect(agentVerdict(s.agent!).tier).toBe('clean');
    applyAction(s, 'desk', 'review-patch');
    applyAction(s, 'desk', 'ship');
    expect(s.completed).toContain('ship');
  });
});

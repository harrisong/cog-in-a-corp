import { describe, expect, it } from 'vitest';
import { actionsFor, applyAction, loadGame, newGame, nextDay, tick } from './simulation';

function advance(s: ReturnType<typeof newGame>, seconds: number, moving = false, sprinting = false, watched = false) {
  const events = [];
  for (let t = 0; t < seconds; t += 0.25) events.push(...tick(s, 0.25, moving, sprinting, watched));
  return events;
}

describe('consequential office systems', () => {
  it('requires reviewed code to ship, rewards it once, and changes stock', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'desk', 'ship');
    expect(s.completed).not.toContain('ship');
    applyAction(s, 'desk', 'review-patch');
    applyAction(s, 'desk', 'ship');
    expect(s.completed).toContain('ship');
    expect(s.stock).toBe(146.5);
    expect(s.reputation).toBe(54);
    applyAction(s, 'desk', 'ship');
    expect(s.reputation).toBe(54);
    expect(s.credits).toBe(40);
  });

  it('supports the whole six-quest IC shift without a forced sequence', () => {
    const s = newGame('Cog', 'ic', 'hongkong');
    applyAction(s, 'cafe', 'clan-noodle');
    applyAction(s, 'meeting', 'meeting-evidence');
    applyAction(s, 'pod', 'hide');
    advance(s, 10);
    applyAction(s, 'pod', 'hide');
    applyAction(s, 'server', 'incident-start');
    applyAction(s, 'server', 'diagnose');
    applyAction(s, 'server', 'recover');
    applyAction(s, 'desk', 'review-patch');
    applyAction(s, 'desk', 'ship');
    applyAction(s, 'executive', 'review-self');
    expect(new Set(s.completed).size).toBe(6);
    expect(s.reputation).toBe(91);
    expect(s.clan).toBe('Builders');
  });

  it('demands incident diagnosis, penalizes bad guesses, and allows retry after timeout', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'server', 'incident-start');
    applyAction(s, 'server', 'recover');
    expect(s.incident).toBe('active');
    applyAction(s, 'server', 'reboot');
    expect(s.incidentRemaining).toBe(125);
    const events = advance(s, 126);
    expect(events.some(e => e.text.includes('response team'))).toBe(true);
    expect(s.incident).toBe('stable');
    applyAction(s, 'server', 'incident-start');
    applyAction(s, 'server', 'diagnose');
    applyAction(s, 'server', 'recover');
    expect(s.incident).toBe('resolved');
    expect(s.completed).toContain('hero');
  });

  it('never buys incident time by restarting in the final seconds', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'server', 'incident-start');
    s.incidentRemaining = 14;
    expect(applyAction(s, 'server', 'reboot').text).toContain('10 seconds remain');
    tick(s, 0.25, false, false, false);
    applyAction(s, 'server', 'reboot');
    expect(s.incidentRemaining).toBe(9.75);
  });

  it('breaks cover on movement and only awards sustained hiding', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    applyAction(s, 'pod', 'hide'); advance(s, 5);
    advance(s, 1, true);
    expect(s.hidden).toBe(false);
    expect(s.completed).not.toContain('hide');
    applyAction(s, 'pod', 'hide'); advance(s, 10);
    expect(s.completed).toContain('hide');
    expect(s.hiddenTime).toBeGreaterThanOrEqual(10);
  });

  it('escalates visible sprinting into a recoverable PIP with feedback cooldowns', () => {
    const s = newGame('Cog', 'ic', 'seattle');
    const events = advance(s, 36, true, true, true);
    expect(events.some(e => e.text.includes('started a PIP'))).toBe(true);
    expect(s.pip).toBeGreaterThan(170);
    applyAction(s, 'desk', 'pip-work');
    applyAction(s, 'desk', 'pip-work');
    expect(s.pipWork).toBe(1);
    advance(s, 20); applyAction(s, 'desk', 'pip-work');
    advance(s, 20); applyAction(s, 'desk', 'pip-work');
    expect(s.pip).toBe(0);
    expect(s.pipWork).toBe(3);
    expect(s.flags).toContain('pip-complete');
  });

  it('gates management powers and preserves promotion after calibration', () => {
    const ic = newGame('Cog', 'ic', 'seattle');
    applyAction(ic, 'executive', 'layoff');
    expect(ic.reports.alex).toBeUndefined();
    const manager = newGame('Cog', 'middle', 'seattle');
    applyAction(manager, 'executive', 'review-team');
    applyAction(manager, 'executive', 'promote');
    expect(manager.reports.alex).toBe('promoted');
    expect(manager.relationships.alex).toBe(95);
    applyAction(manager, 'executive', 'layoff');
    expect(manager.reports.alex).toBe('promoted');
    expect(actionsFor(manager, 'executive').find(a => a.id === 'raise')?.disabled).toBe(true);
  });

  it('trades fictional misconduct profits for audit heat and reputation', () => {
    const s = newGame('Cog', 'ceo', 'london');
    applyAction(s, 'rooftop', 'leak');
    expect(s.credits).toBe(120);
    expect(s.heat).toBe(45);
    expect(s.reputation).toBe(11);
    applyAction(s, 'server', 'mine'); advance(s, 5);
    expect(s.credits).toBeGreaterThan(122);
    expect(s.heat).toBeGreaterThan(58);
    applyAction(s, 'server', 'mine');
    expect(s.mining).toBe(false);
  });

  it('stores manager-assigned scores and makes unsupported ratings damage trust', () => {
    const s = newGame('Cog', 'senior', 'seattle');
    applyAction(s, 'executive', 'review-team', { alex: 1, sam: 2, jules: 5 });
    expect(s.reviewScores).toEqual({ alex: 1, sam: 2, jules: 5 });
    expect(s.relationships.alex).toBeLessThan(50);
    expect(s.reputation).toBeLessThan(36);
    expect(s.completed).toContain('review');
  });

  it('makes coffee and overtime perks respect needs, cooldowns, and campus hours', () => {
    const s = newGame('Cog', 'ic', 'bengaluru');
    s.energy = 40; applyAction(s, 'cafe', 'coffee');
    expect(s.energy).toBe(56); expect(s.bladder).toBe(36);
    applyAction(s, 'cafe', 'coffee'); expect(s.energy).toBe(56);
    s.time = 18 * 60; applyAction(s, 'cafe', 'overtime'); expect(s.credits).toBe(0);
    s.time = 19 * 60; applyAction(s, 'cafe', 'overtime'); expect(s.credits).toBe(15);
    applyAction(s, 'bathroom', 'bathroom'); expect(s.bladder).toBe(0);
  });

  it('carries a career forward while resetting daily activities', () => {
    const s = newGame('Cog', 'vp', 'london');
    applyAction(s, 'desk', 'review-patch'); applyAction(s, 'desk', 'ship');
    s.names.alex = 'Taylor'; s.faces.player = 'data:image/jpeg;base64,test';
    const rep = s.reputation, stock = s.stock;
    nextDay(s);
    expect(s.day).toBe(2); expect(s.time).toBe(540); expect(s.completed).toEqual([]);
    expect(s.reputation).toBe(rep); expect(s.stock).toBe(stock); expect(s.credits).toBe(40);
    const resumed = loadGame(JSON.stringify(s));
    expect(resumed?.names.alex).toBe('Taylor'); expect(resumed?.faces.player).toBe(s.faces.player);
    expect(resumed?.role).toBe('vp');
  });

  it('rejects damaged saves and never restores unreachable hidden state', () => {
    expect(loadGame(null)).toBeNull(); expect(loadGame('{bad')).toBeNull(); expect(loadGame('{}')).toBeNull();
    const s = newGame('Cog', 'ic', 'seattle'); s.hidden = true;
    expect(loadGame(JSON.stringify(s))?.hidden).toBe(false);
    expect(loadGame(JSON.stringify({ ...s, energy: null }))).toBeNull();
    expect(loadGame(JSON.stringify({ ...s, role: 'not-a-role' }))).toBeNull();
    expect(loadGame(JSON.stringify({ ...s, role: '__proto__' }))).toBeNull();
    expect(loadGame(JSON.stringify({ ...s, names: null }))).toBeNull();
    expect(loadGame(JSON.stringify({ ...s, flags: 5 }))).toBeNull();
    expect(loadGame(JSON.stringify({ ...s, relationships: { alex: 'bad' } }))).toBeNull();
  });
});

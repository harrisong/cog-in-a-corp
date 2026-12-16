import { describe, expect, it } from 'vitest';
import { applyAction, loadGame, newGame, nextDay, tick, type GameState } from './simulation';
import { newWorkLife, nextWorkplace, planWork, scheduledWorkplace, workdayForecast } from './work-life';

/**
 * Close a shift with the social basics already handled, so these tests measure the
 * work-life rules on their own. Standup and the review queue have their own suite.
 */
function quietShift(s: GameState) {
  s.standup = 'done';
  s.prs = [];
  return nextDay(s);
}

describe('WFH and hybrid careers', () => {
  it('grants immediate commute savings and happiness without early trust penalties', () => {
    const office = newGame('Cog', 'ic', 'seattle');
    const home = newGame('Cog', 'ic', 'seattle', 'remote');
    expect(home.workplace).toBe('home');
    expect(home.freeTime - office.freeTime).toBe(90);
    expect(home.happiness - office.happiness).toBe(10);
    expect(home.stress).toBeLessThan(office.stress);
    expect(workdayForecast(home).trust).toBe(0);
    quietShift(home);
    expect(home.wfhStreak).toBe(1);
    expect(home.teamTrust).toBe(office.teamTrust);
    expect(home.burnout).toBeGreaterThan(0);
  });

  it('makes a long WFH streak wear down happiness, energy, trust, and team spirit', () => {
    const home = newGame('Cog', 'ic', 'hongkong', 'remote');
    quietShift(home); quietShift(home);
    const early = structuredClone(home);
    expect(workdayForecast(home)).toMatchObject({ streak: 3, strain: 1 });
    for (let i = 0; i < 5; i++) quietShift(home);
    expect(home.freeTime).toBe(210);
    expect(home.burnout).toBeGreaterThan(early.burnout + 40);
    expect(home.happiness).toBeLessThan(early.happiness);
    expect(home.energy).toBeLessThan(early.energy);
    expect(home.teamTrust).toBeLessThan(early.teamTrust);
    expect(home.teamSpirit).toBeLessThan(early.teamSpirit);
    expect(home.relationships.alex).toBeLessThan(early.relationships.alex);
  });

  it('alternates the 3/2 hybrid week and stays healthier than sustained remote work', () => {
    expect(Array.from({ length: 10 }, (_, i) => scheduledWorkplace('hybrid', i + 1))).toEqual([
      'office', 'home', 'office', 'home', 'office', 'office', 'home', 'office', 'home', 'office',
    ]);
    const hybrid = newGame('Cog', 'ic', 'london', 'hybrid');
    const remote = newGame('Cog', 'ic', 'london', 'remote');
    for (let i = 0; i < 9; i++) { quietShift(hybrid); quietShift(remote); }
    expect(hybrid.workHistory.filter(day => day === 'home')).toHaveLength(4);
    expect(hybrid.burnout).toBeLessThan(remote.burnout);
    expect(hybrid.teamTrust).toBeGreaterThan(remote.teamTrust);
    expect(hybrid.teamSpirit).toBeGreaterThan(remote.teamSpirit);
  });

  it('detects four home days in five shifts even when an office day broke the streak', () => {
    const s = newGame('Cog', 'ic', 'seattle', 'remote');
    quietShift(s); // Home, home.
    planWork(s, 'remote', 'office'); quietShift(s); // Third shift is in the office.
    quietShift(s); // Fourth shift is home; office settled and reset the streak.
    quietShift(s); // Fifth shift home: H H O H H.
    expect(s.wfhStreak).toBe(1);
    expect(workdayForecast(s)).toMatchObject({ streak: 2, recentHome: 4, strain: 1 });
    expect(workdayForecast(s).trust).toBeLessThan(0);
  });

  it('recovers gradually in the office without erasing career history', () => {
    const s = newGame('Cog', 'senior', 'seattle', 'remote');
    for (let i = 0; i < 6; i++) quietShift(s);
    planWork(s, 'office', null); quietShift(s);
    const before = structuredClone(s);
    quietShift(s);
    expect(s.burnout).toBe(before.burnout - 10);
    expect(s.teamTrust).toBeGreaterThan(before.teamTrust);
    expect(s.teamSpirit).toBeGreaterThan(before.teamSpirit);
    expect(s.wfhStreak).toBe(0);
    expect(s.workHistory).toContain('home');
    expect(s.workHistory.at(-1)).toBe('office');
  });

  it('locks today, supports one-day overrides, and cannot farm benefits through previews or reloads', () => {
    const s = newGame('Cog', 'ic', 'seattle', 'office');
    const initial = structuredClone(s);
    for (let i = 0; i < 5; i++) {
      planWork(s, 'hybrid', 'home'); workdayForecast(s); nextWorkplace(s);
    }
    expect(s.workplace).toBe('office');
    expect(s.happiness).toBe(initial.happiness);
    expect(s.freeTime).toBe(initial.freeTime);
    expect(s.workHistory).toEqual([]);
    quietShift(s);
    expect(s.workplace).toBe('home');
    expect(s.nextWorkplace).toBeNull();
    const resumed = loadGame(JSON.stringify(s))!;
    expect(resumed.happiness).toBe(s.happiness);
    expect(resumed.freeTime).toBe(s.freeTime);
    expect(resumed.workHistory).toEqual(s.workHistory);
    quietShift(resumed);
    expect(resumed.workplace).toBe('office'); // Wednesday follows the recurring week.
  });

  it('makes recovery actions spend a finite personal-time budget, once per shift', () => {
    const s = newGame('Cog', 'ic', 'seattle', 'remote');
    s.burnout = 40;
    const forecast = workdayForecast(s);
    applyAction(s, 'desk', 'work-boundary');
    applyAction(s, 'meeting', 'team-checkin');
    applyAction(s, 'pod', 'personal-time');
    expect(s.freeTime).toBe(90);
    expect(s.teamTrust).toBe(68); expect(s.teamSpirit).toBe(74);
    expect(s.burnout).toBe(37);
    expect(workdayForecast(s).burnout).toBe(forecast.burnout - 4);
    const snapshot = structuredClone(s);
    applyAction(s, 'desk', 'work-boundary'); applyAction(s, 'meeting', 'team-checkin'); applyAction(s, 'pod', 'personal-time');
    expect(s).toEqual(snapshot);
    s.flags = []; s.freeTime = 0;
    applyAction(s, 'meeting', 'team-checkin');
    expect(s.teamTrust).toBe(snapshot.teamTrust);
  });

  it('carries fatigue into active play and low team connection into work outcomes', () => {
    const healthy = newGame('Cog', 'ic', 'seattle', 'remote');
    const burned = structuredClone(healthy); burned.burnout = 80;
    tick(healthy, 0.25, true, true, true); tick(burned, 0.25, true, true, true);
    expect(burned.energy).toBeLessThan(healthy.energy);
    expect(burned.stress).toBeGreaterThan(healthy.stress);
    expect(healthy.heat).toBe(0); // No physical manager patrols at home.
    burned.teamTrust = 30; burned.teamSpirit = 30;
    applyAction(burned, 'desk', 'review-patch'); applyAction(burned, 'desk', 'ship');
    expect(burned.reputation).toBe(48);
    applyAction(burned, 'meeting', 'meeting-evidence');
    expect(burned.influence).toBe(24);
    applyAction(burned, 'server', 'incident-start');
    expect(burned.incidentRemaining).toBe(120);
  });

  it('retains the six-quest route from home and keeps campus-only perks unavailable', () => {
    const s = newGame('Cog', 'ic', 'bengaluru', 'remote');
    applyAction(s, 'desk', 'review-patch'); applyAction(s, 'desk', 'ship');
    applyAction(s, 'meeting', 'meeting-evidence'); applyAction(s, 'cafe', 'clan-noodle');
    applyAction(s, 'pod', 'hide');
    for (let i = 0; i < 40; i++) tick(s, 0.25, false, false, false);
    applyAction(s, 'server', 'incident-start'); applyAction(s, 'server', 'diagnose'); applyAction(s, 'server', 'recover');
    applyAction(s, 'executive', 'review-self');
    expect(s.completed).toHaveLength(6);
    const credits = s.credits; s.time = 20 * 60;
    applyAction(s, 'cafe', 'overtime'); expect(s.credits).toBe(credits);
    expect(workdayForecast(s).burnout).toBe(7);
  });

  it('migrates old careers, preserves remote history, and rejects malformed new fields', () => {
    const s = newGame('Cog', 'vp', 'london', 'remote');
    for (let i = 0; i < 13; i++) quietShift(s);
    expect(s.workHistory).toHaveLength(10);
    expect(loadGame(JSON.stringify(s))).toMatchObject({ workSchedule: 'remote', workplace: 'home', wfhStreak: 13, workHistory: s.workHistory });
    const legacy = { ...s } as Record<string, unknown>;
    for (const key of Object.keys(newWorkLife('office'))) delete legacy[key];
    expect(loadGame(JSON.stringify(legacy))).toMatchObject({ workSchedule: 'office', workplace: 'office', happiness: 65, burnout: 0, workHistory: [] });
    for (const invalid of [{ workplace: 'beach' }, { workSchedule: '__proto__' }, { nextWorkplace: 4 }, { workHistory: null }, { workHistory: ['bad'] }, { wfhStreak: -1 }, { burnout: null }, { happiness: 101 }, { freeTime: -30 }]) {
      expect(loadGame(JSON.stringify({ ...s, ...invalid }))).toBeNull();
    }
  });
});

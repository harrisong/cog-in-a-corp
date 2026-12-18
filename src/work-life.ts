import type { GameState } from './simulation';

export const WORK_SCHEDULES = {
  office: { name: 'Office every day', description: 'A commute, clear boundaries, and face-to-face team time.' },
  hybrid: { name: 'Hybrid · 3 office / 2 home', description: 'Office Monday, Wednesday, Friday. Home Tuesday and Thursday.' },
  remote: { name: 'Work from home', description: 'Save the commute. Watch your boundaries and your connection to the team.' },
} as const;
export type WorkSchedule = keyof typeof WORK_SCHEDULES;
export type Workplace = 'office' | 'home';

export interface WorkLifeState {
  workSchedule: WorkSchedule;
  workplace: Workplace;
  nextWorkplace: Workplace | null;
  happiness: number;
  burnout: number;
  teamTrust: number;
  teamSpirit: number;
  freeTime: number;
  wfhStreak: number;
  workHistory: Workplace[];
  lastWorkday: string;
}

const bound = (value: number) => Math.max(0, Math.min(100, value));
export const isWorkplace = (value: unknown): value is Workplace => value === 'office' || value === 'home';
export const isWorkSchedule = (value: unknown): value is WorkSchedule => typeof value === 'string' && Object.hasOwn(WORK_SCHEDULES, value);

export function scheduledWorkplace(schedule: WorkSchedule, day: number): Workplace {
  if (schedule === 'remote') return 'home';
  if (schedule === 'hybrid' && [1, 3].includes((day - 1) % 5)) return 'home';
  return 'office';
}

export function newWorkLife(schedule: WorkSchedule): WorkLifeState {
  return {
    workSchedule: schedule, workplace: scheduledWorkplace(schedule, 1), nextWorkplace: null,
    happiness: 65, burnout: 0, teamTrust: 65, teamSpirit: 70, freeTime: 120,
    wfhStreak: 0, workHistory: [], lastWorkday: '',
  };
}

/** Older version-1 saves migrate to an office schedule without replaying a daily bonus. */
export function validWorkLifeSave(data: Record<string, unknown>) {
  if (data.workSchedule !== undefined && !isWorkSchedule(data.workSchedule)) return false;
  if (data.workplace !== undefined && !isWorkplace(data.workplace)) return false;
  if (data.nextWorkplace !== undefined && data.nextWorkplace !== null && !isWorkplace(data.nextWorkplace)) return false;
  if (data.workHistory !== undefined && (!Array.isArray(data.workHistory) || data.workHistory.length > 10 || !data.workHistory.every(isWorkplace))) return false;
  if (data.wfhStreak !== undefined && (!Number.isSafeInteger(data.wfhStreak) || Number(data.wfhStreak) < 0)) return false;
  for (const key of ['happiness', 'burnout', 'teamTrust', 'teamSpirit', 'freeTime']) {
    const value = data[key];
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > (key === 'freeTime' ? 1440 : 100))) return false;
  }
  return true;
}

export function planWork(s: GameState, schedule: WorkSchedule, next: Workplace | null): boolean {
  if (!isWorkSchedule(schedule) || (next !== null && !isWorkplace(next))) return false;
  // Changes are future-only: editing the calendar never re-awards today's benefits.
  s.workSchedule = schedule;
  s.nextWorkplace = next;
  return true;
}

export function nextWorkplace(s: GameState): Workplace {
  return s.nextWorkplace ?? scheduledWorkplace(s.workSchedule, s.day + 1);
}

export function beginWorkday(s: GameState) {
  s.freeTime = s.workplace === 'home' ? 210 : 120;
  if (s.workplace === 'home') {
    s.happiness = bound(s.happiness + 10);
    s.stress = bound(s.stress - 8);
    s.energy = bound(s.energy + 6);
  }
}

export function adjustTeam(s: GameState, trust: number, spirit: number) {
  s.teamTrust = bound(s.teamTrust + trust);
  s.teamSpirit = bound(s.teamSpirit + spirit);
  for (const id of Object.keys(s.relationships)) {
    if (s.reports[id] !== 'laid-off') s.relationships[id] = bound(s.relationships[id] + Math.round(trust / 2));
  }
}

export function workPattern(workplace: Workplace, previousStreak: number, history: Workplace[]) {
  const streak = workplace === 'home' ? previousStreak + 1 : 0;
  const recentHome = [...history.slice(-4), workplace].filter(day => day === 'home').length;
  const strain = workplace === 'home' ? Math.max(0, streak - 2, recentHome - 3) : 0;
  return { streak, recentHome, strain };
}

export function workdayForecast(s: GameState) {
  const { streak, recentHome, strain } = workPattern(s.workplace, s.wfhStreak, s.workHistory);
  const overtime = s.time >= 18 * 60;
  const boundary = s.flags.includes('work-boundary');
  return {
    streak, recentHome, strain,
    burnout: (s.workplace === 'office' ? -10 : strain ? Math.min(20, 4 + strain * 4) : 2) + (overtime ? 5 : 0) - (boundary ? 4 : 0),
    happiness: (s.workplace === 'office' ? 3 : strain ? -Math.min(26, 6 + strain * 4) : 0) - (overtime ? 5 : 0),
    trust: s.workplace === 'office' ? 5 : strain ? -Math.min(13, 3 + strain * 2) : 0,
    spirit: s.workplace === 'office' ? 7 : strain ? -Math.min(14, 4 + strain * 2) : 0,
  };
}

export function settleWorkday(s: GameState) {
  const result = workdayForecast(s);
  s.burnout = bound(s.burnout + result.burnout);
  s.happiness = bound(s.happiness + result.happiness);
  adjustTeam(s, result.trust, result.spirit);
  s.wfhStreak = result.streak;
  s.workHistory = [...s.workHistory, s.workplace].slice(-10);
  s.lastWorkday = s.workplace === 'office'
    ? 'Office day banked: face-to-face time rebuilt trust and team spirit.'
    : result.strain
      ? `WFH day ${result.streak}: blurred boundaries raised burnout; distance weakened trust and team spirit.`
      : 'WFH day banked: more personal time, a happier morning, and a little boundary fatigue.';
}

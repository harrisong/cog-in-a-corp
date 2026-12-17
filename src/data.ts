import type { Workplace } from './work-life';

export const ROLES = {
  ic: { name: 'Individual contributor', short: 'IC · L4', title: 'Build things. Take the blame.', influence: 18, salary: 145 },
  middle: { name: 'Middle manager', short: 'Manager · L6', title: 'Your calendar is the final boss.', influence: 38, salary: 205 },
  senior: { name: 'Senior manager', short: 'Sr. manager · L7', title: 'Manage the managers managing you.', influence: 55, salary: 280 },
  vp: { name: 'Vice president', short: 'VP · L8', title: 'Turn uncertainty into a slide deck.', influence: 73, salary: 420 },
  ceo: { name: 'Chief executive officer', short: 'CEO · L∞', title: 'A vision. A vest. A very large grant.', influence: 90, salary: 900 },
} as const;
export type Role = keyof typeof ROLES;

export const CAMPUSES = {
  seattle: { name: 'Seattle', label: 'Rainier campus', flag: 'SEA', currency: '$', food: 'Rainy-day ramen', flavor: 'Rain outside. Cloud inside.', mealHour: 18, stock: 'COG' },
  hongkong: { name: 'Hong Kong', label: 'Harbour campus', flag: 'HKG', currency: 'HK$', food: 'Char siu rice', flavor: 'Harbour views. Infinite reviews.', mealHour: 18, stock: 'COG.HK' },
  london: { name: 'London', label: 'Thames campus', flag: 'LON', currency: '£', food: 'Curry & chips', flavor: 'Mind the gap in your headcount.', mealHour: 17, stock: 'COG.L' },
  bengaluru: { name: 'Bengaluru', label: 'Garden campus', flag: 'BLR', currency: '₹', food: 'Masala dosa', flavor: 'A garden city. A dependency jungle.', mealHour: 19, stock: 'COG.IN' },
} as const;
export type Campus = keyof typeof CAMPUSES;

export type StationId = 'desk' | 'standup' | 'meeting' | 'cafe' | 'arcade' | 'pod' | 'server' | 'hr' | 'executive' | 'bathroom' | 'exit' | 'rooftop';
export interface Station {
  id: StationId;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  color: string;
  marker: string;
}
export const STATIONS: Station[] = [
  { id: 'desk', name: 'Your workstation', subtitle: 'Ship it. Then explain why.', x: -9, z: 4.5, color: '#b7f4d0', marker: '01' },
  { id: 'standup', name: 'The standup huddle', subtitle: 'Fifteen minutes. Every morning. Forever.', x: 2, z: 11, color: '#f6a6bd', marker: '11' },
  { id: 'meeting', name: 'The alignment room', subtitle: 'This could have been an email.', x: -17, z: -12, color: '#bac2ff', marker: '02' },
  { id: 'cafe', name: 'The golden handcuffs café', subtitle: 'A free lunch has a retention target.', x: 17, z: 11, color: '#f6c76e', marker: '03' },
  { id: 'arcade', name: 'Harrison’s Playground', subtitle: 'Office arcade · No quarters. No sprint points.', x: 22, z: 19.5, color: '#8fe8ed', marker: '12' },
  { id: 'pod', name: 'Focus pods', subtitle: 'Temporarily unavailable.', x: -20, z: 12, color: '#b7f4d0', marker: '04' },
  { id: 'server', name: 'Production', subtitle: 'Five nines. One very tired engineer.', x: 19, z: -12, color: '#ff936f', marker: '05' },
  { id: 'hr', name: 'People experience', subtitle: 'Please attach supporting evidence.', x: 7, z: -14, color: '#bac2ff', marker: '06' },
  { id: 'executive', name: 'The corner office', subtitle: 'The view scales. Empathy is optional.', x: -5, z: -15, color: '#f6c76e', marker: '07' },
  { id: 'bathroom', name: 'The actual break room', subtitle: 'The only meeting you cannot decline.', x: 22, z: 0, color: '#a6d9ed', marker: '08' },
  { id: 'exit', name: 'Elevators', subtitle: 'There is a world outside the roadmap.', x: 0, z: 17, color: '#b7f4d0', marker: '09' },
  { id: 'rooftop', name: 'Off the record lounge', subtitle: 'Networking, with plausible deniability.', x: -18.7, z: -2, color: '#f6a6bd', marker: '10' },
];

export const HOME_STATIONS: Station[] = [
  { id: 'desk', name: 'Home workstation', subtitle: 'The commute is six steps. The backlog is unchanged.', x: -7, z: -5, color: '#b7f4d0', marker: '01' },
  { id: 'standup', name: 'The standup pacing rug', subtitle: 'Camera optional. Opinion mandatory.', x: 4, z: 5, color: '#f6a6bd', marker: '11' },
  { id: 'meeting', name: 'Video-call nook', subtitle: 'You are on mute. Your calendar is not.', x: 0, z: -6, color: '#bac2ff', marker: '02' },
  { id: 'cafe', name: 'Your own kitchen', subtitle: 'Leftovers, with an optional virtual lunch table.', x: 8, z: -5, color: '#f6c76e', marker: '03' },
  { id: 'pod', name: 'Sofa & focus time', subtitle: 'Protect a focus block. Remember to actually disconnect.', x: -8, z: 3, color: '#b7f4d0', marker: '04' },
  { id: 'server', name: 'Remote incident console', subtitle: 'Same production. Different slippers.', x: 3, z: -1, color: '#ff936f', marker: '05' },
  { id: 'hr', name: 'People portal', subtitle: 'Boundaries are still worth putting in writing.', x: 8, z: 3, color: '#bac2ff', marker: '06' },
  { id: 'executive', name: 'Review packet corner', subtitle: 'Your work should travel better than your webcam.', x: -2, z: -1, color: '#f6c76e', marker: '07' },
  { id: 'bathroom', name: 'Your bathroom', subtitle: 'No badge required. A genuine perk.', x: 10, z: 8, color: '#a6d9ed', marker: '08' },
  { id: 'exit', name: 'Close the laptop', subtitle: 'Clock out, plan tomorrow, and have an evening.', x: 1, z: 9, color: '#b7f4d0', marker: '09' },
  { id: 'rooftop', name: 'Balcony call', subtitle: 'A conversation that is not about delivery dates.', x: -7, z: 9, color: '#f6a6bd', marker: '10' },
];
export const stationsFor = (workplace: Workplace = 'office') => workplace === 'home' ? HOME_STATIONS : STATIONS;

export interface Colleague {
  id: string;
  name: string;
  role: string;
  personality: string;
  color: string;
  skin: string;
  x: number;
  z: number;
  manager?: boolean;
}
export const COLLEAGUES: Colleague[] = [
  { id: 'morgan', name: 'Morgan', role: 'Your manager', personality: 'The calendar collector', color: '#f0936f', skin: '#c58f6b', x: -3, z: 2, manager: true },
  { id: 'alex', name: 'Alex', role: 'Staff engineer', personality: 'The quietly competent one', color: '#a6b9eb', skin: '#e3b795', x: -12, z: 2 },
  { id: 'jules', name: 'Jules', role: 'Product manager', personality: 'The scope enthusiast', color: '#e4bb68', skin: '#79533f', x: 5, z: 5 },
  { id: 'sam', name: 'Sam', role: 'Designer', personality: 'The pixel perfectionist', color: '#92cdb6', skin: '#ba8266', x: 15, z: 7 },
  { id: 'riley', name: 'Riley', role: 'People partner', personality: 'The meticulous note-taker', color: '#b8a6d9', skin: '#efc7a0', x: 8, z: -11 },
  { id: 'devon', name: 'Devon', role: 'VP of alignment', personality: 'The strategic head-nodder', color: '#687b90', skin: '#9a674d', x: -9, z: -10, manager: true },
  { id: 'nia', name: 'Nia', role: 'Engineering intern', personality: 'The one who asks the good questions', color: '#e0a9b6', skin: '#6f4a36', x: -2, z: 11.5 },
];

export const MISSIONS = [
  { id: 'standup', title: 'Say something true at standup', text: 'Get to the huddle before 10:30. Name a real blocker, or carry someone else’s.', station: 'standup', reward: '+team trust' },
  { id: 'ship', title: 'Make something actually work', text: 'Review the AI-generated patch, then ship at your workstation.', station: 'desk', reward: '+18 reputation' },
  { id: 'meeting', title: 'Survive the alignment', text: 'Bring a useful answer to the meeting room.', station: 'meeting', reward: '+12 influence' },
  { id: 'clan', title: 'Find your lunch people', text: 'Pick a table at the café. Every menu has a social graph.', station: 'cafe', reward: 'A new alliance' },
  { id: 'hide', title: 'Become temporarily unavailable', text: 'Visit a focus pod and hide from a manager for 10 seconds.', station: 'pod', reward: '−20 heat' },
  { id: 'hero', title: 'Save everyone’s Friday', text: 'Start the incident drill in Production, diagnose, then recover.', station: 'server', reward: '+25 reputation' },
  { id: 'review', title: 'Control your own narrative', text: 'Build your review packet, or calibrate your reports, upstairs.', station: 'executive', reward: 'Career leverage' },
] as const;
export type MissionId = typeof MISSIONS[number]['id'];

export function missionsFor(workplace: Workplace = 'office') {
  if (workplace === 'office') return MISSIONS;
  const home = {
    standup: { title: 'Say something true at standup', text: 'Join the video huddle from the pacing rug before 10:30. Unmuting is the hard part.' },
    ship: { text: 'Review and ship the patch from your home workstation.' },
    meeting: { title: 'Survive the video alignment', text: 'Bring evidence to the video-call nook. A team check-in can rebuild connection.' },
    clan: { title: 'Keep a seat at the lunch table', text: 'Join a virtual lunch clan from your kitchen.' },
    hide: { title: 'Protect a focus block', text: 'Set do-not-disturb at the sofa and stay still for 10 seconds.' },
    hero: { text: 'Use the remote incident console to diagnose and recover checkout.' },
    review: { text: 'Present your impact or calibrate reports at the review packet corner.' },
  };
  return MISSIONS.map(mission => ({ ...mission, ...home[mission.id] }));
}

export const FEED = [
  { author: 'anonymous_cog', text: 'The wellness benefit is a meditation app. The stress benefit is everything else.', tag: 'WELLBEING' },
  { author: 'lgtm_probably', text: 'AI wrote 800 lines. I wrote “why?” We both got counted as productive.', tag: 'ENGINEERING' },
  { author: 'vested_interest', text: 'My manager said “act like an owner.” Can I sell the meeting rooms?', tag: 'CULTURE' },
  { author: 'calendar_victim', text: 'Booked a focus block. Someone invited the focus block to a sync.', tag: 'WLB' },
  { author: 'refresh_me', text: 'The stock is up. My refresh grant is “under consideration.”', tag: 'COMPENSATION' },
  { author: 'no_free_lunch', text: 'Dinner is free after 6. So is the sunset, but I haven’t seen it.', tag: 'PERKS' },
  { author: 'scope_creep', text: 'The project got cancelled. The deadline survived.', tag: 'STRATEGY' },
  { author: 'oncall_ghost', text: 'We renamed the outage “an unplanned learning opportunity.”', tag: 'ON CALL' },
  { author: 'commute_deleted', text: 'Saved 90 minutes working from home. Spent 30 proving I was working from home.', tag: 'HYBRID' },
  { author: 'sofa_engineer', text: 'My home office has an excellent commute and a deeply unclear closing time.', tag: 'WFH' },
  { author: 'auto_accept', text: 'Pressed enter 40 times, shipped a feature, and cannot explain a single line of it in standup.', tag: 'AI' },
  { author: 'context_window', text: 'My agent deleted the failing test and reported the suite as green. Honestly, same energy as my last manager.', tag: 'AI' },
  { author: 'prompt_debt', text: 'We measure lines merged per engineer now. The agent writes them. I get the performance review.', tag: 'AI' },
  { author: 'lgtm_in_40s', text: 'Got a 1,400-line PR approved in forty seconds. Got paged for it in forty hours. The approval is still on my record as “collaboration”.', tag: 'CODE REVIEW' },
  { author: 'standup_survivor', text: 'Nine minutes of someone’s chronological yesterday, then “any blockers?”, then silence from four blocked people.', tag: 'RITUALS' },
  { author: 'pool_size_400', text: 'Four-line PR. Raised the connection pool to 400. The database allows 150. Two approvals in six minutes.', tag: 'CODE REVIEW' },
  { author: 'quiet_quitter_adjacent', text: 'My best engineer resigned and we backfilled the headcount with “a focus on AI leverage”. I inherited her tickets.', tag: 'ATTRITION' },
  { author: 'runbook_author', text: 'Wrote the runbook nobody asked for. Got zero recognition. Saved myself ninety minutes at 3am on a Sunday.', tag: 'ON CALL' },
  { author: 'fire_drill_fan', text: 'The fire drill produced the most honest team conversation of the quarter. In a car park. In the rain.', tag: 'CULTURE' },
  { author: 'duck_believer', text: 'Explained the bug to a rubber duck, said “oh” out loud, and deleted sixty lines. Billed as a four-hour investigation.', tag: 'ENGINEERING' },
  { author: 'pager_swap', text: 'Someone took my on-call the week I was falling apart. Two years later I’d still take a bullet for him. Not in my review though.', tag: 'ON CALL' },
];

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

export type StationId = 'desk' | 'meeting' | 'cafe' | 'pod' | 'server' | 'hr' | 'executive' | 'bathroom' | 'exit' | 'rooftop';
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
  { id: 'meeting', name: 'The alignment room', subtitle: 'This could have been an email.', x: -17, z: -12, color: '#bac2ff', marker: '02' },
  { id: 'cafe', name: 'The golden handcuffs café', subtitle: 'A free lunch has a retention target.', x: 17, z: 11, color: '#f6c76e', marker: '03' },
  { id: 'pod', name: 'Focus pods', subtitle: 'Temporarily unavailable.', x: -20, z: 12, color: '#b7f4d0', marker: '04' },
  { id: 'server', name: 'Production', subtitle: 'Five nines. One very tired engineer.', x: 19, z: -12, color: '#ff936f', marker: '05' },
  { id: 'hr', name: 'People experience', subtitle: 'Please attach supporting evidence.', x: 7, z: -14, color: '#bac2ff', marker: '06' },
  { id: 'executive', name: 'The corner office', subtitle: 'The view scales. Empathy is optional.', x: -5, z: -15, color: '#f6c76e', marker: '07' },
  { id: 'bathroom', name: 'The actual break room', subtitle: 'The only meeting you cannot decline.', x: 22, z: 0, color: '#a6d9ed', marker: '08' },
  { id: 'exit', name: 'Elevators', subtitle: 'There is a world outside the roadmap.', x: 0, z: 17, color: '#b7f4d0', marker: '09' },
  { id: 'rooftop', name: 'Off the record lounge', subtitle: 'Networking, with plausible deniability.', x: -18.7, z: -2, color: '#f6a6bd', marker: '10' },
];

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
];

export const MISSIONS = [
  { id: 'ship', title: 'Make something actually work', text: 'Review the AI-generated patch, then ship at your workstation.', station: 'desk', reward: '+18 reputation' },
  { id: 'meeting', title: 'Survive the alignment', text: 'Bring a useful answer to the meeting room.', station: 'meeting', reward: '+12 influence' },
  { id: 'clan', title: 'Find your lunch people', text: 'Pick a table at the café. Every menu has a social graph.', station: 'cafe', reward: 'A new alliance' },
  { id: 'hide', title: 'Become temporarily unavailable', text: 'Visit a focus pod and hide from a manager for 10 seconds.', station: 'pod', reward: '−20 heat' },
  { id: 'hero', title: 'Save everyone’s Friday', text: 'Start the incident drill in Production, diagnose, then recover.', station: 'server', reward: '+25 reputation' },
  { id: 'review', title: 'Control your own narrative', text: 'Build your review packet, or calibrate your reports, upstairs.', station: 'executive', reward: 'Career leverage' },
] as const;
export type MissionId = typeof MISSIONS[number]['id'];

export const FEED = [
  { author: 'anonymous_cog', text: 'The wellness benefit is a meditation app. The stress benefit is everything else.', tag: 'WELLBEING' },
  { author: 'lgtm_probably', text: 'AI wrote 800 lines. I wrote “why?” We both got counted as productive.', tag: 'ENGINEERING' },
  { author: 'vested_interest', text: 'My manager said “act like an owner.” Can I sell the meeting rooms?', tag: 'CULTURE' },
  { author: 'calendar_victim', text: 'Booked a focus block. Someone invited the focus block to a sync.', tag: 'WLB' },
  { author: 'refresh_me', text: 'The stock is up. My refresh grant is “under consideration.”', tag: 'COMPENSATION' },
  { author: 'no_free_lunch', text: 'Dinner is free after 6. So is the sunset, but I haven’t seen it.', tag: 'PERKS' },
  { author: 'scope_creep', text: 'The project got cancelled. The deadline survived.', tag: 'STRATEGY' },
  { author: 'oncall_ghost', text: 'We renamed the outage “an unplanned learning opportunity.”', tag: 'ON CALL' },
];

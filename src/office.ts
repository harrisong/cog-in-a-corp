import type { Action, GameState, Outcome } from './simulation';
import type { Workplace } from './work-life';
import { applyEffects, isPresent, moodOf, nameOf, present, remember, reviewerFor, type Effects } from './teammates';

/**
 * The parts of a working day that never appear on a roadmap: cake in the kitchen,
 * a fire drill during the one hour of focus you had, a broken coffee machine, and
 * fifteen minutes every morning where everyone says the word "blocked".
 */

export interface EventOption {
  id: string;
  label: string;
  note: string;
  tag?: string;
  effects?: Effects;
  remember?: { id: string; note: string; delta: number; spread?: number };
  flag?: string;
  result: string;
  tone: Outcome['tone'];
}
export interface OfficeEvent {
  id: string;
  title: string;
  text: string;
  tag: string;
  where: 'any' | 'office' | 'home';
  options: EventOption[];
}

export const OFFICE_EVENTS: OfficeEvent[] = [
  {
    id: 'cake', title: 'There is cake in the kitchen', tag: 'MORALE', where: 'office',
    text: 'Someone’s four-year anniversary. The cake is supermarket, the card has been signed by thirty people, and the person it is for looks genuinely pleased.',
    options: [
      { id: 'cake-go', label: 'Go, eat cake, be a person for ten minutes', note: 'Ten minutes. Some sugar. A conversation about something other than delivery.', tag: '+ENERGY', effects: { minutes: 10, energy: 9, stress: -5, spirit: 4, happiness: 3 }, result: 'Cake acquired. You learn that Sam has a boat, that the boat does not work, and that this is somehow the funniest thing all week.', tone: 'good' },
      { id: 'cake-skip', label: 'Stay at your desk, you’re nearly done', note: 'You are not nearly done. You are never nearly done.', tag: '−SPIRIT', effects: { spirit: -3, happiness: -2 }, result: 'You hear the singing from your desk. The ticket you stayed for is still open at six o’clock.', tone: 'info' },
      { id: 'cake-slice', label: 'Take two slices back for whoever is on call', note: 'The on-call engineer has not left the incident channel since Tuesday.', tag: '+TRUST', effects: { minutes: 12, energy: 6, trust: 3, spirit: 5 }, remember: { id: 'sam', note: 'You brought them cake during a bad on-call week.', delta: 10 }, result: 'Two slices, one paper towel, delivered without comment. It is a small thing. It is remembered as a large one.', tone: 'good' },
    ],
  },
  {
    id: 'fire-drill', title: 'Fire drill. Unannounced. Obviously.', tag: 'FACILITIES', where: 'office',
    text: 'The alarm starts during the one block of uninterrupted focus you had scheduled this week. A warden in a high-visibility vest is already counting heads.',
    options: [
      { id: 'drill-comply', label: 'File outside with everyone else', note: 'Twenty minutes in a car park. Surprisingly good for the team.', tag: '−HEAT', effects: { minutes: 20, heat: -10, spirit: 5, stress: -4 }, result: 'Twenty minutes in a car park turns into the most honest conversation your team has had all quarter. Nobody writes it on a wiki.', tone: 'good' },
      { id: 'drill-hide', label: 'Stay in the focus pod and hope', note: 'The warden has a clipboard and a list of pods.', tag: 'RISKY', effects: { heat: 18, stress: 6, spirit: -4 }, result: 'The warden finds you. Your name goes on the clipboard, the clipboard goes to your manager, and the pod was never that quiet anyway.', tone: 'bad' },
      { id: 'drill-laptop', label: 'Take the laptop and keep working outside', note: 'A grown adult, typing, in a car park, in the rain.', tag: 'OPTICS', effects: { minutes: 18, energy: -4, heat: 4, happiness: -3 }, result: 'You answer three messages in the drizzle. Devon photographs you for a slide about dedication. You are not sure that is a compliment.', tone: 'info' },
    ],
  },
  {
    id: 'coffee-machine', title: 'The coffee machine is broken', tag: 'EMERGENCY', where: 'office',
    text: 'The good machine. There is a sign on it that says "ENGINEER CALLED" in the handwriting of someone who has given up. A queue has formed anyway, out of habit.',
    options: [
      { id: 'coffee-fix', label: 'Open it up and fix it yourself', note: 'It is a descaling light. It has always been a descaling light.', tag: 'FLOOR HERO', effects: { minutes: 14, spirit: 7, reputation: 2, energy: 7, trust: 3 }, result: 'You fix it in eleven minutes with a paperclip and a YouTube video. For the rest of the week you are the most popular engineer on the floor, and none of it is in your performance review.', tone: 'good' },
      { id: 'coffee-walk', label: 'Walk to the other building', note: 'A twenty-minute round trip for a hot drink. Worth it.', tag: '+ENERGY', effects: { minutes: 22, energy: 12, bladder: 18, stress: -6, happiness: 2 }, result: 'Twenty-two minutes, one coffee, and a walk outside in actual daylight. The most productive thing you do today, measured properly.', tone: 'good' },
      { id: 'coffee-instant', label: 'Drink the emergency instant', note: 'It is in the back of the cupboard for a reason.', tag: 'REGRET', effects: { energy: 5, stress: 5, bladder: 14, happiness: -3 }, result: 'It tastes like a photocopier. You drink all of it. You would do it again.', tone: 'info' },
    ],
  },
  {
    id: 'all-hands', title: 'Surprise all-hands: “Strategy Refresh”', tag: 'ALIGNMENT', where: 'any',
    text: 'Forty-five minutes, no agenda, one slide that says OUR PRIORITIES with four priorities on it. Someone has already asked about the reorg in the chat and the question has been quietly deleted.',
    options: [
      { id: 'allhands-ask', label: 'Ask the real question on the open mic', note: 'Everyone wants it asked. Nobody wants to be the one asking.', tag: '+INFLUENCE', effects: { minutes: 45, influence: 10, heat: 12, spirit: 6, reputation: 3 }, result: 'You ask whether the four priorities have owners. The answer is “that’s a great question.” Your team messages you privately for an hour. So does someone from legal.', tone: 'good' },
      { id: 'allhands-multitask', label: 'Attend with the laptop open, keep working', note: 'Two squares of attention, neither of them full.', tag: 'SPLIT FOCUS', effects: { minutes: 45, progress: 6, slop: 5, spirit: -3, stress: 3 }, result: 'You half-watch the strategy and half-review a diff. You now have an unreliable memory of both.', tone: 'info' },
      { id: 'allhands-skip', label: 'Skip it and read the recap later', note: 'There is never a recap.', tag: '+HEAT', effects: { heat: 9, energy: 5, spirit: -4 }, result: 'You skip it and get an hour back. In standup tomorrow, three separate people reference a thing you did not hear.', tone: 'info' },
    ],
  },
  {
    id: 'main-broken', title: 'Main is red, and the commit is yours', tag: 'CI', where: 'any',
    text: 'Fourteen engineers are blocked. The pipeline went red nine minutes ago. The commit at the top of the log has your name and the message “small fix”.',
    options: [
      { id: 'main-revert', label: 'Revert first, understand second', note: 'Unblock everyone now; find out why afterwards.', tag: 'CORRECT', effects: { minutes: 8, trust: 5, spirit: 6, reputation: 3, stress: -4 }, result: 'Reverted in four minutes, with a message explaining exactly what you broke and that you are looking into it. Fourteen people are unblocked and one of them says “this is how it should work.”', tone: 'good' },
      { id: 'main-forward', label: 'Roll forward with a quick fix', note: 'You are fairly sure you know what it is. Fairly.', tag: 'RISKY', effects: { minutes: 26, energy: -8, stress: 12, heat: 8, spirit: -4 }, result: 'Your quick fix fails CI twice more. Main is red for forty minutes instead of four, and now two other people have pushed on top of it.', tone: 'bad' },
      { id: 'main-blame', label: 'Post “looks like flaky CI” and wait', note: 'It is not flaky CI. You know it is not flaky CI.', tag: '−TRUST', effects: { heat: 12, trust: -6, spirit: -7, stress: 6 }, remember: { id: 'alex', note: 'You called your own breakage “flaky CI” while fourteen people waited.', delta: -14, spread: -4 }, result: 'Alex bisects it in six minutes and posts the commit hash without further comment. The channel is very quiet after that.', tone: 'bad' },
    ],
  },
  {
    id: 'cve', title: 'A critical CVE in a library you own', tag: 'SECURITY', where: 'any',
    text: 'The scanner filed the ticket at 02:14. It is a deserialisation bug, the severity is 9.8, and the library is in the dependency list of the service with your name on the ownership page.',
    options: [
      { id: 'cve-now', label: 'Patch it now, before anything else', note: 'An afternoon of unglamorous work that nobody will thank you for.', tag: '+REP', effects: { minutes: 40, energy: -10, reputation: 6, heat: -8, trust: 4 }, result: 'Patched, tested, deployed, and written up before lunch. Nothing happens, forever, which is the entire point and is impossible to put on a slide.', tone: 'good' },
      { id: 'cve-ticket', label: 'File it in the backlog with a due date', note: 'A due date is a kind of promise. Mostly.', tag: 'LATER', effects: { minutes: 6, heat: 6, stress: 4 }, result: 'It is now a well-written ticket with a label and a date. Three sprints from now, a different engineer will inherit it and your name will be on the ownership page.', tone: 'info' },
      { id: 'cve-agent', label: 'Point the agent at it and approve whatever comes back', note: 'It will produce a patch. It may even produce the right patch.', tag: '+SLOP', effects: { minutes: 12, slop: 16, progress: 8, heat: 3 }, result: 'The agent bumps the version, updates four call sites, and silently widens an input type to make the build pass. The CVE is closed. Something else is now open.', tone: 'bad' },
    ],
  },
  {
    id: 'intern', title: 'The intern has a question', tag: 'MENTORING', where: 'any',
    text: 'It is a good question. It is also a question that will take twenty minutes to answer properly and four seconds to answer badly, and they have clearly been working up to asking it for an hour.',
    options: [
      { id: 'intern-pair', label: 'Pull up a chair and walk them through it', note: 'Twenty minutes now, or the same question four more times.', tag: '+TRUST', effects: { minutes: 22, energy: -6, spirit: 5, reputation: 3, trust: 3 }, remember: { id: 'nia', note: 'You answered their question properly, without making them feel small.', delta: 20, spread: 4 }, result: 'You draw the request path on a whiteboard. They get it, then ask a better question, then find a real bug in the thing you were both looking at.', tone: 'good' },
      { id: 'intern-link', label: 'Send them the design doc', note: 'The design doc is nineteen months out of date.', tag: 'NEUTRAL', effects: { minutes: 3 }, remember: { id: 'nia', note: 'You sent them a stale doc instead of an answer.', delta: -2 }, result: 'You paste a link. They say “thanks!” with an exclamation mark. They will ask Alex instead, and Alex is already behind.', tone: 'info' },
      { id: 'intern-rtfm', label: '“Have a read of the code, it’s all in there”', note: 'It is, technically, all in there.', tag: '−TRUST', effects: { spirit: -4, minutes: 1 }, remember: { id: 'nia', note: 'You told them to read the code and went back to your screen.', delta: -16, spread: -4 }, result: 'They spend the rest of the afternoon in the wrong file and do not ask anyone anything for three days.', tone: 'bad' },
    ],
  },
  {
    id: 'swag', title: 'Swag has arrived', tag: 'PERKS', where: 'office',
    text: 'Four boxes of hoodies with the new logo on them. The logo was a six-month project. The hoodies are, admittedly, quite nice.',
    options: [
      { id: 'swag-one', label: 'Take one. Wear it ironically. Then genuinely.', note: 'This is how it starts.', tag: '+HAPPINESS', effects: { happiness: 4, minutes: 4 }, result: 'It is soft, it is warm, and within a week it is the thing you wear on weekends. The logo cost more than your team’s tooling budget.', tone: 'good' },
      { id: 'swag-six', label: 'Take six. You have family.', note: 'There are four boxes and two hundred engineers.', tag: '−TRUST', effects: { happiness: 2, trust: -4, heat: 4 }, result: 'By the time the late shift arrives, the boxes are empty. Someone posts a photograph of the empty boxes. Someone else remembers your bag.', tone: 'bad' },
      { id: 'swag-give', label: 'Give yours to the intern', note: 'They have been wearing a competitor’s hoodie all month.', tag: '+TRUST', effects: { spirit: 4, happiness: 2, minutes: 4 }, remember: { id: 'nia', note: 'You gave them your hoodie when the boxes ran out.', delta: 12 }, result: 'They wear it the next day, and the day after. It is a hoodie. It is also the first time anyone here has given them anything.', tone: 'good' },
    ],
  },
  {
    id: 'recruiter', title: 'A recruiter has found you', tag: 'CAREER', where: 'any',
    text: '“Hi — impressive background! We’re hiring for a team solving very similar problems at considerably more scale.” The message is clearly a template. The salary band at the bottom is clearly not.',
    options: [
      { id: 'recruiter-reply', label: 'Reply politely and ask for the band', note: 'Knowing your market rate is not disloyalty.', tag: 'LEVERAGE', flag: 'warm-offer', effects: { minutes: 8, happiness: 5, stress: -5 }, result: 'The band is eighteen percent above yours. You have not accepted anything, and yet every meeting today feels slightly less important. A competitor’s offer is now easier to take from the lounge.', tone: 'good' },
      { id: 'recruiter-ignore', label: 'Archive it without reading the band', note: 'Some people genuinely prefer not to know.', tag: 'IGNORE', effects: { minutes: 1 }, result: 'Archived. You will think about it twice today and once at 02:00.', tone: 'info' },
      { id: 'recruiter-forward', label: 'Forward it to your manager as a joke', note: '“Haha, should I take it?” is never purely a joke.', tag: 'RISKY', effects: { minutes: 4, heat: 7, influence: 3 }, remember: { id: 'morgan', note: 'You forwarded a recruiter email to them “as a joke”.', delta: 4 }, result: 'Morgan replies “ha! let’s talk about your growth plan 🙂” and books thirty minutes. It is simultaneously a retention conversation and a threat.', tone: 'info' },
    ],
  },
  {
    id: 'focus-block', title: 'Someone booked over your focus block', tag: 'CALENDAR', where: 'any',
    text: 'The invite is called "quick sync", it has nine attendees, no agenda, and it lands exactly on the two hours you blocked out three weeks ago to do the hard part of the hard thing.',
    options: [
      { id: 'focus-decline', label: 'Decline, with a reason and an offer', note: '“Can’t make this — here’s the answer you need, in writing.”', tag: 'BOUNDARY', effects: { minutes: 8, happiness: 5, spirit: 2, progress: 10, heat: 3 }, result: 'You decline with three sentences that answer the actual question. The meeting is cancelled. Four other people privately thank you.', tone: 'good' },
      { id: 'focus-accept', label: 'Accept. It’s only two hours.', note: 'It is the only two hours.', tag: '−HAPPINESS', effects: { minutes: 50, happiness: -6, stress: 7, freeTime: -20 }, result: 'Nine people spend two hours arriving at a decision that one of them could have made in an email. The hard part of the hard thing moves to this evening.', tone: 'bad' },
      { id: 'focus-both', label: 'Accept, join muted, and keep coding', note: 'The worst of both, chosen freely.', tag: 'SPLIT FOCUS', effects: { minutes: 50, slop: 12, progress: 6, spirit: -4, stress: 5 }, result: 'You are asked a direct question at minute forty and have to say “sorry — could you repeat that?” Twice.', tone: 'info' },
    ],
  },
  {
    id: 'cough', title: 'Someone is clearly ill and clearly still here', tag: 'ETIQUETTE', where: 'office',
    text: 'Three desks away, a colleague has been coughing since nine and has twice said “it’s just a cold, honestly”. They have a demo tomorrow and no sick days they feel able to take.',
    options: [
      { id: 'cough-cover', label: 'Send them home and take the demo', note: 'You will have to learn their slides tonight.', tag: '+TRUST', effects: { minutes: 25, energy: -10, stress: 6, spirit: 7, trust: 4 }, remember: { id: 'jules', note: 'You took their demo so they could actually be ill at home.', delta: 20, spread: 5 }, result: 'They go home. You present their work, credit them in the first sentence, and get asked a question you cannot answer, which you say out loud.', tone: 'good' },
      { id: 'cough-nothing', label: 'Say nothing and open a window', note: 'An airflow-based approach to public health.', tag: 'RISKY', flag: 'exposed', effects: { stress: 3 }, result: 'You say nothing. The window helps nobody. On Thursday you will discover that whatever they had, it travels.', tone: 'info' },
      { id: 'cough-sign', label: 'Post a passive-aggressive note in the channel', note: '“Friendly reminder that we have a WFH policy 🙂”', tag: '−SPIRIT', effects: { heat: 5, spirit: -6 }, remember: { id: 'jules', note: 'You subtweeted their illness in the team channel.', delta: -15, spread: -4 }, result: 'Everyone knows exactly who it is about, including them. They stay until seven to prove a point.', tone: 'bad' },
    ],
  },
  {
    id: 'hackathon', title: 'Hackathon day was announced this morning', tag: 'CULTURE', where: 'any',
    text: 'Twenty-four hours to build whatever you like, with a prize, a pizza budget, and a strong institutional preference for demos that look good on a stage.',
    options: [
      { id: 'hack-real', label: 'Build the tool your team actually needs', note: 'Nobody will clap. Everybody will use it.', tag: '+HAPPINESS', effects: { minutes: 35, happiness: 10, spirit: 6, reputation: 4, stress: -8 }, result: 'You build the deploy-status page the team has wanted for a year. It wins nothing. It is still running in three years, which is the better prize.', tone: 'good' },
      { id: 'hack-demo', label: 'Build something shiny for the judging panel', note: 'A demo is a kind of truth, held at a flattering angle.', tag: '+INFLUENCE', effects: { minutes: 35, influence: 12, reputation: 2, stress: 4, slop: 10 }, result: 'Your demo gets applause and a photograph with a VP. The repository has one commit and is archived by Friday.', tone: 'info' },
      { id: 'hack-debt', label: 'Spend it paying down the slop you shipped', note: 'The least fun, most valuable possible use of a free day.', tag: '−SLOP', effects: { minutes: 35, energy: -8, slop: -25, trust: 5, reputation: 3 }, result: 'You spend hackathon day reading your own agent’s output and deleting a third of it. Your future on-call self sends thanks backwards through time.', tone: 'good' },
    ],
  },
  {
    id: 'delivery', title: 'The doorbell goes during your design review', tag: 'WFH', where: 'home',
    text: 'You are sharing your screen, you are mid-sentence, and there is a man outside with a parcel that requires a signature and a surprising amount of enthusiasm.',
    options: [
      { id: 'delivery-go', label: 'Mute, apologise, answer the door', note: 'Everyone on the call has done this.', tag: 'HUMAN', effects: { minutes: 6, happiness: 4, spirit: 2 }, result: 'You come back to four messages of “no worries at all” and one photograph of someone else’s cat. The review is better for it.', tone: 'good' },
      { id: 'delivery-ignore', label: 'Ignore it and keep presenting', note: 'He will ring four more times. He will.', tag: 'STRESS', effects: { stress: 8, happiness: -3, minutes: 4 }, result: 'He rings four more times, then leaves a card saying you were out. You were not out. You were explaining a sequence diagram.', tone: 'info' },
    ],
  },
  {
    id: 'wifi', title: 'Your home internet drops mid-incident', tag: 'WFH', where: 'home',
    text: 'The rollback is halfway through, the incident channel is asking for a status, and the router has chosen this exact moment to begin a firmware update.',
    options: [
      { id: 'wifi-tether', label: 'Tether to your phone and keep going', note: 'Four bars of determination.', tag: 'RECOVER', effects: { minutes: 10, stress: 9, energy: -6, trust: 4, reputation: 2 }, result: 'You finish the rollback over a phone hotspot, from a windowsill, on one bar. Nobody on the call will ever know, which is somehow the most annoying part.', tone: 'good' },
      { id: 'wifi-handoff', label: 'Hand off clearly and step back', note: 'A clean handoff is a technical skill.', tag: 'CORRECT', effects: { minutes: 6, stress: -4, trust: 5, spirit: 4 }, remember: { id: 'alex', note: 'You handed off an incident cleanly instead of pretending your connection was fine.', delta: 12 }, result: 'You write three lines: what is done, what is next, who has it now. Alex picks it up without a single clarifying question. This is the good kind of boring.', tone: 'good' },
      { id: 'wifi-silent', label: 'Say nothing and hope it reconnects', note: 'The incident channel notices silence faster than failure.', tag: 'RISKY', effects: { stress: 14, heat: 10, trust: -5 }, result: 'Six minutes of silence from the person holding the rollback. By the time you are back, someone has escalated to your manager and started a second bridge.', tone: 'bad' },
    ],
  },
  {
    id: 'laptop-update', title: 'Your laptop demands a 40-minute OS update', tag: 'IT', where: 'any',
    text: 'It has been deferred eleven times. The deferral button is now greyed out. IT has sent an email with the subject line "ACTION REQUIRED (FINAL)" and a rocket emoji.',
    options: [
      { id: 'update-break', label: 'Run it and take a genuine break', note: 'A legitimate, IT-mandated, forty-minute break.', tag: '+ENERGY', effects: { minutes: 40, energy: 18, stress: -12, happiness: 5 }, result: 'You go outside. You do not take your phone. You come back to a patched laptop and an unfamiliar sensation that turns out to be rest.', tone: 'good' },
      { id: 'update-work', label: 'Run it and hover over the progress bar', note: 'Forty minutes of watching a bar that does not move.', tag: 'WASTED', effects: { minutes: 40, stress: 6, energy: -3 }, result: 'You watch the percentage for forty minutes. It spends thirty-one of them on 87%. You learn nothing and rest less.', tone: 'info' },
    ],
  },
  {
    id: 'reorg', title: 'A reorg rumour has reached your team', tag: 'STRATEGY', where: 'any',
    text: 'Someone saw a calendar invite called "Org Design Sync — CONFIDENTIAL" with eleven directors on it. Nobody knows anything. Everybody is now talking about nothing else.',
    options: [
      { id: 'reorg-honest', label: 'Tell the team exactly what you know: nothing', note: '“I don’t know” is a complete and honest answer.', tag: '+TRUST', effects: { minutes: 12, trust: 6, spirit: 4, stress: -4 }, result: 'You say you have not been told anything and that you will tell them the day you are. Rumour-driven productivity loss drops measurably and nobody can attribute it to you.', tone: 'good' },
      { id: 'reorg-hint', label: 'Hint that you know more than you do', note: 'A cheap way to feel briefly important.', tag: '+INFLUENCE', effects: { minutes: 8, influence: 6, trust: -7, heat: 6 }, result: 'For one afternoon you are the best-informed person in the room. When the actual announcement contradicts your hints, everyone remembers that you had hints.', tone: 'bad' },
      { id: 'reorg-spiral', label: 'Spend the afternoon reading the org chart', note: 'Three hours of forensic analysis of reporting lines.', tag: 'ANXIETY', effects: { minutes: 50, stress: 12, happiness: -6, energy: -5 }, result: 'You now know the reporting line of everyone in an adjacent organisation and have completed no work. The reorg, when it comes, affects none of them.', tone: 'info' },
    ],
  },
];

const hash = (n: number) => {
  let x = Math.imul(n >>> 0, 2654435761) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
  return x >>> 0;
};
export const eventById = (id: string) => OFFICE_EVENTS.find(e => e.id === id) ?? null;
export const activeEvent = (s: GameState) => (s.event ? eventById(s.event) : null);

/** Two interruptions per shift, chosen for the place you are working from. */
export function newEventQueue(day: number, workplace: Workplace): string[] {
  const pool = OFFICE_EVENTS.filter(e => e.where === 'any' || e.where === workplace);
  const seed = hash(Math.max(1, Math.floor(day)) * 17 + (workplace === 'home' ? 3 : 11));
  const queue: string[] = [];
  for (let i = 0; queue.length < 2 && i < pool.length * 2; i++) {
    const candidate = pool[(seed + i * 5) % pool.length].id;
    if (!queue.includes(candidate)) queue.push(candidate);
  }
  return queue;
}

export function resolveEvent(s: GameState, optionId: string): Outcome {
  const event = activeEvent(s);
  const option = event?.options.find(o => o.id === optionId);
  if (!event || !option) return { text: 'That is not one of today’s problems.', tone: 'info' };
  s.event = null;
  s.eventsSeen = [...new Set([...s.eventsSeen, event.id])].slice(-24);
  applyEffects(s, option.effects ?? {});
  if (option.flag && !s.flags.includes(option.flag)) s.flags.push(option.flag);
  if (option.remember && isPresent(s, option.remember.id)) {
    remember(s, option.remember.id, option.remember.note, option.remember.delta, option.remember.spread ?? 0);
  }
  return { text: option.result, tone: option.tone };
}

// ---------------------------------------------------------------------------
// Standup: fifteen minutes, every morning, forever.
// ---------------------------------------------------------------------------

export const STANDUP_DEADLINE = 10 * 60 + 30;
export const standupOpen = (s: GameState) => s.standup === 'pending' && s.time <= STANDUP_DEADLINE;
const hasUnreadBlocker = (s: GameState) => (s.agent?.slop ?? 0) > 40;

const act = (id: string, label: string, description: string, tag?: string, disabled = false): Action => ({ id, label, description, tag, disabled });

export function standupActions(s: GameState): Action[] {
  const done = s.standup !== 'pending';
  const late = s.time > STANDUP_DEADLINE;
  const blocked = s.prs.find(pr => pr.status === 'open' && isPresent(s, pr.author));
  const struggling = present(s).find(c => !c.manager && moodOf(s, c.id) === 'blocked');
  return [
    act('standup-blockers', 'Say the actual blocker out loud', 'Name the thing that is stuck, name who can unstick it, and sit down. Ninety seconds.', '+TRUST', done || late),
    act('standup-green', '“No blockers, everything on track”', hasUnreadBlocker(s) ? 'There is, in fact, a blocker. It is 800 lines long and nobody has read it.' : 'The safest sentence in software. Also the least useful.', hasUnreadBlocker(s) ? '+10 HEAT' : '+2 HEAT', done || late),
    act('standup-unblock', struggling ? `Raise ${nameOf(s, struggling.id)}’s blocker for them` : 'Raise someone else’s blocker for them', struggling ? 'They have not asked for help in four days. You can ask on their behalf.' : 'Nobody is visibly stuck today. A rare and suspicious morning.', '+18 TRUST', done || late || !struggling),
    act('standup-review', blocked ? `Commit to reviewing ${blocked.key} today` : 'Commit to clearing the review queue', 'Say a time out loud in front of witnesses. It is the only thing that makes reviews happen.', 'COMMITMENT', done || late || !blocked),
    act('standup-ramble', 'Nine minutes of context nobody asked for', 'Yesterday, in chronological order, including the parts that did not matter.', '−SPIRIT', done || late),
    act('standup-late', 'Arrive after standup and read the notes', 'There are no notes. There are never notes.', 'MISSED', !late || done),
  ];
}

export function resolveStandup(s: GameState, action: string): Outcome | null {
  if (!action.startsWith('standup')) return null;
  const struggling = present(s).find(c => !c.manager && moodOf(s, c.id) === 'blocked');
  const queued = s.prs.find(pr => pr.status === 'open' && isPresent(s, pr.author));
  switch (action) {
    case 'standup-blockers':
      s.standup = 'done';
      applyEffects(s, { minutes: 15, trust: 4, spirit: 5, stress: -5, score: 60 });
      if (reviewerFor(s)) applyEffects(s, { progress: 6 });
      return { text: 'Ninety seconds: what is stuck, who can unstick it, and what you need by when. Two people offer to help before you sit down. +4 team trust, +5 spirit.', tone: 'good' };
    case 'standup-green': {
      s.standup = 'done';
      const hiding = hasUnreadBlocker(s);
      applyEffects(s, { minutes: 12, heat: hiding ? 10 : 2, spirit: -1, score: 20 });
      if (hiding) remember(s, 'morgan', 'You said “no blockers” on the morning your diff was unreadable.', -6);
      return {
        text: hiding
          ? '“No blockers, everything on track.” There are 800 unreviewed lines on your branch. Morgan will remember this sentence very precisely on Friday. +10 heat.'
          : '“No blockers, everything on track.” Eleven seconds, perfectly true, completely uninformative. Nobody learns anything, including you.',
        tone: hiding ? 'bad' : 'info',
      };
    }
    case 'standup-unblock':
      if (!struggling) return { text: 'Nobody is visibly stuck this morning.', tone: 'info' };
      s.standup = 'done';
      applyEffects(s, { minutes: 16, trust: 5, spirit: 7, influence: 3, score: 90 });
      remember(s, struggling.id, 'You raised their blocker in standup when they would not raise it themselves.', 18, 5);
      return { text: `“${nameOf(s, struggling.id)} has been waiting on infra access since Tuesday — can we fix that today?” They did not ask you to do that. They will not forget that you did. +18 trust.`, tone: 'good' };
    case 'standup-review':
      if (!queued) return { text: 'Your review queue is already clear.', tone: 'info' };
      s.standup = 'done';
      queued.promised = true;
      applyEffects(s, { minutes: 14, trust: 3, spirit: 4, score: 60 });
      return { text: `“I’ll have ${queued.key} reviewed before lunch.” Said out loud, in front of people. Now you have to actually do it — which is the entire mechanism. +3 team trust.`, tone: 'good' };
    case 'standup-ramble':
      s.standup = 'done';
      applyEffects(s, { minutes: 26, spirit: -5, energy: -4, heat: 3 });
      return { text: 'Nine minutes, chronological, with a tangent about a Dockerfile. Seven people lose a quarter of an hour and Devon starts checking his phone at minute three. −5 team spirit.', tone: 'bad' };
    case 'standup-late':
      // The real bill for a missed standup arrives at clock-out, not here.
      s.standup = 'missed';
      remember(s, 'morgan', 'You missed standup and caught up from a thread afterwards.', -4);
      return { text: 'You arrive to an empty huddle. Standup happened. There are no notes, nobody is sure what you are working on, and you have inherited one new action item by default. It will show up on your scorecard at clock-out.', tone: 'bad' };
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Two small desk rituals that are, genuinely, most of the job.
// ---------------------------------------------------------------------------

export function resolveDeskRitual(s: GameState, action: string): Outcome | null {
  switch (action) {
    case 'rubber-duck':
      s.cooldowns[action] = s.elapsed + 90;
      applyEffects(s, { minutes: 7, stress: -9, energy: -2, slop: -8, progress: 6 });
      return {
        text: s.agent && s.agent.status !== 'shipped'
          ? 'You explain the agent’s change to a small rubber duck. Four sentences in, you stop, say “oh”, and delete sixty lines. −8 unreviewed code.'
          : 'You explain the bug out loud to a small rubber duck. Four sentences in, you stop, say “oh”, and fix it. The duck takes no credit.',
        tone: 'good',
      };
    case 'write-runbook':
      s.flags.push('runbook');
      applyEffects(s, { minutes: 25, energy: -6, reputation: 5, trust: 5, spirit: 3, heat: -4, score: 80 });
      return { text: 'You write the runbook: symptoms, dashboard links, the three commands, and the one thing that looks broken but is fine. Nobody reads it until 03:00 on a Sunday, when it saves ninety minutes.', tone: 'good' };
    default:
      return null;
  }
}

export function validOfficeSave(data: Record<string, unknown>): boolean {
  if (data.event !== undefined && data.event !== null && !eventById(String(data.event))) return false;
  if (data.eventQueue !== undefined) {
    if (!Array.isArray(data.eventQueue) || data.eventQueue.length > 4) return false;
    if (!data.eventQueue.every(id => typeof id === 'string' && !!eventById(id))) return false;
  }
  if (data.eventsSeen !== undefined) {
    if (!Array.isArray(data.eventsSeen) || data.eventsSeen.length > 24) return false;
    if (!data.eventsSeen.every(id => typeof id === 'string' && !!eventById(id))) return false;
  }
  if (data.standup !== undefined && !['pending', 'done', 'missed'].includes(String(data.standup))) return false;
  return true;
}

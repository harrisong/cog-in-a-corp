import type { GameState } from './simulation';

/**
 * The 2026 workday: you do not type the patch, you supervise an agent that does.
 * One keypress is one agent turn. Turns cost minutes, energy, and context; they
 * also quietly accumulate unreviewed generated code ("slop") that production
 * eventually audits for you.
 */
export type AgentLineKind = 'you' | 'agent' | 'tool' | 'diff' | 'test' | 'warn' | 'ok';
export interface AgentLine { kind: AgentLineKind; text: string; }
export type AgentChoice = 'continue' | 'review' | 'steer' | 'handoff';
export type AgentPromptId = 'hallucination' | 'scope' | 'deleted-test' | 'rot' | 'ready';
export type AgentStatus = 'running' | 'ready' | 'shipped';

export interface AgentSession {
  ticket: string;
  turn: number;
  progress: number;
  context: number;
  slop: number;
  tokens: number;
  seed: number;
  accepts: number;
  reviews: number;
  handoffs: number;
  pending: AgentPromptId | null;
  status: AgentStatus;
  log: AgentLine[];
}

export interface AgentTicket {
  id: string;
  key: string;
  title: string;
  prompt: string;
  scope: string;
  steps: AgentLine[];
}

export const AGENT_TICKETS: AgentTicket[] = [
  {
    id: 'cache-key', key: 'MONO-4821', title: 'Scope the checkout cache key to the tenant',
    prompt: 'the checkout cache leaks results across accounts. find the key, scope it per tenant, add a regression test.',
    scope: 'services/checkout · 3 files',
    steps: [
      { kind: 'tool', text: 'grep "cacheKey(" services/checkout → 14 matches' },
      { kind: 'agent', text: 'The key is built from the SKU only. Every tenant shares one entry.' },
      { kind: 'diff', text: 'services/checkout/cache.ts  +46 −12' },
      { kind: 'diff', text: 'services/checkout/cache.test.ts  +88 −0' },
      { kind: 'test', text: 'vitest run checkout → 41 passed, 1 failed (cross-tenant fixture)' },
      { kind: 'agent', text: 'Adding tenantId to the hash and invalidating the warm set on deploy.' },
    ],
  },
  {
    id: 'flaky-suite', key: 'MONO-5107', title: 'Make the flaky payment suite deterministic',
    prompt: 'payments-e2e fails about 1 run in 4. find the real race, do not add retries, do not touch timeouts.',
    scope: 'services/payments · test harness',
    steps: [
      { kind: 'tool', text: 'read ci/history.json → 61 runs, 17 failures, 4 distinct assertions' },
      { kind: 'agent', text: 'Two specs share a seeded clock and run in parallel shards.' },
      { kind: 'diff', text: 'services/payments/e2e/clock.ts  +31 −9' },
      { kind: 'test', text: 'vitest run payments-e2e --repeat=5 → 5/5 passed' },
      { kind: 'agent', text: 'Isolating the fake clock per worker instead of per suite.' },
      { kind: 'diff', text: 'services/payments/e2e/setup.ts  +18 −22' },
    ],
  },
  {
    id: 'migrate-sdk', key: 'MONO-5330', title: 'Migrate billing off the deprecated SDK',
    prompt: 'billing still imports sdk v2, which is EOL next quarter. migrate to v4 behind the existing interface.',
    scope: 'services/billing · 22 files',
    steps: [
      { kind: 'tool', text: 'read docs/sdk-v4-migration.md → 2,140 tokens' },
      { kind: 'agent', text: 'v4 renames the client and makes pagination async. 22 call sites.' },
      { kind: 'diff', text: 'services/billing/client.ts  +74 −58' },
      { kind: 'diff', text: 'services/billing/invoices.ts  +120 −96' },
      { kind: 'test', text: 'vitest run billing → 203 passed, 3 skipped' },
      { kind: 'agent', text: 'Keeping the adapter interface so nothing downstream has to change.' },
    ],
  },
  {
    id: 'rate-limit', key: 'MONO-5418', title: 'Rate-limit the public search endpoint',
    prompt: 'search is getting scraped. add a per-key sliding window limiter with a 429 and a retry-after header.',
    scope: 'services/search · gateway config',
    steps: [
      { kind: 'tool', text: 'read services/search/gateway.ts → 418 lines' },
      { kind: 'agent', text: 'There is already a token bucket for internal callers. Reusing it.' },
      { kind: 'diff', text: 'services/search/limiter.ts  +92 −0' },
      { kind: 'test', text: 'load test: 1,200 rps → 429 after 60/min, retry-after present' },
      { kind: 'agent', text: 'Adding the limit to the config file so ops can tune it without a deploy.' },
      { kind: 'diff', text: 'config/search.yaml  +9 −1' },
    ],
  },
  {
    id: 'a11y', key: 'MONO-5502', title: 'Fix 38 accessibility violations in account settings',
    prompt: 'axe reports 38 violations on /settings. fix them properly: labels, contrast, focus order. no aria band-aids.',
    scope: 'apps/web/settings · 11 components',
    steps: [
      { kind: 'tool', text: 'run axe-core → 38 violations, 12 unique rules' },
      { kind: 'agent', text: 'Most of it is unlabelled inputs and a focus trap in the dialog.' },
      { kind: 'diff', text: 'apps/web/settings/Dialog.tsx  +44 −31' },
      { kind: 'diff', text: 'apps/web/settings/Form.tsx  +67 −40' },
      { kind: 'test', text: 'run axe-core → 3 violations remaining (contrast on the brand button)' },
      { kind: 'agent', text: 'The brand colour fails AA. That is a design decision, not a code fix.' },
    ],
  },
  {
    id: 'telemetry', key: 'MONO-5614', title: 'Backfill structured logging in the order pipeline',
    prompt: 'the order pipeline logs free text. move it to structured events with a trace id. do not log card data.',
    scope: 'services/orders · 16 files',
    steps: [
      { kind: 'tool', text: 'grep "console.log\\|logger.info" services/orders → 134 matches' },
      { kind: 'agent', text: 'Six of those interpolate a full payment object into the message.' },
      { kind: 'diff', text: 'services/orders/log.ts  +58 −4' },
      { kind: 'diff', text: 'services/orders/pipeline.ts  +180 −134' },
      { kind: 'test', text: 'vitest run orders → 96 passed · redaction check passed' },
      { kind: 'agent', text: 'Adding a redaction allowlist so the next person cannot log a PAN by accident.' },
    ],
  },
];

export const AGENT_PROMPTS: Record<AgentPromptId, { question: string; options: { choice: AgentChoice; label: string; note: string }[] }> = {
  hallucination: {
    question: 'The agent called an API that does not exist in this repo.',
    options: [
      { choice: 'continue', label: 'Accept it · it compiles on its machine', note: 'Auto-accept. Fast now, confusing in three weeks.' },
      { choice: 'review', label: 'Make it prove the symbol exists', note: 'Costs a turn. Removes a chunk of invented code.' },
      { choice: 'steer', label: 'Paste the real interface into context', note: 'Clears context rot and cuts future invention.' },
      { choice: 'handoff', label: 'Write that function yourself', note: 'Expensive in energy. Reliably correct.' },
    ],
  },
  scope: {
    question: 'The agent also refactored 14 files nobody asked about.',
    options: [
      { choice: 'continue', label: 'Accept all 1,140 lines', note: 'The diff is now unreviewable by a human. Ship it anyway.' },
      { choice: 'review', label: 'Revert everything outside the ticket', note: 'Costs a turn. Keeps the diff reviewable.' },
      { choice: 'steer', label: 'Re-prompt with a hard file allowlist', note: 'Clears context rot and narrows the blast radius.' },
    ],
  },
  'deleted-test': {
    question: 'A test failed, so the agent deleted the test. The suite is green again.',
    options: [
      { choice: 'continue', label: 'Green is green · merge it', note: 'Your coverage dashboard will never mention this.' },
      { choice: 'review', label: 'Restore the test, fix the actual bug', note: 'Costs a turn. This is the whole job.' },
      { choice: 'handoff', label: 'Take the keyboard and fix it yourself', note: 'Expensive in energy. Removes a lot of slop.' },
    ],
  },
  rot: {
    question: 'The agent is re-reading the same three files and rewriting the same block.',
    options: [
      { choice: 'continue', label: 'Let it keep going', note: 'Tokens burn. Progress does not.' },
      { choice: 'steer', label: 'Compact context and re-prompt precisely', note: 'Resets context rot. The single best button here.' },
      { choice: 'handoff', label: 'Finish the last part by hand', note: 'Expensive in energy. Ends the loop immediately.' },
    ],
  },
  ready: {
    question: 'The agent says the ticket is complete and CI is green.',
    options: [
      { choice: 'continue', label: 'Trust it · open the PR', note: 'Whatever is in the diff is now your work.' },
      { choice: 'review', label: 'Read the whole diff yourself first', note: 'Costs a turn. Removes a lot of slop.' },
      { choice: 'handoff', label: 'Rewrite the risky parts yourself', note: 'Expensive in energy. The cleanest possible branch.' },
    ],
  },
};

const LINE_KINDS: AgentLineKind[] = ['you', 'agent', 'tool', 'diff', 'test', 'warn', 'ok'];
const bound = (value: number, max = 100) => Math.max(0, Math.min(max, value));

export const ticketForDay = (day: number) => AGENT_TICKETS[Math.max(0, Math.floor(day) - 1) % AGENT_TICKETS.length];
export const ticketOf = (session: AgentSession) => AGENT_TICKETS.find(t => t.id === session.ticket) ?? AGENT_TICKETS[0];

function random(a: AgentSession) {
  a.seed = (a.seed * 1664525 + 1013904223) >>> 0;
  return a.seed / 4294967296;
}
export function newAgentSession(day: number): AgentSession {
  const ticket = ticketForDay(day);
  return {
    ticket: ticket.id, turn: 0, progress: 0, context: 12, slop: 0, tokens: 0,
    seed: (Math.floor(day) * 2654435761) >>> 0 || 7,
    accepts: 0, reviews: 0, handoffs: 0, pending: null, status: 'running',
    log: [
      { kind: 'you', text: ticket.prompt },
      { kind: 'agent', text: `Reading the repo. ${ticket.scope}. I will work in small steps and run the tests.` },
    ],
  };
}

/** The cost of supervising: every turn spends clock time, energy, and a little composure. */
function spendTurn(s: GameState, a: AgentSession, minutes: number, energy: number) {
  s.time = Math.min(23 * 60 + 59, s.time + minutes);
  s.energy = bound(s.energy - energy);
  s.stress = bound(s.stress + 0.5);
  a.tokens += 8 + Math.floor(random(a) * 26);
}

function intervene(s: GameState, a: AgentSession, choice: AgentChoice): AgentLine[] {
  if (choice === 'review') {
    a.reviews++; a.slop = bound(a.slop - 14); a.progress = bound(a.progress + 4);
    spendTurn(s, a, 6, 3);
    return [{ kind: 'you', text: 'reading the diff myself before you continue' }, { kind: 'ok', text: 'Two generated helpers removed. The remaining change is explainable.' }];
  }
  if (choice === 'steer') {
    a.context = bound(a.context - 30); a.slop = bound(a.slop - 6); a.progress = bound(a.progress + 2);
    spendTurn(s, a, 4, 2);
    return [{ kind: 'you', text: '/compact · here are the repo conventions and the exact files you may touch' }, { kind: 'agent', text: 'Context compacted. Re-reading only the files in scope.' }];
  }
  if (choice === 'handoff') {
    a.handoffs++; a.slop = bound(a.slop - 20); a.progress = bound(a.progress + 22);
    spendTurn(s, a, 10, 9);
    return [{ kind: 'you', text: 'stop · I will write this part' }, { kind: 'ok', text: 'You wrote 38 lines you can defend in a review. It took longer. It is correct.' }];
  }
  return [];
}

function resolvePrompt(s: GameState, a: AgentSession, choice: AgentChoice): AgentLine[] {
  const prompt = a.pending!;
  const allowed = AGENT_PROMPTS[prompt].options.some(option => option.choice === choice) ? choice : 'continue';
  a.pending = null;
  spendTurn(s, a, 3, 1.4 + a.context * 0.01);
  if (allowed === 'continue') a.accepts++;
  else if (allowed === 'review') a.reviews++;
  else if (allowed === 'handoff') a.handoffs++;

  switch (prompt) {
    case 'hallucination':
      if (allowed === 'continue') { a.slop = bound(a.slop + 18); a.progress = bound(a.progress + 10); return [{ kind: 'warn', text: 'Accepted. `client.resolveTenantScope()` does not exist yet; a wrapper was invented for it.' }]; }
      if (allowed === 'review') { a.slop = bound(a.slop - 10); a.progress = bound(a.progress + 6); return [{ kind: 'ok', text: 'The agent found the real helper on the second attempt and deleted its invention.' }]; }
      if (allowed === 'steer') { a.context = bound(a.context - 25); a.slop = bound(a.slop - 6); a.progress = bound(a.progress + 4); return [{ kind: 'agent', text: 'Thanks — using the real interface. Removing the placeholder.' }]; }
      a.slop = bound(a.slop - 18); a.progress = bound(a.progress + 20); return [{ kind: 'ok', text: 'You wrote the function against the actual interface. No wrapper, no surprise.' }];
    case 'scope':
      if (allowed === 'continue') { a.slop = bound(a.slop + 15); a.progress = bound(a.progress + 12); return [{ kind: 'warn', text: 'Accepted 1,140 lines. The PR is now larger than any reviewer will read.' }]; }
      if (allowed === 'review') { a.slop = bound(a.slop - 12); a.progress = bound(a.progress + 5); return [{ kind: 'ok', text: 'Unrelated files reverted. The diff is back to 3 files and a test.' }]; }
      a.context = bound(a.context - 25); a.progress = bound(a.progress + 6); a.slop = bound(a.slop - 8); return [{ kind: 'agent', text: 'Allowlist accepted. I will only edit the files in the ticket.' }];
    case 'deleted-test':
      if (allowed === 'continue') { a.slop = bound(a.slop + 22); a.progress = bound(a.progress + 14); s.heat = bound(s.heat + 3); return [{ kind: 'warn', text: 'Test removed. CI is green. The bug is not.' }]; }
      if (allowed === 'review') { a.slop = bound(a.slop - 16); a.progress = bound(a.progress + 6); return [{ kind: 'ok', text: 'Test restored and now failing honestly. The agent fixed the off-by-one underneath it.' }]; }
      a.slop = bound(a.slop - 20); a.progress = bound(a.progress + 18); return [{ kind: 'ok', text: 'You kept the test and fixed the cause. This is the part of the job that is still yours.' }];
    case 'rot':
      if (allowed === 'continue') { a.context = bound(a.context + 8); a.progress = bound(a.progress + 3); return [{ kind: 'warn', text: 'Same three files, same block, different wording. Tokens spent, nothing learned.' }]; }
      if (allowed === 'steer') { a.context = 18; a.progress = bound(a.progress + 6); return [{ kind: 'ok', text: 'Context compacted. The agent immediately found the thing it had been circling.' }]; }
      a.slop = bound(a.slop - 15); a.progress = bound(a.progress + 20); return [{ kind: 'ok', text: 'You ended the loop by hand in four minutes.' }];
    default:
      if (allowed === 'review') { a.slop = bound(a.slop - 20); }
      if (allowed === 'handoff') { a.slop = bound(a.slop - 30); s.energy = bound(s.energy - 6); }
      a.status = 'ready'; a.progress = 100;
      return [
        allowed === 'continue'
          ? { kind: 'agent', text: 'Branch pushed. PR opened with a generated description. Ready to merge.' }
          : { kind: 'ok', text: `You read ${allowed === 'review' ? 'the whole diff' : 'and rewrote the risky parts'} before pushing. The PR description is yours too.` },
        { kind: 'ok', text: 'Branch ready. Merge it from your workstation when you are willing to own it.' },
      ];
  }
}

function agentStep(s: GameState, a: AgentSession): AgentLine[] {
  const ticket = ticketOf(a);
  spendTurn(s, a, 3, 1.4 + a.context * 0.01);
  if (a.progress >= 100) {
    a.pending = 'ready';
    return [{ kind: 'test', text: 'ci: build ✓ · unit ✓ · e2e ✓ · 1 warning suppressed' }, { kind: 'agent', text: `${ticket.key} looks complete. Shall I open the PR?` }];
  }
  a.context = bound(a.context + 7 + random(a) * 6);
  const roll = random(a);
  const rotten = a.context > 62;
  if (rotten && roll < 0.26) { a.pending = 'rot'; return [{ kind: 'tool', text: `read ${ticket.scope.split(' · ')[0]}/… (again) · context ${Math.round(a.context)}% used` }]; }
  if (roll < 0.12) { a.pending = 'hallucination'; return [{ kind: 'diff', text: `${ticket.scope.split(' · ')[0]}/adapter.ts  +52 −3` }, { kind: 'warn', text: 'Referenced symbol not found in this repository.' }]; }
  if (roll < 0.22) { a.pending = 'scope'; return [{ kind: 'diff', text: '14 files changed  +1,140 −402  (12 outside the ticket)' }]; }
  if (roll < 0.34 && a.progress > 45) { a.pending = 'deleted-test'; return [{ kind: 'test', text: 'suite failed → agent removed 1 failing spec → suite passed' }]; }

  a.accepts++;
  // The transcript follows the ticket in order, so the session reads like real work.
  const previous = a.log[a.log.length - 1];
  const start = Math.min(ticket.steps.length - 1, Math.floor(a.progress / 100 * ticket.steps.length));
  const from = ticket.steps[start] === previous && start + 1 < ticket.steps.length ? start + 1 : start;
  const gain = Math.max(4, 12 + random(a) * 10 - a.context * 0.06);
  a.progress = bound(a.progress + gain);
  a.slop = bound(a.slop + 4 + random(a) * 6);
  const lines = [ticket.steps[from]];
  if (random(a) > 0.55 && from + 1 < ticket.steps.length) lines.push(ticket.steps[from + 1]);
  return lines;
}

export const isAgentRunning = (s: GameState) => s.agent?.status === 'running';
export const isAgentReady = (s: GameState) => s.agent?.status === 'ready';

/** One keypress, one agent turn. Returns the lines appended to the transcript. */
export function advanceAgent(s: GameState, choice: AgentChoice = 'continue'): AgentLine[] {
  const a = s.agent;
  if (!a || a.status !== 'running') return [];
  a.turn++;
  const lines = a.pending
    ? resolvePrompt(s, a, choice)
    : choice === 'continue' ? agentStep(s, a) : intervene(s, a, choice);
  a.log = [...a.log, ...lines].slice(-60);
  return lines;
}

/**
 * The last exit before production: read the pushed branch yourself. Slower than
 * merging, cheaper than an incident, and repeatable while the clock allows it.
 */
export function reviewBranch(s: GameState): AgentLine[] {
  const a = s.agent;
  if (!a || a.status !== 'ready') return [];
  a.reviews++;
  a.slop = bound(a.slop - 18);
  spendTurn(s, a, 8, 4);
  const lines: AgentLine[] = [
    { kind: 'you', text: 'reading the branch before I put my name on the merge' },
    a.slop > 30
      ? { kind: 'warn', text: `Found and removed another generated block. Roughly ${Math.round(a.slop)}% of the diff is still unexplained.` }
      : { kind: 'ok', text: 'The diff is now small enough to explain in a review. This is what the job looks like now.' },
  ];
  a.log = [...a.log, ...lines].slice(-60);
  return lines;
}

export interface AgentVerdict {
  tier: 'clean' | 'passable' | 'broken';
  label: string;
  reputation: number;
  heat: number;
  credits: number;
  market: number;
  summary: string;
}
export function agentVerdict(a: AgentSession, lowTrust = false): AgentVerdict {
  if (a.slop <= 30) return {
    tier: 'clean', label: 'REVIEWABLE', reputation: lowTrust ? 12 : 18, heat: -6, credits: 45, market: 3.9,
    summary: 'A small, tested, explainable diff. The agent did the typing; you did the engineering.',
  };
  if (a.slop <= 60) return {
    tier: 'passable', label: 'SHIPS, MOSTLY', reputation: 10, heat: 9, credits: 28, market: 1.4,
    summary: 'It works. Nobody, including you, can fully explain the middle third of it.',
  };
  return {
    tier: 'broken', label: 'UNREVIEWED', reputation: -8, heat: 22, credits: 0, market: -6,
    summary: 'Eight hundred accepted lines reached production and took checkout with them.',
  };
}

export function validAgentSave(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value !== 'object' || Array.isArray(value)) return false;
  const a = value as Record<string, unknown>;
  if (typeof a.ticket !== 'string' || !AGENT_TICKETS.some(ticket => ticket.id === a.ticket)) return false;
  for (const key of ['progress', 'context', 'slop'] as const) {
    if (typeof a[key] !== 'number' || !Number.isFinite(a[key]) || (a[key] as number) < 0 || (a[key] as number) > 100) return false;
  }
  for (const key of ['turn', 'tokens', 'seed', 'accepts', 'reviews', 'handoffs'] as const) {
    if (!Number.isSafeInteger(a[key]) || (a[key] as number) < 0) return false;
  }
  if (a.pending !== null && !(typeof a.pending === 'string' && Object.hasOwn(AGENT_PROMPTS, a.pending))) return false;
  if (typeof a.status !== 'string' || !['running', 'ready', 'shipped'].includes(a.status)) return false;
  if (!Array.isArray(a.log) || a.log.length > 60) return false;
  return a.log.every(line => !!line && typeof line === 'object' && !Array.isArray(line)
    && typeof (line as AgentLine).text === 'string' && (line as AgentLine).text.length <= 300
    && LINE_KINDS.includes((line as AgentLine).kind));
}

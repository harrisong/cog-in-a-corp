# Cog in a Corp — game design & production roadmap

## 1. The pitch

**An open-world workplace satire where the office is your city, management attention is your wanted level, and your most important resource is still being a person at the end of the day.**

You are employee #0042 at Monolith Technologies, a fictional conglomerate whose mission statement is “Think big. Spend small.” Wander the campus, build real things, cultivate allies, attend questionable meetings, take shortcuts, take responsibility, change employers, or climb high enough to discover that power creates its own problems.

The goal is the systemic freedom and consequence of an urban sandbox, translated to an office: accessible spaces, readable characters, intersecting schedules, situational comedy, multiple mission solutions, and a world that reacts. The humor comes from incentives and human behavior.

### Design pillars

The long-term target is an authentic workplace simulator in the spirit of **SimCity**, experienced from inside the office. A missed review should matter because a particular colleague is waiting, their work depends on a decision, and tomorrow’s plan changes. Build from those individual causes toward team-wide patterns. Players should be able to trace a consequence back to the people, time, and choices behind it.

1. **Freedom with readable consequences.** Work, socialize, hide, explore, or exploit. Clearly communicate how actions affect other people and the workplace.
2. **Institutional absurdity, human characters.** People have needs, values, contradictions, and agency beyond their place in the org chart.
3. **Competence can be heroic.** A well-handled outage should feel as satisfying as a heist.
4. **Power changes the game.** IC, manager, and executive play are different perspectives on the same organization.
5. **A coherent living office.** Lunch plans, manager patrols, meeting schedules, desk occupancy, rumors, and incidents collide naturally.

## 2. What is playable today

The browser vertical slice includes a roofless, stylized 3D office floor and a separate explorable home apartment. Both have movement, collision, camera orbit/zoom, eleven interaction locations, seven optional daily objectives, and a persistent career state. The office includes seven animated colleagues and two manager patrols with occluded line of sight; home provides video calls and remote versions of the work activities.

### Current loop

`Badge in → standup → explore → choose interactions → clear (or ignore) the review queue → handle whatever interrupts you → manage needs / attention → finish stories → clock out → review impact and social debt → another day`

### The daily SDE office (0.3)

Three systems give the shift its own rhythm, independent of the seven stories.

**Standup** is a timed morning ritual at its own location in both environments, closing at 10:30. Options trade clock time for team trust, spirit, heat, and manager memory. Claiming "no blockers" is only punished when the agent session is actually over 40% unreviewed — the lie is the offence, not the sentence. Raising a teammate's blocker on their behalf is the highest-trust option in the game. Missing the window is charged once, at clock-out.

**The code-review queue** generates three teammate pull requests per shift from a template pool, seeded by day, guaranteeing at least one with a real defect. Approving without reading is instant and free until it is not: a rubber-stamped risky change schedules a production page roughly 55 seconds later, in the same shift, attributed to the PR key. Reading a risky change properly is the game's largest single trust reward and earns a spendable favour. Blocking a clean change over style is cheap for you and expensive for them. Reviews left open are billed at clock-out, per author.

Reviews are bidirectional. `reviewerFor` selects the colleague most willing to approve your merge, weighting a review you gave them today (+25) above raw relationship, and penalising anyone whose PR you blocked (−30). Below a combined score of 45, nobody is willing, and merging becomes a self-approval worth −6 reputation, +12 heat, and −3 team trust. This makes the social layer a hard input to the delivery layer without ever hard-blocking the player.

**Daily interruptions** are seventeen authored events filtered by workplace, two per shift, queued at generation time and fired on an elapsed-time threshold. They cover morale (cake, swag, hackathon), facilities (fire drill, coffee machine, OS update), engineering (red main, a 9.8 CVE), social (the intern's question, a colleague who is visibly ill, a reorg rumour), career (a recruiter), and calendar defence. Options are declarative `Effects` bundles plus an optional memory write, so the pool extends without new code paths.

### Teammate memory, moods, and attrition (0.3)

Relationships are no longer a single number that decays. Each colleague carries:

- A capped list of up to four **remembered events**, surfaced verbatim in their interaction panel. Specific, not summarised: *"You LGTM'd 1,384 lines of their code in forty seconds."*
- A deterministic daily **mood** — focused, blocked, burned out, energised, guarded, or done with this — derived from relationship, burnout, team spirit, and a day/id hash. Below 35 relationship the mood is forced to guarded; below 18, to done with this. Mood changes their dialogue and gates options such as raising a blocker for them.
- A **favour** balance, earned by reviewing their code carefully or covering their on-call, and spent by asking for help.

Harmful acts **spread**. `remember(state, id, note, delta, spread)` applies the full delta to the target and a smaller one to every other present colleague, writing a shared "heard how you treated X" note when the spread is material. Stealing credit, smirking, escalating, blaming in a meeting, rubber-stamping, and nit-blocking all propagate; so do credit, cover, pairing, and careful reviews.

**Attrition** is the terminal consequence. Two consecutive clock-outs at 15 relationship or below, *and* at least one remembered grievance, and a non-manager colleague resigns. They leave the 3D world and the cast, their pull requests stop appearing, and `inheritedWork` increments permanently: +18% energy drain per departure and −15 personal minutes at the start of every subsequent shift. Requiring a specific grievance keeps ambient morale decay (a long remote streak, a bad quarter) from emptying the office on its own — only treatment does that.

The seventeen events, the ten review templates, and the eleven teammate interactions are authored content behind stable interfaces. New entries are data, not code.

### Work-life scheduling (0.2)

Office, remote, and a repeating Monday/Wednesday/Friday-office hybrid week can be selected at badge-in. The calendar supports future-only schedule changes and a one-shift override. Today's location is locked; both the shift review and the planner show the next environment.

WFH starts the day with 90 additional personal minutes, +10 happiness, −8 stress, and +6 energy. The baseline personal-time budget is 120 minutes; WFH provides 210. Day-start effects are applied once, and opening a preview or resuming a save does not replay them.

At clock-out, use `strain = max(0, consecutiveHomeDays − 2, homeDaysInLastFiveShifts − 3)` for a home shift. The latest five includes the current shift; one office day cannot erase a predominantly remote recent history.

| Closing shift | Burnout | Happiness | Team trust | Team spirit |
| --- | --- | --- | --- | --- |
| Office | −10 | +3 | +5 | +7 |
| Home, no strain | +2 | 0 | 0 | 0 |
| Home, strain > 0 | +min(20, 4 + 4 × strain) | −min(26, 6 + 4 × strain) | −min(13, 3 + 2 × strain) | −min(14, 4 + 2 × strain) |

Staying until 18:00 adds +5 burnout and −5 happiness. A shutdown-boundary action spends 30 personal minutes and reduces closing burnout by 4. A team check-in spends 30 for +3 trust / +4 spirit. A personal break spends 60 for +8 happiness / −3 burnout / −8 stress. Each action is available once per shift. Metrics clamp to 0–100. Connection changes also adjust individual coworker relationships, excluding laid-off colleagues.

Burnout reduces next-day starting energy by `0.4 × burnout`, scales active energy drain by `1 + burnout / 100`, and adds stress pressure. At 60+, happiness also declines slowly during play. Team trust below 40 reduces ship recognition to +12 reputation; spirit below 40 reduces a constructive meeting to +6 influence and incident response time by 30 seconds. Hybrid schedules, breaks, boundaries, and deliberate contact support recovery.

These are authored game-balance rules for the fictional employer, not empirical claims about remote work. Work-life state is persistent and separate from daily needs. The last ten workplace choices and the completed consecutive-WFH streak survive saves, role changes, and employer changes. Legacy saves default to office work without losing their existing career state.

- Start with any of five roles; switch through the character editor.
- Action availability reflects role, prerequisites, cooldowns, time of day, and completed work.
- Menus pause the simulation. Movement and timer pressure happen between decisions.
- Stealth uses a focus-pod safe spot, a ten-second hide objective, patrol sight cones, and solid-object sight occlusion.
- Sprinting or prolonged visible idling raises manager attention; normal movement does not.
- Attention can trigger a recoverable PIP instead of an immediate game-over.
- Incident failures have consequences but are retryable.
- Day-end scoring rewards completed stories, reputation, influence, and remaining energy, and penalizes heat.

### State economy

| Resource | Purpose | Typical sources / sinks |
| --- | --- | --- |
| Energy | Movement capacity and endurance | Coffee, meals, rest / sprinting, work |
| Stress | Burnout pressure and feedback | Boundaries, rest, recovery / urgency, overtime, incidents |
| Urgency | Bathroom routing pressure | Time, coffee / bathroom |
| Heat | Management and audit attention | Reckless choices, observed sprinting or idling / cover, HR evidence, useful work |
| Reputation | Career credibility | Shipped work, incident recovery, honest review / blame, defects, misconduct |
| Influence | Organizational capital | Useful meetings, networking / promotions and spending decisions |
| Peer trust | Individual relationship state, with a written memory | Listening, pairing, credit, cover, careful reviews / smirking, scapegoating, stolen credit, rubber-stamping, ignored reviews, layoffs |
| Favours | Permission to ask for help | Careful reviews, covering on-call / asking someone to unblock you |
| Inherited work | Permanent cost of losing people | Resignations and layoffs; never removed |
| Stock | Visible organizational consequence | Reliable delivery and recovery / incidents and leaks |
| Credits | Persistent sandbox reward | Useful work, career changes, risky side choices |

Stock movement is an illustrative game economy, denominated in fictional stock dollars across presets. Credits are not a real compensation model. The prototype does not simulate employment law or actual company policy.

## 3. Original feature list mapped to delivery

| Requested idea | Vertical slice | Full-game direction |
| --- | --- | --- |
| Open-office freedom and GTA-style exploration | Navigable 3D floor, furniture collision, camera controls, map | Connected multi-building campus, transit, interiors, off-campus districts, layered traversal |
| Verbal interactions, smirks, gossip, reporting | Eleven NPC interactions with per-person memory, daily moods, favours, spreading consequences, and resignations; documented HR report | Branching dialogue, witnesses, tone, interruption, rumor provenance and distortion |
| AI slop, code reviews, leadership principles | A three-PR daily review queue with hidden defects, delayed production pages for rubber-stamping, and a merge that requires somebody willing to approve it; satirical meeting and review choices | Dependency graph, multi-repo PR queues, review SLAs, reusable fictional principles |
| Coughs and office disruption | Seventeen authored daily interruptions across morale, facilities, engineering, social, and career, filtered by workplace | Generic health / etiquette simulation, spatial sound distractions, personality-based responses |
| Weekly ceremonies and standup | A timed morning standup with a 10:30 deadline, five update choices, and a clock-out penalty for missing it | Multi-participant ceremony minigames with speaking order, interruption, and follow-through tracking |
| Vibe coding as the actual daily work | Agent console at the workstation: one ticket per shift, one keypress per agent turn, context rot, invented APIs, scope creep, deleted tests, and a merge priced by how much of the diff you can explain | Multiple concurrent agents and review queues, per-repo conventions the agent learns or ignores, team-wide slop debt, incident archaeology back to the commit that nobody read, and performance reviews that count merged lines you did not write |
| Hide from managers | Patrol cones, attention, cover, ten-second objective | Dynamic search states, hiding under desks, disguises, meeting alibis, stealth routes |
| Weekly operations / correction-of-error / design reviews | Evidence, jargon, and blame responses; recovery postmortem outcome | Scheduled, multi-participant minigames: agenda, evidence, persuasion, attention budget, follow-up ownership |
| Food choices create clans | Builders, networkers, night owls; distinct resource / relationship benefits | Diet-inclusive menus, table communities, reciprocal favors, social events and faction arcs |
| Ethnicity / culturally varied actions | Diverse editable appearances; personality-based mannerisms | Individually authored gestures, languages, backgrounds, celebrations, and preferences; identity does not prescribe a negative trait |
| Assign faces and names | Player + six named colleagues; local portrait upload on 3D faces | Full avatar creator, blendshapes, hair, wardrobe, voice, portrait framing, saveable cast presets |
| CEO / VP / senior / middle / IC roles | Select or switch all five; influence and decisions vary | Separate role campaigns, span-of-control simulation, delegation, board pressure, succession |
| Promotions and layoffs | Manager actions with stock, trust, and reputation consequences | Evidence-based promotion cases, backfills, budget constraints, team capacity, redeployment, recurring characters |
| Manager-assigned review scores | Editable 1–5 scorecards, peer evidence, trust and credibility effects | Calibration debate, disagreement, appeals, longer-term effects |
| Company affairs | Off-the-record social interaction | Optional mutual relationship arcs, conflict-of-interest dilemmas, social boundaries, gossip versus truth |
| Weekend Hong Kong music | Original “Harbour After Hours” procedural ambient loop | Original commissioned city-night / weekend soundtrack, adaptive social-scene music, properly licensed optional tracks |
| Stock changes from actions and projects | Real-time fictional stock and history chart | Delayed market response, earnings calls, guidance, RSUs, vesting, credible causal feedback |
| Free meals for overtime | Campus-specific dinner eligibility, energy versus stress | Shuttle cutoff, childcare, late-night incident meals, perks that reshape schedules |
| PIP project | Three timed deliverables with feedback cooldowns; success and failure paths | Measurable goals, manager reliability, documentation, support, appeals, team transfer |
| Country variants | Seattle, Hong Kong, London, Bengaluru labels, menus, dinner hours | Authored campuses, transport, weather, holiday calendars, localized writing and region-reviewed workplace systems |
| 跳槽 / change employers | Reputation-gated competitor offer with new day and persistent career | Interviews, referrals, competing offers, negotiation, relationships that outlast a company |
| Business-secret / customer-data misconduct | Abstract fictional secret sale with monetary and audit consequences | Narrative risk arcs using invented data tokens, audits, restitution, disciplinary outcomes |
| Company compute crypto mining | Abstract job toggle, credits, heat, audit interruption | Resource scheduling puzzle, discoverable utilization clues, fictional investigations |
| Stinginess, shares, pay reductions | Fictional frugality satire, perks, stock pressure, layoffs and pay increases | Salary versus equity, vesting cliffs, budget cuts, procurement absurdity, compensation negotiations |
| Slacking, idle mode, ranking | Deep-work idle action, manager-visible idling, day-end leaderboard | Long-term visibility versus impact economy, spoofed activity storylines, consequences of misleading metrics |
| Micromanagement and bathroom urgency | Visible attention, PIP escalation, urgency, bathrooms | Manager styles, interruption chains, privacy, accessibility accommodations |
| Hero mode saves the day | Timed checkout incident, diagnosis, rollback, verification, shared credit | Multi-stage incident sandbox, dependencies, coordination, recovery tradeoffs, prevention work |

## 4. Full-game systemic design

### NPCs

Each NPC should have separate **needs, values, skills, relationships, information, schedule, and authority**. Behavior is selected from individual traits and context. An anxious manager might over-check status; an experienced one might protect focus time. Neither is implied by appearance or national origin.

NPC decision stack:

1. Immediate needs and hazards.
2. Calendar obligations and task commitments.
3. Role priorities and personal goals.
4. Perceived events, relationship memory, and social opportunities.
5. Animation, dialogue, and navigation execution.

Use authored utility or behavior-tree logic initially. Any generative dialogue should be optional, bounded by canon and state, cacheable, and unable to grant unearned gameplay outcomes. Hand-authored writing must support the entire game without a network model dependency.

### Corporate attention

Expand heat into distinct channels: **manager attention**, **social notoriety**, and **audit exposure**. A player can be technically safe but socially disliked, or highly visible while being genuinely productive. Distinguish suspicion, evidence, and verdicts; allow rebuttal, help, repair, and alternate career paths.

### Projects and incidents

Represent projects as dependency graphs with explicit scope, quality, staffing, cost, and customer outcomes. Shortcuts alter the graph, creating future incidents rather than arbitrary punishment. Hero missions are the visible payoff; prevention and maintenance should also receive credit.

### Meetings

Three initial formats:

- **Weekly operations:** find the meaningful signal in metrics, secure ownership, cut unnecessary scope.
- **Design review:** discover a failure mode and negotiate a better design.
- **Correction of error:** reconstruct a timeline, resist scapegoating, fund preventive work.

The meeting minigame uses evidence cards, attention limits, relationships, and decision ownership. Winning means a useful outcome, not merely dominating speaking time.

### Role campaigns

- **IC:** technical work, collaboration, recognition, visibility versus focus.
- **Middle manager:** team support, hiring, coaching, delivery, upstream pressure.
- **Senior manager:** dependencies, competing teams, budgets, conflicting metrics.
- **VP:** resource allocation, strategy, reorgs, executive narratives.
- **CEO:** board expectations, sustainable economics, public narrative, organizational health.

The same incident should have different meaningful solutions at each level. Role switching must not erase the downstream people affected by prior choices.

### Progression

No single “good employee” ending. Candidate long-term outcomes include respected expert, humane leader, political climber, burned-out high earner, serial job-hopper, independent builder, and someone who simply chooses a fulfilling life outside the company.

Career progression should combine durable knowledge, relationships, reputation, material resources, and player-authored priorities. Allow recovery after setbacks.

## 5. Art and audio direction

**Prototype direction:** warm architectural diorama, muted sage carpets, wood surfaces, glass rooms, orange management accents, mint objective markers, compact readable characters, diegetic signage, restrained editorial HUD.

**Production direction:** stylized realism with strong silhouettes and expressive acting. Avoid spending the first production milestone on photorealistic faces before the core social systems work. Authored architecture, lighting, prop storytelling, facial animation, and sound will contribute more than visual density alone.

Audio layers:

- HVAC, footsteps by material, distant conversations, keyboards, coffee machines.
- Readable manager proximity and incident cues, with visual equivalents.
- Original adaptive office / after-hours / Hong Kong harbor-night themes.
- Optional licensed music only after rights and distribution requirements are secured.

## 6. Technical direction

### Current prototype

Vite + TypeScript + Three.js. The pure simulation module separates state from rendering, supports deterministic tests, and is a reference for a future engine implementation. Static hosting and no backend make iteration easy.

### AAA-scale production candidate

**Unreal Engine 5** is a strong candidate for a PC / console version with a dedicated 3D team: C++ gameplay systems, Blueprint content iteration, data assets, behavior trees / StateTree, navigation, animation tooling, scalable lighting, world partitioning, and platform profiling.

Treat this prototype as a validated design reference. It is not an automatic port. Reimplement the state rules against engine-native data and event systems after selecting the production platform and team.

Suggested production modules:

- `CareerSimulation`: personnel, roles, compensation, projects, calendar.
- `SocialSimulation`: relationships, memory, dialogue facts, rumor provenance.
- `OfficeAI`: schedules, perception, navigation, interruption, utility selection.
- `Interaction`: authored actions, availability, costs, consequences.
- `MissionDirector`: story beats, systemic objectives, recovery and branching.
- `Economy`: stock, budget, staffing, benefits, player resources.
- `Presentation`: camera, HUD, accessibility, character animation, audio.
- `Persistence`: versioned save schema, migrations, stable entity identifiers.

## 7. Milestones and acceptance gates

### A. Validate the fantasy — this vertical slice

Gate: a player can explore unaided, understand consequences, complete an incident, make a social choice, and recount an amusing emergent moment. Collect playtest feedback before adding more breadth.

### B. One excellent office day

Add proper navigation meshes, richer character animation, one authored meeting minigame, deeper performance evidence, spatial audio, repeatable project work, controller support, remappable inputs, and durable save migrations. Test pacing with players unfamiliar with the concept.

Gate: a satisfying 20–40 minute replayable day, with at least three materially different routes through its central problem.

### C. Production engine vertical slice

Select target hardware and engine, author one polished campus block, implement multi-layer attention and NPC schedules, connect project shortcuts to incidents, deliver one IC and one manager storyline, and profile on minimum-spec hardware.

Gate: demonstrable frame-time and memory budgets, stable save/load, accessibility coverage, content-creation throughput, and measured player retention through the slice.

### D. Alpha campus and career

Connect buildings, expand role campaigns and career progression, add region-specific environments, develop relationships and systemic consequences, validate economy over multi-day campaigns, and scale content tooling.

### E. Full production and release

Voice and performance capture where appropriate, final art and audio, localization, platform integration, optimization, certification, external QA, accessibility testing, and post-launch support planning.

AAA scope requires a multidisciplinary team and multi-year production planning. Establish a budget after proving content throughput and target quality with milestone C, rather than committing to a numerical budget from an untested wishlist.

## 8. Immediate playtest questions

1. Can a new player find the workstation within 60 seconds?
2. Do they understand the difference between reputation, influence, and heat?
3. Do they choose to take a break for a positive reason?
4. Is the incident satisfying without being technically obscure?
5. Does management play feel meaningfully different?
6. Which consequence surprised them in a way that still felt fair?
7. Which office joke felt human, and which felt repetitive?
8. Is the character editor creating attachment to the cast?
9. Does the next day suggest a new experiment, rather than repetition?

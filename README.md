# Cog in a Corp

**Open world. Open office. Closed roadmap.**

A playable, single-player 3D corporate-satire vertical slice. Explore a fictional Big Tech office, navigate workplace politics, and try to leave with your soul and your stock options.

This is a working browser prototype for a larger game, not a finished AAA production.

## Play online

**[Play Cog in a Corp](https://harrisong.github.io/cog-in-a-corp/)**

[Source code](https://github.com/harrisong/cog-in-a-corp) · [Deployment status](https://github.com/harrisong/cog-in-a-corp/actions/workflows/deploy-pages.yml)

## Play locally

### Open-world company district

Choose **Badge into the open world**. On your first visit, the directory briefly scans for online companies and assigns you to one. If none are visible, your browser opens the first office alone. Once inside, use **Menu → Company district** or the office elevators to see other offices, jump between them, or ask a second browser to **Found another office**. Returning players can badge straight back into their most recent company, or scan and select an older saved office. **Play a solo shift offline** keeps the original separate save.

Players on the same floor see each other’s named avatars and can wave from the directory. Walk up to a labeled lift in the lobby and press **E** to visit that office; the directory also lists destinations beyond the four physical lifts. The company’s shared launch checklist records who named a blocker, reviewed a teammate’s diff, shipped work, or restored checkout. Personal meters, NPC relationships, shift clocks and WFH apartments stay personal. Your career and location are saved per company in this browser, automatically and with **Menu → Save progress**.

Trystero uses Nostr relays for discovery and WebRTC for peer data. There is no central company database: the directory lists reachable online offices, and returning participants can reopen offices from their local replicas. A network partition can open separate first offices. Clearing browser storage removes that browser’s saves; an offline browser with no other replica cannot be recovered from the network. HTTPS (or localhost), WebRTC and connectivity to signaling relays are required for multiplayer. `VITE_COG_RELAY_URL` can point a build at your own Nostr signaling relay.

`npm run test:companies` exercises matchmaking, company travel, shared progress and resume with separate Chromium browser contexts and a local signaling fixture.

Requires Node.js 22.12+ and npm.

```bash
git clone https://github.com/harrisong/cog-in-a-corp.git
cd cog-in-a-corp
npm ci
npm run dev
```

Open **http://localhost:5174** in a current WebGL-capable browser. Desktop keyboard and mouse are recommended. Small screens also have touch movement and a tappable interaction prompt.

```bash
npm run build       # Type-check and build static production assets
npm run preview     # Serve the production build
npm test            # Consequence, timer, recovery, and save-state tests
```

Deploy `dist/` to any static web host. No backend, API keys, login, or paid game assets are required. Google Fonts is an optional visual enhancement; system fonts are used if unavailable.

### GitHub Pages deployment

Every push to `main` runs the gameplay tests, builds the production site, and publishes it to GitHub Pages using [GitHub Actions](.github/workflows/deploy-pages.yml). You can also run the deployment manually from the repository's **Actions** tab.

Repository **Settings → Pages → Build and deployment → Source** should be **GitHub Actions**. Vite uses relative asset URLs so the game works under the repository's `/cog-in-a-corp/` path.

To publish an update after making changes:

```bash
git add .
git commit -m "Update the game"
git push origin main
```

Saves belong to the browser origin. Local-development saves and the public GitHub Pages site's saves are separate.

## Continuous playbot

### Scheduled online room traffic

To test the separate coordinator-free company market, run `npm ci` and `npm run test:room-traffic` on Node 22. Optional arguments set the total writers and maximum concurrent tabs: `npm run test:room-traffic -- 32 32` tests a full mesh; `npm run test:room-traffic -- 1000 12` rotates 1,000 writers through one office. Each tab runs the game's market code over real WebRTC connections, with local discovery and isolated in-memory browser storage. The test checks each writer's row and the resulting price, stale and duplicate updates, late joins, and restoration from storage.

`.github/workflows/room-traffic.yml` runs the browserless worker for 15 minutes every four hours, at minute 37 UTC. The 201 autopilot players share a single Trystero connection. Join the room-enabled game with `?room=office-shift` during a visit. Every visit starts fresh bot shifts, promotion standings, and room stock.

The schedule takes effect when the workflow and worker are on the default branch with GitHub Actions enabled. Set the repository Actions variable `BOT_ROOM` to change the scheduled destination, or use **Actions → Scheduled room traffic → Run workflow** to choose a room for one visit. Run only one worker per room, including local workers, to avoid duplicate rosters and competing market updates. To run a bounded visit locally: `BOT_VISIT_SECONDS=900 npm run room:bots -- office-shift`.

Click **Autopilot** in the game toolbar or press **P** to let the game play your current shift. From the landing screen it resumes your save or starts with your badge settings. Click **Stop autopilot** or press **P** again to take control. This mode runs in the game tab without installing the worker and uses the ordinary game save.

With the game running locally, run `npx playwright install chromium` and `npm run playbot` in another terminal. Open **http://127.0.0.1:8080** to watch live gameplay. The bot uses keyboard movement, interacts with nearby targets, chooses available dialog actions, and ends shifts. Watching is optional. Stop with Ctrl+C.

For a cloud worker with a reachable game URL:

```bash
docker build -f Dockerfile.playbot -t cog-playbot .
docker run --restart unless-stopped -p 127.0.0.1:8080:8080 -v cog-playbot:/data \
  -e GAME_URL=https://harrisong.github.io/cog-in-a-corp/ cog-playbot
```

Use a private tunnel or authenticated ingress to reach the viewer remotely. The stream is silent, live MJPEG without playback history. Keep one worker per data volume. `PLAYBOT_DATA` (default `.playbot`) contains the persistent Chromium profile and `issues/`: one JSON ticket per distinct observed game exception, same-origin HTTP failure, or agent session failure, with timestamp and recent actions. Tickets are local files and are not posted to GitHub.

## Controls

| Control | Action |
| --- | --- |
| WASD / arrow keys | Camera-relative movement |
| Shift | Sprint; uses energy and attracts managers |
| E / click interaction prompt | Interact with nearby location or colleague |
| C | Hide near the focus pods; moving breaks cover |
| R | Code-review queue, from anywhere |
| G | Deal with the day's current interruption |
| Right mouse drag | Orbit camera |
| Mouse wheel | Zoom |
| Enter | Run the next agent turn in the coding agent console |
| J | Mission journal |
| B / calendar button | Work-life planner: office, WFH, hybrid, next-day override |
| M | Office map |
| Tab / character button | Names, portraits, appearance, role switching |
| H | Help |
| Escape | Pause / close current dialog |

Dialogs and background tabs pause simulation timers. Progress is saved locally every five seconds and after important choices. Resume starts at the entrance of your current workplace; daily progress and career state persist. Character portraits are center-cropped to 128×128 and stored locally.

## Work from home & hybrid weeks

Choose **Office**, **Work from home**, or **Hybrid** when creating your badge. Press **B** during a shift to plan future days, or change the next-shift plan from the day-end review.

- **Office:** the original explorable campus, physical manager patrols, café perks, and face-to-face connections.
- **WFH:** a separate explorable apartment with a home workstation, video-call nook, kitchen, sofa, remote incident console, people portal, review corner, bathroom, and balcony. All six stories remain playable, and coworkers can be called from the video-call nook.
- **Hybrid:** office Monday/Wednesday/Friday, home Tuesday/Thursday, repeating every five workdays. A one-day override lets you take an extra WFH day or go into the office without replacing the recurring schedule.

### The short-term win and the long-term cost

Home days start with **210 personal minutes instead of 120**, **+10 happiness**, and **−8 stress**. Short remote runs add a little boundary fatigue. From the **third consecutive WFH day**, or **four home days in the latest five shifts**, burnout grows faster and happiness, team trust, and team spirit begin to fall at clock-out. Office days reduce burnout and rebuild team connection.

These are Monolith's fictional balance rules. They create a strategic tradeoff across multiple shifts:

- Burnout lowers next-day energy, increases energy drain, and adds stress. At 60+ it also slowly drains happiness during play.
- Below 40 team trust, shipping earns 12 reputation instead of 18.
- Below 40 team spirit, an evidence-based meeting earns 6 influence instead of 12, and incident drills lose 30 seconds of coordination time.
- Spend 30 personal minutes on a **team check-in** (+3 trust, +4 spirit), 30 on a **shutdown boundary** (−4 burnout at clock-out), or 60 on **personal time** (+8 happiness, −3 burnout, −8 stress). Each can be used once per shift.
- Staying until 18:00 or later adds burnout and a happiness cost when you clock out.

The HUD and planner show all five work-life metrics. The planner and debrief preview the pending clock-out consequences. Schedule edits affect the next shift; reopening menus or reloading never reapplies today's bonus. Older saves migrate to an office schedule while retaining their career progress.

## Vibe coding, 2026 edition

Your workstation has a **coding agent console**. Each shift assigns one ticket from the backlog, and you supervise an agent that writes the code.

**Press Enter to run one agent turn.** Keep pressing and the ticket finishes on its own — that is the whole premise. Each turn costs about three minutes of the working day, some energy, and a growing share of the diff that nobody has read.

- **Ticket progress** fills over roughly 10–16 turns.
- **Context used** grows every turn. Past ~62% the agent starts re-reading the same files and rewriting the same block.
- **Unreviewed code** is the bill. Blind auto-accepting adds 4–10% per turn, plus 15–22% every time you wave through a decision.
- **Tokens** are counted, because of course they are.

The agent regularly stops and asks. Enter always takes the first option — accept — and the alternatives cost a turn but cut the damage:

| Decision | What happened | The cheap way out |
| --- | --- | --- |
| Invented API | It called a symbol that does not exist in the repo | Make it prove the symbol exists, or paste in the real interface |
| Scope creep | It also refactored 14 files nobody asked about | Revert everything outside the ticket |
| Deleted test | A test failed, so it removed the test | Restore the test and fix the actual bug |
| Context rot | Same three files, same block, different wording | Compact the context and re-prompt |
| "It's done" | CI is green and the PR is written | Read the whole diff yourself first |

Any turn, you can also **stop and read the diff**, **compact the context**, or **take the keyboard and write it yourself** — slowest, most energy, least slop.

When the branch is pushed, merging it is a separate decision at your workstation, and the reward depends on how much of it you can actually explain:

- **Under 30% unreviewed** → +18 reputation (12 with low team trust), +45 credits, the stock ticks up, and the day's shipping objective is complete.
- **30–60%** → it works, +10 reputation, +9 heat, and you cannot explain the middle third of it.
- **Over 60%** → the merge takes checkout down: −8 reputation, +22 heat, a live SEV-1 to go and fix.

Before merging, **Read the branch before you merge it** is the last exit: eight minutes and some energy for about 18% less unreviewed code, repeatable while the clock allows.

Reviewing the patch by hand and shipping it yourself is still a complete, valid path through the day. The agent is faster. It is not free.

## The daily office, as an SDE

### Standup, every morning, before 10:30

A pink marker in the open-plan floor (and a pacing rug at home) opens a fifteen-minute huddle with a hard deadline. What you say there is the day's first real decision:

| Update | What it costs | What it buys |
| --- | --- | --- |
| Name the actual blocker | 15 minutes | +4 team trust, +5 spirit, and two people offering to help |
| "No blockers, everything on track" | 12 minutes | Nothing — unless your branch is over 40% unreviewed, in which case +10 heat and a manager who remembers the sentence |
| Raise somebody else's blocker for them | 16 minutes | +18 trust with the person who would not ask |
| Commit out loud to clearing a review | 14 minutes | +3 team trust, and the social pressure that makes reviews actually happen |
| Nine minutes of chronological yesterday | 26 minutes | −5 team spirit and Devon checking his phone |

Miss the window entirely and clock-out charges **−4 team spirit, −2 team trust**, with your manager noting that nobody knew what you were doing.

### The code-review queue (`R`)

Three of your teammates' branches are waiting every shift, and at least one deserves a careful read. Who is blocked on you, and how you treat them, is the single biggest driver of the social simulation.

| Choice | Time | Consequence |
| --- | --- | --- |
| **LGTM 🚀** on a clean PR | 2 min | +4 trust. They are unblocked and it really was safe. |
| **LGTM 🚀** on a risky PR | 2 min | −10 trust, −3 to everyone who hears, and **a production page later the same shift** with your name in the approval log |
| **Actually read it** (risky) | 11 min | +16 trust, +4 reputation, a favour owed to you, and an incident that never happens |
| **Actually read it** (clean) | 11 min | +8 trust and two comments worth having |
| **Request changes — naming, mostly** | 6 min | −14 trust, −3 spirit, +4 heat; they lose a day. It does stop the bug, and they will never know. |
| **Leave it open** | 0 min | At clock-out: −5 trust per author, −2 spirit each, and a memory that they waited all day |

Reviews also run in the other direction. **Somebody has to approve your merge.** The willing reviewer is whoever you have treated best — reading their code this morning is worth more than a relationship score. With nobody willing, shipping becomes a self-approval: **−6 reputation, +12 heat, −3 team trust**.

### Teammates who remember

Before 14:00 the team demo owner can ask you to cover a pilot customer call. Agree and join from the alignment room or WFH video-call nook, draft an honest async update together, or decline. Keeping your promise takes 20 minutes, builds trust and secures the renewal (+$1.20 stock). Clocking out with an unkept promise costs trust and delays renewal (−$1.20). The written update costs 12 minutes; declining protects your time without making a promise.

Company participants share one live stock quote. Market changes from incidents, shipping, customer renewals and other decisions travel over the office’s WebRTC room. Offline peers reconcile their changes when they reconnect. Each company’s shared market starts at $142.80; pre-multiplayer personal price histories do not set its opening price. Solo games retain their personal ticker.

One review in **R** is marked **BLOCKS TEAM DEMO**. Its author needs 30 work minutes to rehearse for the 15:00 slot. Finish a careful review (or approve a genuinely clean change) by 14:30 and they can make it; finish later and they get the following morning’s make-up slot. A request for changes, an unread broken build, or no review carries the same ticket into the next shift. Check **R**, talk to the owner, or open the shift debrief to see where the handoff stands.

Every colleague keeps a short list of what you actually did, visible in their interaction panel along with the mood they are in today — *focused, blocked, burned out, energised, guarded,* or *done with this*.

- **Pair on the ugly part** — 20 minutes for −18 unreviewed code, +12 ticket progress, +14 trust. A genuine alternative to pressing Enter again.
- **Admit you are stuck** — only works if you have earned it. Spends a favour or some standing; removes a lot of slop.
- **Give them the credit in the channel** — +14 trust, +4 spirit, and it spreads.
- **Take their on-call page** — +18 trust, two favours owed, and a worse tomorrow for you.
- **Apologise for a specific thing** — clears exactly one remembered grievance.
- **Steal their work, smirk, escalate past them, blame them in the meeting** — all remembered, and all **spread to everyone else at reduced strength**. The "someone might hear" in the gossip flavour text is now literally true.

**People leave.** Two consecutive shifts at 15 trust or below *with something specific to point at* and a teammate resigns — permanently. You lose their desk, gain their tickets, and carry it forever: faster energy drain and 15 fewer personal minutes every morning, per departure. Ambient low morale alone never does this; only treatment does.

### The day interrupts you (`G`)

Twice a shift, something happens that is not on the roadmap. Seventeen authored events, filtered by whether you are at the office or at home:

cake in the kitchen · an unannounced fire drill · the good coffee machine breaking · a surprise "Strategy Refresh" all-hands · main going red on your commit · a 9.8 CVE in a library you own · the intern's genuinely good question · swag delivery · a recruiter sliding in · a meeting booked over your focus block · a colleague who is clearly ill and clearly still here · hackathon day · the doorbell during your design review · home internet dropping mid-incident · a mandatory 40-minute OS update · a reorg rumour.

Each has two or three options with different prices, and several write a line into a teammate's memory. Ignoring the banner is also an answer.

### Two small rituals at the desk

- **Rubber duck** — explain it out loud, say "oh", delete sixty lines. −8 unreviewed code, −9 stress.
- **Write the runbook nobody asked for** — 25 minutes for +5 reputation, +5 team trust, −4 heat. Nobody reads it until 03:00 on a Sunday.

### Office arcade: Harrison’s Playground

On office days, the café also has a freestanding **Harrison’s Playground** cabinet (map marker **12**). Walk up, press **E** or tap the interaction prompt, and use **Explore** on the cabinet screen to pick Snake, Pong, Keep It Running, or another game from [the live Playground](https://harrisonng.dev/playground.html). It needs an internet connection. **Leave the cabinet** returns you to the same spot and resumes your shift.

### Break-room arcade: Brew Bisect

Visit the café (or your WFH kitchen), interact, and choose **Brew Bisect**. Build #0 makes coffee and build #16 is broken. You get four CI runs to isolate the first bad commit before the queue mutinies. The shift clock pauses while you play, and **Another outage?** deals a fresh puzzle. The little duck beside the machine has been here longer than anyone.

## The first shift

1. **Say something true at standup:** get to the pink marker before 10:30.
2. **Ship useful work:** supervise the agent through the day's ticket, or inspect the AI-generated patch by hand before deploying it.
3. **Survive alignment:** choose an evidence-based plan, empty jargon, or blame-shifting.
4. **Find a lunch clan:** builders, networkers, or night owls.
5. **Hide from management:** remain in focus-pod cover for ten seconds.
6. **Be the incident hero:** diagnose and recover checkout before the timer expires.
7. **Control your narrative:** present your impact packet, or evaluate your team as a manager.

The elevator provides a daily debrief and a new shift. Activities can be completed in any order, except actions with explicit dependencies. Clocking out early is allowed.

Other interactions include gossip, smirking, meaningful conversations, pairing, giving and stealing credit, covering on-call, apologies, escalations, HR reporting, workload boundaries, bathroom breaks, coffee, overtime dinner, PIP recovery, promotions, layoffs, pay increases, changing employers, and fictional misconduct with in-game consequences.

## Roles and settings

- Individual contributor, middle manager, senior manager, VP, CEO.
- Seattle, Hong Kong, London, Bengaluru campus presets.
- The presets currently share a floor plan. They vary campus labels, menu flavor, stock labels, and dinner hours; they are not complete country-specific simulations.
- Every character can be renamed and assigned a local face image. Appearance is independent of personality and behavior.
- The music button plays **Harbour After Hours**, an original procedural ambient composition.

## Project structure

```text
src/
  data.ts              Locations, characters, roles, missions, fictional posts
  simulation.ts        Pure state, timers, consequences, availability, saves
  simulation.test.ts   Meaningful gameplay-system tests
  teammates.ts         Relationships, memory, moods, review queue, favours, attrition
  teammates.test.ts    Review consequences, gossip spread, apologies, resignations
  office.ts            Standup, daily interruptions, desk rituals
  office.test.ts       Event queueing, standup window, ritual costs, save validation
  office.css           Teammate memory panels, review queue, team debrief
  agent.ts             Coding agent sessions: tickets, turns, context rot, slop, verdicts
  agent.test.ts        Supervision, auto-accept consequences, merge tiers, save validation
  agent.css            Agent console terminal, meters, and decision cards
  work-life.ts         Schedules, WFH history, fatigue, connection, daily effects
  work-life.test.ts    Multi-day balance, recovery, migration, and anti-farming tests
  work-life.css        Work-life HUD and calendar planner
  world.ts             Three.js environment, movement, collision, patrols, map
  main.ts              UI, interactions, input, persistence, game loop
  audio.ts             Original procedural music
  style.css            Responsive HUD, badge-in screen, dialogs
scripts/
  browser-check.mjs    End-to-end playable-flow check and screenshots
docs/
  GAME_DESIGN.md       Full-game design and production roadmap
  RESEARCH.md          Blind inspiration, sources, and interpretation
```

### Browser integration check

The browser check starts and stops its own local Vite server:

```bash
npx playwright install chromium
npm run test:browser
```

The browser script checks both 3D environments, all seven objectives in each, furniture reachability, timed-menu pausing, role switching, management decisions, hybrid scheduling, one-day overrides, recovery actions, remote calls, persistence, narrow-screen layout, a full agent session driven by repeated Enter presses through to the merge, the standup window, a careful code review and the merge approval it earns, an office interruption resolved through the real UI, and gossip spreading from a smirk to an uninvolved colleague. It writes screenshots to `artifacts/`. Set `BASE_URL` to use an existing development server instead.

For level design, `?debug=1` in development exposes `window.__COG__` with read-only snapshots, render statistics, collider data, and a warp helper. This hook is removed from production builds. The integration check uses warps between rooms while separately checking keyboard movement and room interaction accessibility.

## Scope and next steps

The detailed [game design](docs/GAME_DESIGN.md) maps the entire original wishlist to this prototype and future milestones. A commercial AAA-scale version needs a dedicated production pipeline: authored environments and animation, deeper NPC AI, narrative tooling, accessibility, audio, optimization, and sustained QA.

All companies, in-game posts, and characters are fictional. [Research notes](docs/RESEARCH.md) separate anonymous workplace anecdotes from game-world inventions. Fictional data trading and compute misuse are abstract choices; the game does not access real corporate systems or customer data.

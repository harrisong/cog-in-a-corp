# Cog in a Corp

**Open world. Open office. Closed roadmap.**

A playable, single-player 3D corporate-satire vertical slice. Explore a fictional Big Tech office, navigate workplace politics, and try to leave with your soul and your stock options.

This is a working browser prototype for a larger game, not a finished AAA production.

## Play online

**[Play Cog in a Corp](https://harrisong.github.io/cog-in-a-corp/)**

[Source code](https://github.com/harrisong/cog-in-a-corp) · [Deployment status](https://github.com/harrisong/cog-in-a-corp/actions/workflows/deploy-pages.yml)

## Play locally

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

## Controls

| Control | Action |
| --- | --- |
| WASD / arrow keys | Camera-relative movement |
| Shift | Sprint; uses energy and attracts managers |
| E / click interaction prompt | Interact with nearby location or colleague |
| C | Hide near the focus pods; moving breaks cover |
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

## The first shift

1. **Ship useful work:** supervise the agent through the day's ticket, or inspect the AI-generated patch by hand before deploying it.
2. **Survive alignment:** choose an evidence-based plan, empty jargon, or blame-shifting.
3. **Find a lunch clan:** builders, networkers, or night owls.
4. **Hide from management:** remain in focus-pod cover for ten seconds.
5. **Be the incident hero:** diagnose and recover checkout before the timer expires.
6. **Control your narrative:** present your impact packet, or evaluate your team as a manager.

The elevator provides a daily debrief and a new shift. Activities can be completed in any order, except actions with explicit dependencies. Clocking out early is allowed.

Other interactions include gossip, smirking, meaningful conversations, HR reporting, workload boundaries, bathroom breaks, coffee, overtime dinner, PIP recovery, promotions, layoffs, pay increases, changing employers, and fictional misconduct with in-game consequences.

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

The browser script checks both 3D environments, all six objectives in each, furniture reachability, timed-menu pausing, role switching, management decisions, hybrid scheduling, one-day overrides, recovery actions, remote calls, persistence, narrow-screen layout, and a full agent session driven by repeated Enter presses through to the merge. It writes screenshots to `artifacts/`. Set `BASE_URL` to use an existing development server instead.

For level design, `?debug=1` in development exposes `window.__COG__` with read-only snapshots, render statistics, collider data, and a warp helper. This hook is removed from production builds. The integration check uses warps between rooms while separately checking keyboard movement and room interaction accessibility.

## Scope and next steps

The detailed [game design](docs/GAME_DESIGN.md) maps the entire original wishlist to this prototype and future milestones. A commercial AAA-scale version needs a dedicated production pipeline: authored environments and animation, deeper NPC AI, narrative tooling, accessibility, audio, optimization, and sustained QA.

All companies, in-game posts, and characters are fictional. [Research notes](docs/RESEARCH.md) separate anonymous workplace anecdotes from game-world inventions. Fictional data trading and compute misuse are abstract choices; the game does not access real corporate systems or customer data.

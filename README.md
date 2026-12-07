# Noorly: NoorI clone (DNS-level website blocker)

> **Educational clone.** Noorly is a learning project inspired by [NoorI](https://noori.fun/), which I found on [TrustMRR](https://trustmrr.com/startup/noori). It is not affiliated with or endorsed by NoorI. All code, copy and visuals are original, and all data is demo data.

## What the original does
NoorI is a porn blocker and website blocker that filters content at the network (DNS) level on iPhone, Android, Windows and Mac. Because it works at the DNS level, it covers every browser and every app, not just one extension. It offers category filters, scheduled restrictions and an accountability partner who has to approve any unlock.

## What this clone does
It's a working full-stack copy of the core product: a marketing landing page and a family "console" backed by a real filtering engine.

- **Filtering engine** (`server/src/engine.ts`): normalises a domain, matches subdomains and applies a fixed order: blocklist, then allowlist, then category filters, then active schedules, then a SafeSearch rewrite. Overnight schedules such as 23:00 to 06:00 carry into the next day correctly, using the IST clock.
- **Category filters**: Adult, Gambling, Dating, Social, Video, Gaming, News and Shopping, each with sample domains. The adult samples use the reserved `.example` TLD.
- **Blocklist / allowlist**: custom rules that cover subdomains as well.
- **Schedules**: named time windows with day picker and categories. Each one shows a 24-hour bar with a "now" marker.
- **Devices**: each device gets its own DNS ID (`xxxxxx.dns.noorly.demo`), with setup steps for iOS, iPadOS, Android, Windows, macOS and routers. Protection can be paused per device.
- **Accountability partner**: changes that tighten protection apply at once. Changes that loosen it create a request with a reason, and that request has to be approved in the Partner view.
- **Live resolver**: ask "would this load?" for any domain, on any device, either now or at a simulated time. Each query is written to the log.
- **Overview**: 24 hours of query stats with KPIs, an hourly pill-bar chart, blocked counts by reason and the most-blocked domains. The data comes from seeded synthetic traffic that the real engine decided.
- **Reset demo data** button. You can use everything without signing up.

## Design
The look combines the "Friendly startup" and "Everything rounded" styles with a "Cinematic dark" hero (inspired by refero.design), in a night-ink and lantern-gold candy palette.
- **Hero**: an interactive canvas. A googly-eyed lantern's shield deflects distraction chips while useful sites pass through. You can drag the lantern, push chips with the cursor, flick a chip into the shield, or scroll to speed up time.
- **Details**: mono HUD labels, a "Scroll to continue" cue, Lenis smooth scrolling, fade, rise and blur reveals, clip-path headline wipes, a sticky scroll story with a terminal, a marquee, a bento grid with hover morphs, a sliding pill toggle, magnetic buttons, View Transitions between console tabs and a frosted nav that shrinks on scroll.
- **Accessibility**: WCAG-AA colour pairs, keyboard focus styles, a skip link, `role="switch"` toggles and full `prefers-reduced-motion` support.

## Tech stack
- **Client**: React 19, TypeScript, Vite 6, Lenis
- **Server**: Node, Express 4, better-sqlite3 (SQLite)
- **Tests**: Vitest and Supertest, with 14 tests for the engine and the API
- **Deploy**: Vercel, with the static Vite client and Express as one Vercel Function (`api/index.ts`)

## Run locally
```bash
npm install
npm run dev        # API on :4870, web on Vite's port (proxy /api)
npm test           # engine + API tests
npm run typecheck
```
SQLite lives at `server/data/noorly.db` locally. On Vercel it lives at `/tmp/noorly.db` and is created and seeded on the first request. You can override the path with `DB_PATH`. No environment variables are required.

## Deploy on Vercel
1. Import `payaswini126/noori-clone` in Vercel and name the project **noori-clone**.
2. **Framework Preset:** Other (or whatever Vercel shows; `vercel.json` sets `"framework": null`). **Root Directory:** `./` (leave it empty; do not pick `client` or `server`). Leave the build, output and install overrides off.
3. **Environment variables:** none are required.
4. Deploy. `vercel.json` installs with `npm install`, builds only the client (`npm run build`) and serves `client/dist`. The Express app runs as one Vercel Function, `api/index.ts`, which imports `server/src/app.ts`. `/api/*` is rewritten to that function (Express still sees the `/api/...` path), and every other path falls back to `index.html`.

Because the demo database sits in `/tmp`, it resets whenever the function cold-starts.

## Live demo
https://noori-clone.vercel.app (to be imported on Vercel)

## Screenshots
| Landing | Console |
|---|---|
| ![Landing hero](docs/screenshots/landing-hero-desktop.png) | ![Overview](docs/screenshots/console-overview-desktop.png) |
| ![How it works](docs/screenshots/landing-story-desktop.png) | ![Filters](docs/screenshots/console-filters-desktop.png) |
| ![Partner](docs/screenshots/console-partner-desktop.png) | ![Resolver](docs/screenshots/console-resolver-desktop.png) |

Mobile: ![Hero mobile](docs/screenshots/landing-hero-mobile.png) ![Console mobile](docs/screenshots/console-overview-mobile.png)

## Credits
- Original product: [NoorI](https://noori.fun/)
- Found on: [TrustMRR, NoorI listing](https://trustmrr.com/startup/noori)
- Built by Payaswini N for learning and portfolio purposes. MIT licence for this code only.

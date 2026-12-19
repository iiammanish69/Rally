# RALLY.

**Multi-sport match tracking and club management.**

[Live application](https://rally.orbitat.in) · [Database setup](docs/database.md) · [Contributing](CONTRIBUTING.md)

![React](https://img.shields.io/badge/React-19-20232A?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind%20CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)

RALLY helps clubs and friends record results, manage rosters, and follow
performance over time. It supports 50 built-in games, configurable custom
scoring, and shared workspaces backed by Supabase. The mobile-first interface
includes quick match entry, detailed score sheets and a live scoreboard.
A local device mode lets developers explore the app without a cloud account.

## Application

![RALLY dashboard with fictional club results](docs/screenshots/dashboard.png)

<table>
  <tr>
    <td width="72%"><img src="docs/screenshots/rankings.png" alt="Team rankings with fictional results"></td>
    <td width="28%"><img src="docs/screenshots/mobile-record.png" alt="Match entry on a phone"></td>
  </tr>
</table>

Screenshots use fictional players and teams created in an isolated local
database. They contain no production records or account information.

## Android

![Android 8.0+](https://img.shields.io/badge/Android-8.0%2B-20232A?logo=android)
![Download APK pending](https://img.shields.io/badge/Download_APK-pending-lightgrey)
![Latest Android release pending](https://img.shields.io/badge/Latest_release-pending-lightgrey)

**1.0.0 preview · Android 8.0 and newer.** RALLY opens the existing website through
a Trusted Web Activity. Use your existing account and an updated compatible browser.
Preview builds can show a browser toolbar. A signed production download is pending.

[GitHub Releases](https://github.com/iiammanish69/Rally/releases) ·
[Build and signing instructions](android/README.md) ·
[Fictional mobile demo](docs/screenshots/mobile-record.png)

When a release is available, download its APK and checksum file, verify the hash,
then open the APK on Android. Allow installation from that source only when needed.
Install future releases over the existing signed app.

## Features

- **Match tracking** — quick entry, game and set results, detailed scoring
  sheets, badminton live scoring, edits, archives and historical snapshots.
- **Club management** — teams, player directory, editable rosters, invitations,
  private clubs, and owner, admin, editor and viewer access.
- **Analytics** — date-filtered dashboard, match history, daily calendar,
  head-to-head comparisons, team and player rankings, streaks and trends.
  Player statistics count selected participants only.
- **Shared results** — Supabase Auth, email and configurable Google sign-in,
  public read-only links, live refresh after saves, and retry/polling fallback.
- **Portability** — CSV and JSON exports, match share cards, installable PWA,
  cached signed-in history and recoverable drafts.

### Supported games

The built-in registry includes the following 50 games. Quick results and
structured score sheets share game-specific validation. Detailed score sheets
model the scoring formats supported in RALLY; they are not official tournament
rules engines for every variation of every game. Custom games support team or
player modes, configurable rounds and targets, and several outcome rules.

| Category | Games |
| --- | --- |
| Outdoor (15) | Cricket, Gully Cricket, Box Cricket, Football, Hockey, Futsal, Basketball, Volleyball, Throwball, Kabaddi, Kho-Kho, Rugby, Baseball, Handball, Dodgeball |
| Racket (6) | Badminton, Table Tennis, Squash, Pickleball, Lawn Tennis, Padel |
| Indoor (10) | Chess, Carrom, Pool, Snooker, Billiards, Bowling, Darts, Foosball, Air Hockey, Arm Wrestling |
| Casual (8) | Ludo, UNO, Monopoly, Playing Cards, Jenga, Dumb Charades, Antakshari, Tic-Tac-Toe |
| Esports (11) | BGMI, Free Fire, Valorant, CS2, EA FC (FIFA), eFootball, Call of Duty, Rocket League, Tekken, Mortal Kombat, Clash Royale |

The named games identify scoring categories. RALLY is a results tracker, not a
distribution of those games or their assets.

## Architecture

```mermaid
flowchart TD
    UI["React + TypeScript PWA"]
    Auth["Supabase Auth"]
    API["Authorized database RPCs"]
    Edge["Score validation Edge Function"]
    DB[("PostgreSQL · RLS")]
    RT["Realtime notifications"]
    Local[("PGlite · device demo")]
    UI --> Auth
    UI --> API
    UI --> Edge
    Edge --> Auth
    Edge --> DB
    API --> DB
    DB --> RT
    RT --> UI
    UI -. "No cloud configuration" .-> Local
```

Cloud records are persisted in PostgreSQL. Workspace membership and role
checks protect reads and writes. A score mutation uses stable IDs and database
transactions to prevent duplicate results and preserve historical names.
Realtime notifications trigger authorized refetches; polling and focus recovery
cover missed notifications. Unsaved drafts remain on the device.

The frontend uses Vite, React, TypeScript, Tailwind CSS, Lucide,
Framer Motion, Recharts and Luxon. The local demo runs the schema using
PGlite in browser storage. Tests use Node's built-in
test runner and PGlite.

## Repository structure

```text
rally/
├── src/
│   ├── main.tsx             # App shell, routing and club context
│   ├── pages.tsx            # Dashboard, profiles, history, analytics
│   ├── record.tsx           # Badminton entry and live scoreboard
│   ├── SportRecord.tsx      # Multi-sport match entry
│   ├── sports.ts            # Definitions for all 50 games
│   ├── engine.ts            # Scoring validation
│   ├── game.ts              # Results and rankings
│   ├── api.ts, oauth.ts     # Supabase and authentication
│   ├── sync.ts, local.ts    # Realtime and the local demo
│   └── style.css            # Responsive visual system
├── supabase/
│   ├── schema.sql           # Initial database schema and RLS
│   ├── multi.sql            # Multi-sport tables and RPCs
│   ├── public-sync.sql      # Public-link refresh notifications
│   ├── import_device.sql    # Optional legacy import
│   └── functions/
│       └── rally-score/     # Authorized server-side scoring
├── tests/                   # Scoring, auth, DB and sync tests
├── scripts/                 # Reproducible demo screenshots
├── docs/                    # Setup, screenshots, third-party notice
├── .github/workflows/       # Continuous integration
├── public/                 # App icons and PWA manifest
├── .env.example
├── netlify.toml
└── worker.js                # Service worker source
```

## Local development

Prerequisites: Node.js **24** and npm.

From a checkout of this repository:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Leave the environment
values blank for the local demo. Create two teams, add players, and record a
match. Use one demo tab at a time. Demo data stays in that browser's storage
and is not shared. Clearing site storage deletes it.

### Environment

For shared cloud functionality, create your own Supabase project and configure
these values in `.env.local`:

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | URL of your Supabase project |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Client publishable key for your project |
| `VITE_APP_ORIGIN` | Optional canonical origin for authentication and share links; defaults to the current browser origin |

Vite client variables are bundled into the application. Never set a service-role
key or OAuth secret in any of them. The repository includes no working cloud
credentials. Configure SQL, Auth, Realtime and the Edge Function using
[the database guide](docs/database.md). Do not point a test clone at a live club.

### Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Tests cover game-specific scoring, outcome calculation, role checks and
workspace isolation, public feed redaction, stable retries, revision conflicts,
archives, rankings, OAuth callback messages and synchronization recovery.
Database tests use an isolated embedded PostgreSQL instance. The endpoint
tests use controlled Auth and database responses. Real provider authentication,
separate-account integration and mobile hardware need a configured disposable
cloud project for end-to-end testing.

GitHub Actions runs installation, lint, type checking, tests and build on pushes
to main and pull requests. No cloud secrets are needed. The production build
can be served with `npx vite preview` or deployed using `netlify.toml`.

To regenerate the documentation images with a fresh fictional club:

```sh
npx playwright-core install chromium
npm run screenshots
```

Alternatively set `CHROMIUM_PATH` to a locally installed Chromium executable.
The script uses a loopback-only dev server and an ephemeral browser context.

## Roadmap

- Paginated history and incremental analytics for larger clubs.
- More sport-specific rule variants and tournament formats.
- Expanded real-device coverage and network-recovery testing.
- Improved offline write queue and finer-grained conflict resolution.

## Contributing and licence

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and review guidance.

No open-source licence has been selected for the RALLY application source.
Publication does not itself grant a general licence to reuse or redistribute it.
Dependencies retain their respective licences, including the
[Inter font (SIL Open Font License)](docs/licenses/Inter-OFL.txt).

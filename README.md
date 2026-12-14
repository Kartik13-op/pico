# Pico

Pico is a browser-based local and online multiplayer party console featuring 25 quick-play 2D games across board classics, word puzzles, drawing games, and real-time arena duels. Built with React, TypeScript, Vite, and Meta's Astryx design system, it supports 1 to 4 players on a single keyboard or touch screen and up to 7 players in online rooms powered by Cloudflare Workers and Durable Objects.

Live application: [https://pico.hikartik.workers.dev/](https://pico.hikartik.workers.dev/)

## Interface Previews

### Horizontal Console Home

![Pico Horizontal Home Console](docs/screenshots/home-console.svg)

### Game Library

![Pico Game Library](docs/screenshots/game-library.svg)

### Online Room Lobby

![Pico Online Room Lobby](docs/screenshots/online-lobby.svg)

## Features

- **Horizontal Console Layout**: Landscape-first interface with automatic orientation prompting when viewed in a narrow or vertical viewport.
- **Couch & Split-Screen Play (1–4 Players)**: Shared-keyboard bindings, bots, 2v2 team support on compatible titles, and 45-degree snapped touch sticks so mobile and desktop players compete fairly.
- **Online Multiplayer Rooms (Up to 7 Players)**: Host whitelisted (publicly discoverable) or private code-only rooms with optional passcodes, 7-color avatar reservation, in-lobby chat, and spectator views.
- **Customizable Avatars**: Seven distinct color themes (Coral, Sky, Butter, Mint, Lavender, Peach, Berry) and five geometric shapes stored locally and synced across rooms.
- **25 Built-In Games**: Includes solo and 1–4 player couch games, cross-device online games, and three 2–7 player online-exclusive party games.

## Game Catalog

| Game | Genre | Local Players | Online Players | Controls |
| :--- | :--- | :--- | :--- | :--- |
| Sumo Bump | Party Reflex | 1–4 (Teams / Bots) | 2–4 | 45° Stick / Keys |
| Color Splash | Party Reflex | 1–4 (Teams / Bots) | 2–4 | 45° Stick / Keys |
| Emoji Memory | Word & Puzzle | 1–4 (Bots) | 2–4 | Tap / Mouse |
| Flappy Duel | Party Reflex | 1–4 (Bots) | — | Tap Zones / Keys |
| Crown Tag | Party Reflex | 1–4 (Bots) | 2–7 | 45° Stick / Keys |
| Berry Catch | Party Reflex | 1–4 (Bots) | 2–4 | 45° Stick / Keys |
| Crumble Hex | Action & Duel | 1–4 (Bots) | 2–7 | 45° Stick / Keys |
| Cozy Squares | Board & Classic | 1–4 (Bots) | 2–4 | Tap / Mouse |
| Ludo | Board & Classic | 1–4 (Teams / Bots) | 2–4 | Tap / Mouse |
| Wordy | Word & Puzzle | 1 | 2–7 | Tap / Keyboard |
| Draw & Tell | Online Drawing | — | 2–7 (Online Only) | Draw / Type |
| Secret Spy | Online Mystery | — | 3–7 (Online Only) | Chat / Vote |
| Caption Clash | Online Comedy | — | 2–7 (Online Only) | Type / Vote |
| Air Hockey | Action & Duel | 1–4 (Teams / Bots) | — | Drag / Stick / Keys |
| Cozy Pool | Board & Classic | 1–2 (Bots) | — | Drag / Mouse |
| Carrom | Board & Classic | 1–2 (Bots) | 2 | Drag / Mouse |
| Archery Duel | Action & Duel | 1–2 (Bots) | 2 | Drag / Keys |
| Sub Hunt | Board & Classic | 1–4 (Bots) | 2–7 | Tap / Mouse |
| Chess | Board & Classic | 1–2 (Bots) | 2 | Tap / Mouse |
| Blaster Maze | Action & Duel | 1–4 (Teams / Bots) | 2–7 | 45° Stick / Keys |
| Tail Train | Action & Duel | 1–4 (Bots) | 2–7 | 45° Stick / Keys |
| Bomb Pass | Party Reflex | 1–4 (Bots) | 2–7 | 45° Stick / Keys |
| Cozy Freeze | Party Reflex | 1–4 (Bots) | 2–7 | Hold / Keys |
| Drop Four | Board & Classic | 1–2 (Bots) | 2 | Tap / Mouse |
| Snap Reflex | Party Reflex | 1–4 (Bots) | 2–7 | Tap / Keys |

## Controls

### Shared Keyboard (Local 1–4 Players)

| Seat | Color Theme | Movement | Action |
| :--- | :--- | :--- | :--- |
| Player 1 | Coral | `W` `A` `S` `D` | `Q` |
| Player 2 | Sky | `T` `F` `G` `H` | `R` |
| Player 3 | Butter | `I` `J` `K` `L` | `U` |
| Player 4 | Mint | `Arrow Keys` | `Right Ctrl` |

### Touch Controls

- **Corner Sticks**: Action games snap touch joystick input to 45-degree increments (8 directions) to match keyboard movement parity.
- **Direct Input**: Turn-based board games, card games, and puzzle grids respond to direct tap or drag gestures.

## Architecture

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, and Meta Astryx (`@astryxdesign/core`, `@astryxdesign/theme-neutral`).
- **Local Development Server**: Express + `ws` (`server.ts`) serving the Vite middleware and same-origin `/ws` WebSocket room synchronization on port `3000`.
- **Production Room Server**: Cloudflare Worker (`workers/room-server/`) routing room codes to Durable Objects (`ROOMS`), configured via `VITE_ROOM_SERVER_URL`.
- **Discoverability & Legal Pages**: Static `public/llms.txt`, `public/robots.txt`, and `public/sitemap.xml` plus an in-app Terms of Service, EULA, and Privacy modal displayed on Online Room entry.

## Local Development

### Prerequisites

- Node.js 20 or newer
- npm

### Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. Start local dev server (Vite + local Express/ws server on port 3000)
npm run dev

# 3. Typecheck
npm run lint

# 4. Run game logic unit tests
npx tsx --test src/game/*.test.ts

# 5. Build production static bundle
npm run build
```

### Environment Variables

See `.env.example` for available configuration:

- `VITE_ROOM_SERVER_URL` (optional): Base URL of your deployed Cloudflare Worker room server (for example `https://pico-room-server.<account>.workers.dev`). Leave unset during local development to use the built-in same-origin `/ws` server.

### Deploying the Cloudflare Room Worker

The production multiplayer backend lives under `workers/room-server/`:

1. Update `ALLOWED_ORIGIN` in `workers/room-server/wrangler.jsonc` to match your frontend origin.
2. Authenticate Wrangler and deploy from `workers/room-server/`:

```bash
npx wrangler deploy
```

3. Set `VITE_ROOM_SERVER_URL` in your frontend build environment to the deployed Worker URL and run `npm run build`.

## Documentation & Policies

- [Contributing Guide](.github/CONTRIBUTING.md)
- [Code of Conduct](.github/CODE_OF_CONDUCT.md)
- [Security Policy](.github/SECURITY.md)

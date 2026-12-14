# Contributing to Pico

Contributions, bug reports, and new game ideas are welcome. Please review these guidelines before opening an issue or pull request.

## Prerequisites

- Node.js 20+
- npm

## Development Setup

```bash
npm install
npm run dev
```

The development server runs at `http://localhost:3000` using `server.ts`, which serves both the Vite frontend and a local `/ws` WebSocket server for multiplayer testing without requiring Cloudflare Worker deployment.

## Verification Checklist

Run these checks before opening a pull request:

```bash
# TypeScript typechecking
npm run lint

# Game logic and store unit tests
npx tsx --test src/game/*.test.ts

# Production static bundle build
npm run build
```

## Project Structure

- `src/components/`: Console views, dialogs, avatar studio, and shared UI built on Meta Astryx (`@astryxdesign/core` and `@astryxdesign/theme-neutral`).
- `src/components/games/`: Interactive game renderers and loops for all 25 titles.
- `src/game/`: Deterministic game rules, physics helpers, avatar storage, and unit tests.
- `src/hooks/`: Room networking (`useOnlineRoom.ts`), input handling, and audio utilities.
- `src/types/pico.ts`: Shared game catalog metadata, player color themes, and multiplayer message types.
- `server.ts`: Local Express + WebSocket development server.
- `workers/room-server/`: Cloudflare Worker and Durable Object room server for production deployments.

## UI & Gameplay Guidelines

- Maintain the horizontal landscape-first console layout and light Astryx theme tokens (`@astryxdesign/core` + `@astryxdesign/theme-neutral`).
- Preserve 45-degree snapped corner joysticks on touch devices for real-time action games so mobile and keyboard controls stay balanced.
- Keep `server.ts` and `workers/room-server/src/index.js` message contracts in sync whenever modifying online room protocol payloads.
- Add or update unit tests under `src/game/*.test.ts` when changing pure game logic or physics.

## Pull Request Process

1. Create a focused branch from `main`.
2. Keep changes scoped to a single feature, game, or bug fix.
3. Fill out the pull request template with testing details and screenshots for visual changes.
4. Ensure `npm run lint`, unit tests, and `npm run build` pass without warnings or errors.

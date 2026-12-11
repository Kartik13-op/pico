// Authentic 15x15 Classic Ludo Rules & Geometry
// Player seats: 0 = Red (Bottom-Left), 1 = Blue (Top-Left), 2 = Yellow (Top-Right), 3 = Green (Bottom-Right)

export interface GridPos {
  r: number;
  c: number;
}

// 52 outer track cells clockwise starting from Red's exit square (13, 6)
export const LUDO_TRACK: GridPos[] = [
  // Up left side of bottom arm -> (9,6)
  { r: 13, c: 6 }, { r: 12, c: 6 }, { r: 11, c: 6 }, { r: 10, c: 6 }, { r: 9, c: 6 },
  // Left arm bottom row going left -> (8,0)
  { r: 8, c: 5 }, { r: 8, c: 4 }, { r: 8, c: 3 }, { r: 8, c: 2 }, { r: 8, c: 1 }, { r: 8, c: 0 },
  // Turn corner
  { r: 7, c: 0 },
  // Left arm top row going right -> (6,5)
  { r: 6, c: 0 }, { r: 6, c: 1 }, { r: 6, c: 2 }, { r: 6, c: 3 }, { r: 6, c: 4 }, { r: 6, c: 5 },
  // Top arm left col going up -> (0,6)
  { r: 5, c: 6 }, { r: 4, c: 6 }, { r: 3, c: 6 }, { r: 2, c: 6 }, { r: 1, c: 6 }, { r: 0, c: 6 },
  // Turn corner
  { r: 0, c: 7 },
  // Top arm right col going down -> (5,8)
  { r: 0, c: 8 }, { r: 1, c: 8 }, { r: 2, c: 8 }, { r: 3, c: 8 }, { r: 4, c: 8 }, { r: 5, c: 8 },
  // Right arm top row going right -> (6,14)
  { r: 6, c: 9 }, { r: 6, c: 10 }, { r: 6, c: 11 }, { r: 6, c: 12 }, { r: 6, c: 13 }, { r: 6, c: 14 },
  // Turn corner
  { r: 7, c: 14 },
  // Right arm bottom row going left -> (8,9)
  { r: 8, c: 14 }, { r: 8, c: 13 }, { r: 8, c: 12 }, { r: 8, c: 11 }, { r: 8, c: 10 }, { r: 8, c: 9 },
  // Bottom arm right col going down -> (14,8)
  { r: 9, c: 8 }, { r: 10, c: 8 }, { r: 11, c: 8 }, { r: 12, c: 8 }, { r: 13, c: 8 }, { r: 14, c: 8 },
  // Turn corner back to start
  { r: 14, c: 7 },
];

export const START_TRACK_INDEX = [0, 13, 26, 39];

export const SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

// Home stretch (progress 51..56, where 56 is center finish triangle)
export const HOME_STRETCH: GridPos[][] = [
  // Seat 0 Red (bottom up)
  [{ r: 13, c: 7 }, { r: 12, c: 7 }, { r: 11, c: 7 }, { r: 10, c: 7 }, { r: 9, c: 7 }, { r: 8, c: 7 }],
  // Seat 1 Blue (left right)
  [{ r: 7, c: 1 }, { r: 7, c: 2 }, { r: 7, c: 3 }, { r: 7, c: 4 }, { r: 7, c: 5 }, { r: 7, c: 6 }],
  // Seat 2 Yellow (top down)
  [{ r: 1, c: 7 }, { r: 2, c: 7 }, { r: 3, c: 7 }, { r: 4, c: 7 }, { r: 5, c: 7 }, { r: 6, c: 7 }],
  // Seat 3 Green (right left)
  [{ r: 7, c: 13 }, { r: 7, c: 12 }, { r: 7, c: 11 }, { r: 7, c: 10 }, { r: 7, c: 9 }, { r: 7, c: 8 }],
];

// Yard slot coordinates (row, col) for each seat's 4 tokens
export const YARD_SLOTS: GridPos[][] = [
  // Seat 0 Red (bottom-left 6x6: rows 9..14, cols 0..5)
  [{ r: 10.7, c: 1.7 }, { r: 10.7, c: 3.3 }, { r: 12.3, c: 1.7 }, { r: 12.3, c: 3.3 }],
  // Seat 1 Blue (top-left 6x6: rows 0..5, cols 0..5)
  [{ r: 1.7, c: 1.7 }, { r: 1.7, c: 3.3 }, { r: 3.3, c: 1.7 }, { r: 3.3, c: 3.3 }],
  // Seat 2 Yellow (top-right 6x6: rows 0..5, cols 9..14)
  [{ r: 1.7, c: 10.7 }, { r: 1.7, c: 12.3 }, { r: 3.3, c: 10.7 }, { r: 3.3, c: 12.3 }],
  // Seat 3 Green (bottom-right 6x6: rows 9..14, cols 9..14)
  [{ r: 10.7, c: 10.7 }, { r: 10.7, c: 12.3 }, { r: 12.3, c: 10.7 }, { r: 12.3, c: 12.3 }],
];

export interface LudoToken {
  seat: number;
  index: number;
  // -1 = in yard, 0..50 = shared track steps from seat start, 51..56 = home stretch (56 = finished)
  progress: number;
}

export interface LudoPlayerConfig {
  seat: number;
  active: boolean;
  isBot: boolean;
}

export interface LudoState {
  players: LudoPlayerConfig[];
  tokens: LudoToken[];
  turnSeat: number;
  dice: number | null;
  phase: 'roll' | 'move' | 'gameover';
  winnerSeat: number | null;
  lastEvent: string;
}

export function createInitialLudoState(configs: LudoPlayerConfig[]): LudoState {
  const tokens: LudoToken[] = [];
  for (const p of configs) {
    if (!p.active) continue;
    for (let i = 0; i < 4; i++) {
      tokens.push({ seat: p.seat, index: i, progress: -1 });
    }
  }
  const firstActive = configs.find((p) => p.active)?.seat ?? 0;
  return {
    players: configs,
    tokens,
    turnSeat: firstActive,
    dice: null,
    phase: 'roll',
    winnerSeat: null,
    lastEvent: 'Roll the die to begin',
  };
}

export function getTokenBoardCoord(token: LudoToken): GridPos {
  if (token.progress < 0) {
    return YARD_SLOTS[token.seat][token.index];
  }
  if (token.progress <= 50) {
    const idx = (START_TRACK_INDEX[token.seat] + token.progress) % 52;
    return LUDO_TRACK[idx];
  }
  const homeIdx = Math.min(5, token.progress - 51);
  return HOME_STRETCH[token.seat][homeIdx];
}

export function getTrackIndex(seat: number, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_TRACK_INDEX[seat] + progress) % 52;
}

export function getMovableTokenIndices(state: LudoState): number[] {
  if (state.phase !== 'move' || state.dice === null) return [];
  const dice = state.dice;
  const movable: number[] = [];

  for (const t of state.tokens) {
    if (t.seat !== state.turnSeat) continue;
    if (t.progress === -1) {
      if (dice === 6) movable.push(t.index);
    } else if (t.progress < 56 && t.progress + dice <= 56) {
      movable.push(t.index);
    }
  }
  return movable;
}

function getNextActiveSeat(players: LudoPlayerConfig[], current: number): number {
  for (let offset = 1; offset <= 4; offset++) {
    const cand = (current + offset) % 4;
    if (players.some((p) => p.seat === cand && p.active)) return cand;
  }
  return current;
}

export function rollLudoDice(state: LudoState, fixedRoll?: number): LudoState {
  if (state.phase !== 'roll') return state;
  const roll = fixedRoll ?? Math.floor(Math.random() * 6) + 1;
  const temp: LudoState = { ...state, dice: roll, phase: 'move' };
  const movable = getMovableTokenIndices(temp);

  if (movable.length === 0) {
    const nextSeat = getNextActiveSeat(state.players, state.turnSeat);
    return {
      ...state,
      dice: roll,
      phase: 'roll',
      turnSeat: nextSeat,
      lastEvent: `Rolled ${roll} — no moves`,
    };
  }

  return {
    ...temp,
    lastEvent: `Rolled ${roll} — pick a token`,
  };
}

export function moveLudoToken(
  state: LudoState,
  tokenIndex: number,
): { nextState: LudoState; captured: boolean; finishedToken: boolean } {
  if (state.phase !== 'move' || state.dice === null) {
    return { nextState: state, captured: false, finishedToken: false };
  }
  const dice = state.dice;
  const movable = getMovableTokenIndices(state);
  if (!movable.includes(tokenIndex)) {
    return { nextState: state, captured: false, finishedToken: false };
  }

  const nextTokens = state.tokens.map((t) => ({ ...t }));
  const moving = nextTokens.find((t) => t.seat === state.turnSeat && t.index === tokenIndex);
  if (!moving) return { nextState: state, captured: false, finishedToken: false };

  if (moving.progress === -1) {
    moving.progress = 0;
  } else {
    moving.progress += dice;
  }

  let captured = false;
  const landedTrackIdx = getTrackIndex(moving.seat, moving.progress);
  if (landedTrackIdx !== null && !SAFE_TRACK_INDICES.has(landedTrackIdx)) {
    for (const other of nextTokens) {
      if (other.seat === moving.seat) continue;
      const otherIdx = getTrackIndex(other.seat, other.progress);
      if (otherIdx === landedTrackIdx) {
        other.progress = -1;
        captured = true;
      }
    }
  }

  const finishedToken = moving.progress === 56;
  const allFinished = nextTokens
    .filter((t) => t.seat === state.turnSeat)
    .every((t) => t.progress === 56);

  if (allFinished) {
    return {
      nextState: {
        ...state,
        tokens: nextTokens,
        phase: 'gameover',
        winnerSeat: state.turnSeat,
        lastEvent: 'All tokens home!',
      },
      captured,
      finishedToken,
    };
  }

  const bonusTurn = dice === 6 || captured || finishedToken;
  const nextSeat = bonusTurn ? state.turnSeat : getNextActiveSeat(state.players, state.turnSeat);

  return {
    nextState: {
      ...state,
      tokens: nextTokens,
      turnSeat: nextSeat,
      dice: null,
      phase: 'roll',
      lastEvent: captured
        ? 'Captured! Bonus roll'
        : finishedToken
          ? 'Home! Bonus roll'
          : dice === 6
            ? 'Rolled 6! Bonus roll'
            : 'Next player roll',
    },
    captured,
    finishedToken,
  };
}

export function pickLudoBotToken(state: LudoState): number | null {
  const movable = getMovableTokenIndices(state);
  if (movable.length === 0) return null;

  let bestIdx = movable[0];
  let bestScore = -Infinity;

  for (const idx of movable) {
    const tok = state.tokens.find((t) => t.seat === state.turnSeat && t.index === idx)!;
    const { nextState, captured, finishedToken } = moveLudoToken(state, idx);
    let score = 0;
    if (nextState.winnerSeat === state.turnSeat) score += 1000;
    if (captured) score += 200;
    if (finishedToken) score += 150;
    if (tok.progress === -1) score += 90; // Leave yard on 6
    const nextProg = tok.progress === -1 ? 0 : tok.progress + (state.dice ?? 0);
    const landedIdx = getTrackIndex(tok.seat, nextProg);
    if (landedIdx !== null && SAFE_TRACK_INDICES.has(landedIdx)) score += 45;
    score += nextProg;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

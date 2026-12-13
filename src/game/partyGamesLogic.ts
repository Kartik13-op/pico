export const SPY_WORD_PAIRS: Array<[string, string]> = [
  ['Pizza', 'Burger'],
  ['Coffee', 'Tea'],
  ['Pancake', 'Waffle'],
  ['Cat', 'Dog'],
  ['Beach', 'Pool'],
  ['Guitar', 'Piano'],
  ['Soccer', 'Basketball'],
  ['Apple', 'Pear'],
  ['Ice Cream', 'Milkshake'],
  ['Camping', 'Picnic'],
  ['Bicycle', 'Scooter'],
  ['Sun', 'Moon'],
  ['Sushi', 'Ramen'],
  ['Donut', 'Cupcake'],
  ['Library', 'Bookstore'],
  ['Train', 'Bus'],
  ['Snow', 'Rain'],
  ['Honey', 'Syrup'],
  ['Lemon', 'Lime'],
  ['Backpack', 'Suitcase'],
  ['Cinema', 'Theater'],
  ['Candle', 'Flashlight'],
  ['Cookie', 'Brownie'],
  ['Jacket', 'Sweater'],
];

export function pickSpyWordPair(rng: () => number = Math.random): {
  agentWord: string;
  spyWord: string;
} {
  const pair = SPY_WORD_PAIRS[Math.floor(rng() * SPY_WORD_PAIRS.length)] || SPY_WORD_PAIRS[0];
  const flip = rng() >= 0.5;
  return flip
    ? { agentWord: pair[1], spyWord: pair[0] }
    : { agentWord: pair[0], spyWord: pair[1] };
}

export function pickAvailableColorIndex(
  usedColors: Iterable<number>,
  preferred?: number,
  totalColors = 7,
): number {
  const used = new Set<number>();
  for (const c of usedColors) {
    if (Number.isInteger(c) && c >= 0 && c < totalColors) used.add(c);
  }
  if (
    typeof preferred === 'number' &&
    Number.isInteger(preferred) &&
    preferred >= 0 &&
    preferred < totalColors &&
    !used.has(preferred)
  ) {
    return preferred;
  }
  for (let i = 0; i < totalColors; i++) {
    if (!used.has(i)) return i;
  }
  return typeof preferred === 'number' && Number.isInteger(preferred)
    ? ((preferred % totalColors) + totalColors) % totalColors
    : 0;
}

export const SPY_LOCATIONS: string[] = [
  'Cozy Bakery',
  'Space Station',
  'Ocean Aquarium',
  'Pixel Arcade',
  'Pirate Ship',
  'Rooftop Cinema',
  'Snowy Ski Lodge',
  'Botanical Dome',
  'Night Food Market',
  'Deep Submarine',
  'Treehouse Cafe',
  'Moon Observatory',
  'Tropical Island',
  'Music Festival',
  'Art Museum',
  'Candy Factory',
];

export const QUIP_PROMPTS: string[] = [
  'The worst password to shout across a quiet library.',
  'What your pet is secretly thinking at 3:00 AM.',
  'A terrible flavor for a birthday cake.',
  'The weirdest item to discover inside a pirate treasure chest.',
  'A polite excuse for accidentally eating someone else’s lunch.',
  'The worst superpower you could possibly wake up with.',
  'What aliens write in their 1-star review of Earth.',
  'A funny name for a tiny turtle wearing a crown.',
  'What really happens behind closed doors at the Cozy Bakery.',
  'The worst possible prize inside a cereal box.',
  'A dramatic movie title about losing your house keys.',
  'What a squirrel orders if it walks into a coffee shop.',
  'The first rule of the Secret Blanket Fort Club.',
  'A wildly unhelpful tip on a loading screen.',
  'What robots gossip about while humans are sleeping.',
  'A suspicious reason to carry a giant umbrella indoors.',
];

export interface DotsBoardState {
  size: number; // number of boxes per side (4 or 5)
  hEdges: (number | null)[][]; // (size + 1) rows x size cols
  vEdges: (number | null)[][]; // size rows x (size + 1) cols
  boxes: (number | null)[][]; // size x size
}

export function createDotsBoard(size: number): DotsBoardState {
  return {
    size,
    hEdges: Array.from({ length: size + 1 }, () => Array.from({ length: size }, () => null)),
    vEdges: Array.from({ length: size }, () => Array.from({ length: size + 1 }, () => null)),
    boxes: Array.from({ length: size }, () => Array.from({ length: size }, () => null)),
  };
}

export function countBoxSides(
  board: DotsBoardState,
  r: number,
  c: number,
): number {
  let sides = 0;
  if (board.hEdges[r][c] !== null) sides++;
  if (board.hEdges[r + 1][c] !== null) sides++;
  if (board.vEdges[r][c] !== null) sides++;
  if (board.vEdges[r][c + 1] !== null) sides++;
  return sides;
}

export function applyDotsEdge(
  board: DotsBoardState,
  kind: 'h' | 'v',
  r: number,
  c: number,
  seat: number,
): { valid: boolean; completedBoxes: number; nextBoard: DotsBoardState } {
  const { size } = board;
  if (kind === 'h') {
    if (r < 0 || r > size || c < 0 || c >= size || board.hEdges[r][c] !== null) {
      return { valid: false, completedBoxes: 0, nextBoard: board };
    }
  } else {
    if (r < 0 || r >= size || c < 0 || c > size || board.vEdges[r][c] !== null) {
      return { valid: false, completedBoxes: 0, nextBoard: board };
    }
  }

  const nextBoard: DotsBoardState = {
    size,
    hEdges: board.hEdges.map((row) => [...row]),
    vEdges: board.vEdges.map((row) => [...row]),
    boxes: board.boxes.map((row) => [...row]),
  };

  if (kind === 'h') nextBoard.hEdges[r][c] = seat;
  else nextBoard.vEdges[r][c] = seat;

  let completedBoxes = 0;
  const checkBox = (br: number, bc: number) => {
    if (br < 0 || br >= size || bc < 0 || bc >= size) return;
    if (nextBoard.boxes[br][bc] !== null) return;
    if (countBoxSides(nextBoard, br, bc) === 4) {
      nextBoard.boxes[br][bc] = seat;
      completedBoxes += 1;
    }
  };

  if (kind === 'h') {
    checkBox(r - 1, c);
    checkBox(r, c);
  } else {
    checkBox(r, c - 1);
    checkBox(r, c);
  }

  return { valid: true, completedBoxes, nextBoard };
}

export function pickSmartDotsBotMove(
  board: DotsBoardState,
  rng: () => number = Math.random,
): { kind: 'h' | 'v'; r: number; c: number } | null {
  const { size } = board;
  const openMoves: Array<{ kind: 'h' | 'v'; r: number; c: number; completes: number; createsThird: boolean }> = [];

  for (let r = 0; r <= size; r++) {
    for (let c = 0; c < size; c++) {
      if (board.hEdges[r][c] !== null) continue;
      const top = r > 0 ? countBoxSides(board, r - 1, c) : 0;
      const bot = r < size ? countBoxSides(board, r, c) : 0;
      const completes = (top === 3 ? 1 : 0) + (bot === 3 ? 1 : 0);
      const createsThird = (r > 0 && top === 2) || (r < size && bot === 2);
      openMoves.push({ kind: 'h', r, c, completes, createsThird });
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size; c++) {
      if (board.vEdges[r][c] !== null) continue;
      const left = c > 0 ? countBoxSides(board, r, c - 1) : 0;
      const right = c < size ? countBoxSides(board, r, c) : 0;
      const completes = (left === 3 ? 1 : 0) + (right === 3 ? 1 : 0);
      const createsThird = (c > 0 && left === 2) || (c < size && right === 2);
      openMoves.push({ kind: 'v', r, c, completes, createsThird });
    }
  }

  if (openMoves.length === 0) return null;

  const finishers = openMoves.filter((m) => m.completes > 0);
  if (finishers.length > 0) {
    finishers.sort((a, b) => b.completes - a.completes);
    return finishers[0];
  }

  const safe = openMoves.filter((m) => !m.createsThird);
  const pool = safe.length > 0 ? safe : openMoves;
  return pool[Math.floor(rng() * pool.length)];
}

export const C4_ROWS = 6;
export const C4_COLS = 7;

export function createConnect4Board(): (number | null)[][] {
  return Array.from({ length: C4_ROWS }, () => Array.from({ length: C4_COLS }, () => null));
}

export function dropConnect4Disc(
  board: (number | null)[][],
  col: number,
  seat: number,
): { valid: boolean; row: number; nextBoard: (number | null)[][] } {
  if (col < 0 || col >= C4_COLS) {
    return { valid: false, row: -1, nextBoard: board };
  }
  let targetRow = -1;
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (board[r][col] === null) {
      targetRow = r;
      break;
    }
  }
  if (targetRow === -1) {
    return { valid: false, row: -1, nextBoard: board };
  }
  const nextBoard = board.map((row) => [...row]);
  nextBoard[targetRow][col] = seat;
  return { valid: true, row: targetRow, nextBoard };
}

export function checkConnect4Winner(board: (number | null)[][]): {
  winner: number | null;
  line: Array<[number, number]>;
  isFull: boolean;
} {
  const dirs: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const seat = board[r][c];
      if (seat === null) continue;
      for (const [dr, dc] of dirs) {
        const line: Array<[number, number]> = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS) break;
          if (board[nr][nc] !== seat) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) {
          return { winner: seat, line, isFull: false };
        }
      }
    }
  }

  let isFull = true;
  for (let c = 0; c < C4_COLS; c++) {
    if (board[0][c] === null) {
      isFull = false;
      break;
    }
  }
  return { winner: null, line: [], isFull };
}

export function pickConnect4BotCol(
  board: (number | null)[][],
  botSeat: number,
  humanSeat: number,
  rng: () => number = Math.random,
): number {
  const validCols: number[] = [];
  for (let c = 0; c < C4_COLS; c++) {
    if (board[0][c] === null) validCols.push(c);
  }
  if (validCols.length === 0) return -1;

  for (const col of validCols) {
    const sim = dropConnect4Disc(board, col, botSeat);
    if (sim.valid && checkConnect4Winner(sim.nextBoard).winner === botSeat) return col;
  }

  for (const col of validCols) {
    const sim = dropConnect4Disc(board, col, humanSeat);
    if (sim.valid && checkConnect4Winner(sim.nextBoard).winner === humanSeat) return col;
  }

  const centerPreferred = [3, 2, 4, 1, 5, 0, 6].filter((c) => validCols.includes(c));
  if (centerPreferred.length > 0 && rng() < 0.78) {
    return centerPreferred[0];
  }
  return validCols[Math.floor(rng() * validCols.length)];
}


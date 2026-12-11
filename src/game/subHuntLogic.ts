export const GRID_SIZE = 8;

export type Orientation = 'H' | 'V';

export interface SubShip {
  id: number;
  name: string;
  length: number;
  r: number;
  c: number;
  orientation: Orientation; // 90-degree snapped horizontal or vertical
  hits: number;
}

export interface SubTemplate {
  id: number;
  name: string;
  length: number;
}

export const FLEET_TEMPLATES: SubTemplate[] = [
  { id: 0, name: 'Whale Sub', length: 4 },
  { id: 1, name: 'Coral Cruiser', length: 3 },
  { id: 2, name: 'Otter Scout', length: 3 },
  { id: 3, name: 'Minnow Pod', length: 2 },
];

export function createEmptyShotsGrid(): Array<Array<'unknown' | 'miss' | 'hit'>> {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => 'unknown' as const),
  );
}

export function countAfloatShips(ships: SubShip[]): number {
  return ships.filter((s) => s.hits < s.length).length;
}

export function isFleetEliminated(ships: SubShip[]): boolean {
  return ships.length > 0 && ships.every((s) => s.hits >= s.length);
}

export function getShipCells(ship: Pick<SubShip, 'r' | 'c' | 'length' | 'orientation'>): Array<{ r: number; c: number }> {
  const cells: Array<{ r: number; c: number }> = [];
  for (let i = 0; i < ship.length; i++) {
    cells.push({
      r: ship.orientation === 'V' ? ship.r + i : ship.r,
      c: ship.orientation === 'H' ? ship.c + i : ship.c,
    });
  }
  return cells;
}

export function canPlaceShip(
  ships: SubShip[],
  r: number,
  c: number,
  length: number,
  orientation: Orientation,
): boolean {
  const candidate = getShipCells({ r, c, length, orientation });
  for (const cell of candidate) {
    if (cell.r < 0 || cell.r >= GRID_SIZE || cell.c < 0 || cell.c >= GRID_SIZE) {
      return false;
    }
    for (const existing of ships) {
      const exCells = getShipCells(existing);
      if (exCells.some((ec) => ec.r === cell.r && ec.c === cell.c)) {
        return false;
      }
    }
  }
  return true;
}

export function generateRandomFleet(rng: () => number = Math.random): SubShip[] {
  const ships: SubShip[] = [];
  for (const tpl of FLEET_TEMPLATES) {
    let placed = false;
    for (let attempt = 0; attempt < 200; attempt++) {
      const orientation: Orientation = rng() < 0.5 ? 'H' : 'V';
      const maxR = orientation === 'V' ? GRID_SIZE - tpl.length : GRID_SIZE - 1;
      const maxC = orientation === 'H' ? GRID_SIZE - tpl.length : GRID_SIZE - 1;
      const r = Math.floor(rng() * (maxR + 1));
      const c = Math.floor(rng() * (maxC + 1));
      if (canPlaceShip(ships, r, c, tpl.length, orientation)) {
        ships.push({
          id: tpl.id,
          name: tpl.name,
          length: tpl.length,
          r,
          c,
          orientation,
          hits: 0,
        });
        placed = true;
        break;
      }
    }
    if (!placed) {
      ships.push({
        id: tpl.id,
        name: tpl.name,
        length: tpl.length,
        r: tpl.id * 2,
        c: 0,
        orientation: 'H',
        hits: 0,
      });
    }
  }
  return ships;
}

export type ShotResultKind = 'miss' | 'hit' | 'sunk' | 'already';

export function resolveCannonShot(
  targetShips: SubShip[],
  shotsGrid: Array<Array<'unknown' | 'miss' | 'hit'>>,
  r: number,
  c: number,
): { kind: ShotResultKind; sunkShip?: SubShip; allSunk: boolean } {
  if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) {
    return { kind: 'already', allSunk: false };
  }
  if (shotsGrid[r][c] !== 'unknown') {
    return { kind: 'already', allSunk: false };
  }

  for (const ship of targetShips) {
    const cells = getShipCells(ship);
    if (cells.some((cell) => cell.r === r && cell.c === c)) {
      shotsGrid[r][c] = 'hit';
      ship.hits += 1;
      const isSunk = ship.hits >= ship.length;
      const allSunk = targetShips.every((s) => s.hits >= s.length);
      return {
        kind: isSunk ? 'sunk' : 'hit',
        sunkShip: isSunk ? ship : undefined,
        allSunk,
      };
    }
  }

  shotsGrid[r][c] = 'miss';
  return { kind: 'miss', allSunk: false };
}

export function pickBotCannonTarget(
  shotsGrid: Array<Array<'unknown' | 'miss' | 'hit'>>,
  rng: () => number = Math.random,
): { r: number; c: number } {
  const candidates: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (shotsGrid[r][c] === 'hit') {
        for (const [dr, dc] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const nr = r + dr;
          const nc = c + dc;
          if (
            nr >= 0 &&
            nr < GRID_SIZE &&
            nc >= 0 &&
            nc < GRID_SIZE &&
            shotsGrid[nr][nc] === 'unknown'
          ) {
            candidates.push({ r: nr, c: nc });
          }
        }
      }
    }
  }

  if (candidates.length > 0) {
    return candidates[Math.floor(rng() * candidates.length)];
  }

  const parity: Array<{ r: number; c: number }> = [];
  const rest: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (shotsGrid[r][c] === 'unknown') {
        if ((r + c) % 2 === 0) parity.push({ r, c });
        else rest.push({ r, c });
      }
    }
  }
  const pool = parity.length > 0 ? parity : rest;
  return pool[Math.floor(rng() * pool.length)] || { r: 0, c: 0 };
}

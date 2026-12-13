import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPlaceShip,
  countAfloatShips,
  generateRandomFleet,
  getShipCells,
  GRID_SIZE,
  isFleetEliminated,
  resolveCannonShot,
  SubShip,
} from './subHuntLogic.ts';

function emptyShotsGrid(): Array<Array<'unknown' | 'miss' | 'hit'>> {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => 'unknown' as const),
  );
}

test('canPlaceShip enforces grid bounds and no overlap with 90-deg rotations', () => {
  const existing: SubShip[] = [
    { id: 0, name: 'Whale', length: 4, r: 2, c: 2, orientation: 'H', hits: 0 },
  ];
  assert.equal(canPlaceShip(existing, 2, 3, 3, 'V'), false); // overlaps at (2,3)
  assert.equal(canPlaceShip(existing, 6, 0, 3, 'V'), false); // out of bottom bound
  assert.equal(canPlaceShip(existing, 0, 6, 3, 'V'), true);  // fits cleanly vertically
});

test('generateRandomFleet places 4 non-overlapping ships', () => {
  const fleet = generateRandomFleet();
  assert.equal(fleet.length, 4);
  const seen = new Set<string>();
  for (const s of fleet) {
    for (const cell of getShipCells(s)) {
      const k = `${cell.r},${cell.c}`;
      assert.equal(seen.has(k), false);
      seen.add(k);
    }
  }
  assert.equal(seen.size, 4 + 3 + 3 + 2);
});

test('resolveCannonShot detects hit, sink, and allSunk victory', () => {
  const ships: SubShip[] = [
    { id: 3, name: 'Minnow Pod', length: 2, r: 0, c: 0, orientation: 'H', hits: 0 },
  ];
  const grid = emptyShotsGrid();
  const r1 = resolveCannonShot(ships, grid, 4, 4);
  assert.equal(r1.kind, 'miss');
  assert.equal(countAfloatShips(ships), 1);
  assert.equal(isFleetEliminated(ships), false);

  const r2 = resolveCannonShot(ships, grid, 0, 0);
  assert.equal(r2.kind, 'hit');
  assert.equal(r2.allSunk, false);
  assert.equal(countAfloatShips(ships), 1);

  const r3 = resolveCannonShot(ships, grid, 0, 1);
  assert.equal(r3.kind, 'sunk');
  assert.equal(r3.allSunk, true);
  assert.equal(countAfloatShips(ships), 0);
  assert.equal(isFleetEliminated(ships), true);
});

test('configurable gridSize 6 and 10 stay strictly in bounds and place 4 subs', () => {
  for (const size of [6, 10]) {
    const fleet = generateRandomFleet(Math.random, size);
    assert.equal(fleet.length, 4);
    for (const s of fleet) {
      for (const cell of getShipCells(s)) {
        assert.ok(cell.r >= 0 && cell.r < size);
        assert.ok(cell.c >= 0 && cell.c < size);
      }
    }
  }
});

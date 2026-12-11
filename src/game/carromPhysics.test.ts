import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialCarromBodies, POCKETS, stepCarromPhysics } from './carromPhysics';

test('initial carrom board spawns 19 coins plus 1 striker', () => {
  const bodies = createInitialCarromBodies();
  assert.equal(bodies.length, 20);
  assert.equal(bodies.filter((b) => b.kind === 'white').length, 9);
  assert.equal(bodies.filter((b) => b.kind === 'black').length, 9);
  assert.equal(bodies.filter((b) => b.kind === 'queen').length, 1);
  assert.equal(bodies.filter((b) => b.kind === 'striker').length, 1);
});

test('striker momentum transfers to coin on collision and pockets coin', () => {
  const bodies = createInitialCarromBodies();
  const striker = bodies.find((b) => b.kind === 'striker')!;
  const targetPocket = POCKETS[0];
  // Place a white coin right next to pocket 0 and aim striker toward it
  const coin = bodies.find((b) => b.kind === 'white')!;
  coin.x = targetPocket.x + 2;
  coin.y = targetPocket.y + 2;

  striker.vx = 400;
  striker.vy = -400;

  const res = stepCarromPhysics(bodies, 0.016);
  assert.ok(res.pocketedThisStep.includes('white'));
  assert.equal(coin.pocketed, true);
});

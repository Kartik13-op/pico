import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialPoolBalls,
  findSafeCueSpot,
  POOL_POCKETS,
  stepPoolPhysics,
} from './poolPhysics.ts';

test('creates 16 pool balls with cue ball and 8-ball', () => {
  const balls = createInitialPoolBalls();
  assert.equal(balls.length, 16);
  assert.equal(balls.filter((b) => b.group === 'cue').length, 1);
  assert.equal(balls.filter((b) => b.group === 'solid').length, 7);
  assert.equal(balls.filter((b) => b.group === 'stripe').length, 7);
  assert.equal(balls.filter((b) => b.group === 'eight').length, 1);
});

test('ball moving directly into corner pocket is pocketed', () => {
  const balls = createInitialPoolBalls();
  const cue = balls[0];
  const pocket = POOL_POCKETS[0];
  cue.x = pocket.x + 28;
  cue.y = pocket.y + 28;
  cue.vx = -400;
  cue.vy = -400;

  let pocketed: number[] = [];
  for (let i = 0; i < 15; i++) {
    const res = stepPoolPhysics(balls, 0.016);
    pocketed.push(...res.pocketedIds);
  }
  assert.ok(pocketed.includes(0));
  assert.equal(cue.pocketed, true);
});

test('findSafeCueSpot avoids overlapping active balls', () => {
  const balls = createInitialPoolBalls();
  const target = balls[1];
  const spot = findSafeCueSpot(balls, target.x, target.y);
  assert.ok(Math.hypot(spot.x - target.x, spot.y - target.y) >= target.radius * 2);
});

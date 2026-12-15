import assert from 'node:assert/strict';
import test from 'node:test';
import {
  InputRateGate,
  SnapshotTimeline,
  lerp,
  lerpAngle,
  reconcilePredictedPos,
} from '../utils/netSmoothing';

test('SnapshotTimeline linearly interpolates between host-timestamped frames', () => {
  const tl = new SnapshotTimeline<{ x: number; y: number }>({
    initialDelayMs: 60,
    minDelayMs: 60,
    maxDelayMs: 60,
  });

  tl.push(1000, { x: 100, y: 50 }, 1000);
  tl.push(1040, { x: 200, y: 90 }, 1040);

  // At nowMs = 1080 with 60ms delay -> renderHt = 1020 (halfway between 1000 and 1040)
  const mid = tl.sample(1080);
  assert.ok(mid);
  const ix = lerp(mid.prev.x, mid.next.x, mid.alpha);
  const iy = lerp(mid.prev.y, mid.next.y, mid.alpha);
  assert.ok(Math.abs(ix - 150) < 1e-6);
  assert.ok(Math.abs(iy - 70) < 1e-6);
  assert.equal(mid.extrapSec, 0);
});

test('SnapshotTimeline bounds dead-reckoning extrapolation when packet is delayed', () => {
  const tl = new SnapshotTimeline<{ x: number }>({
    initialDelayMs: 60,
    minDelayMs: 60,
    maxDelayMs: 60,
    maxExtrapSec: 0.1,
  });

  tl.push(1000, { x: 100 }, 1000);
  tl.push(1040, { x: 140 }, 1040);

  // renderHt = 1300 - 60 = 1240 -> 200ms past latest, clamped to 0.1s maxExtrapSec
  const late = tl.sample(1300);
  assert.ok(late);
  assert.equal(late.prev.x, 140);
  assert.ok(Math.abs(late.extrapSec - 0.1) < 1e-6);
});

test('lerpAngle always takes shortest arc across PI/-PI wrap', () => {
  const a = Math.PI - 0.1;
  const b = -Math.PI + 0.1;
  const mid = lerpAngle(a, b, 0.5);
  // Midpoint across wrap should sit near PI / -PI, not 0
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 0.05);
});

test('reconcilePredictedPos snaps on teleport and blends smoothly otherwise', () => {
  const snapped = reconcilePredictedPos(10, 10, 300, 300, 0.016);
  assert.deepEqual(snapped, { x: 300, y: 300 });

  const blended = reconcilePredictedPos(100, 100, 140, 100, 0.016);
  assert.ok(blended.x > 100 && blended.x < 140);
  assert.equal(blended.y, 100);
});

test('InputRateGate flushes transitions immediately and stops idle spam', () => {
  const gate = new InputRateGate(40, 16);
  assert.equal(gate.shouldSend(0, 0, 100), false);
  assert.equal(gate.shouldSend(1, 0, 120), true);
  assert.equal(gate.shouldSend(1, 0, 130), false);
  assert.equal(gate.shouldSend(1, 0, 165), true);
  // Stop flushes immediately
  assert.equal(gate.shouldSend(0, 0, 168), true);
  // Subsequent idle frames do not spam
  assert.equal(gate.shouldSend(0, 0, 250), false);
});

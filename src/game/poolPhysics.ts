export type PoolBallGroup = 'cue' | 'solid' | 'stripe' | 'eight';

export interface PoolBall {
  id: number; // 0 = cue, 1-7 = solid, 8 = eight, 9-15 = stripe
  group: PoolBallGroup;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  pocketed: boolean;
}

export const POOL_W = 860;
export const POOL_H = 480;
export const POOL_RAIL = 36;
export const BALL_R = 13.5;
export const POCKET_R = 23;

export const POOL_POCKETS = [
  { x: POOL_RAIL + 4, y: POOL_RAIL + 4 },
  { x: POOL_W / 2, y: POOL_RAIL - 2 },
  { x: POOL_W - POOL_RAIL - 4, y: POOL_RAIL + 4 },
  { x: POOL_RAIL + 4, y: POOL_H - POOL_RAIL - 4 },
  { x: POOL_W / 2, y: POOL_H - POOL_RAIL + 2 },
  { x: POOL_W - POOL_RAIL - 4, y: POOL_H - POOL_RAIL - 4 },
];

const BALL_PALETTE: Record<number, string> = {
  0: '#FFFDF8',
  1: '#F2C14E',
  2: '#6BA4E8',
  3: '#F28482',
  4: '#A688D6',
  5: '#F39C6B',
  6: '#6CC49E',
  7: '#B56B6B',
  8: '#2B2825',
  9: '#F2C14E',
  10: '#6BA4E8',
  11: '#F28482',
  12: '#A688D6',
  13: '#F39C6B',
  14: '#6CC49E',
  15: '#B56B6B',
};

export function createInitialPoolBalls(): PoolBall[] {
  const balls: PoolBall[] = [
    {
      id: 0,
      group: 'cue',
      color: BALL_PALETTE[0],
      x: POOL_RAIL + 190,
      y: POOL_H / 2,
      vx: 0,
      vy: 0,
      radius: BALL_R,
      pocketed: false,
    },
  ];

  // Classic 5-row triangle rack with 8-ball at center
  const rackIds = [
    1,
    9, 2,
    3, 8, 10,
    11, 4, 12, 5,
    6, 13, 7, 14, 15,
  ];
  const apexX = POOL_W - POOL_RAIL - 220;
  const apexY = POOL_H / 2;
  const dx = BALL_R * 1.78;
  const dy = BALL_R * 2.06;

  let idx = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const id = rackIds[idx++];
      const group: PoolBallGroup =
        id === 8 ? 'eight' : id < 8 ? 'solid' : 'stripe';
      balls.push({
        id,
        group,
        color: BALL_PALETTE[id],
        x: apexX + row * dx,
        y: apexY + (col - row / 2) * dy,
        vx: 0,
        vy: 0,
        radius: BALL_R,
        pocketed: false,
      });
    }
  }

  return balls;
}

export interface PoolStepResult {
  clacks: number;
  pocketedIds: number[];
  firstHitId: number | null;
  allStopped: boolean;
}

export function stepPoolPhysics(balls: PoolBall[], rawDt: number): PoolStepResult {
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  const substeps = 4;
  const sdt = dt / substeps;
  const damping = Math.pow(0.46, sdt);

  let clacks = 0;
  const pocketedIds: number[] = [];
  let firstHitId: number | null = null;

  const minX = POOL_RAIL;
  const maxX = POOL_W - POOL_RAIL;
  const minY = POOL_RAIL;
  const maxY = POOL_H - POOL_RAIL;

  for (let s = 0; s < substeps; s++) {
    for (const b of balls) {
      if (b.pocketed) continue;
      b.x += b.vx * sdt;
      b.y += b.vy * sdt;
      b.vx *= damping;
      b.vy *= damping;
      if (Math.hypot(b.vx, b.vy) < 4) {
        b.vx = 0;
        b.vy = 0;
      }

      // Check pockets before rail bounce near corner/side openings
      let sunk = false;
      for (const p of POOL_POCKETS) {
        if (Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          pocketedIds.push(b.id);
          sunk = true;
          break;
        }
      }
      if (sunk) continue;

      if (b.x - b.radius < minX) {
        b.x = minX + b.radius;
        b.vx = Math.abs(b.vx) * 0.86;
      } else if (b.x + b.radius > maxX) {
        b.x = maxX - b.radius;
        b.vx = -Math.abs(b.vx) * 0.86;
      }

      if (b.y - b.radius < minY) {
        b.y = minY + b.radius;
        b.vy = Math.abs(b.vy) * 0.86;
      } else if (b.y + b.radius > maxY) {
        b.y = maxY - b.radius;
        b.vy = -Math.abs(b.vy) * 0.86;
      }
    }

    // Ball-ball elastic collisions
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          a.x -= nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.y += ny * overlap * 0.5;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const impulse = -(1 + 0.92) * velAlongNormal * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
            if (Math.abs(velAlongNormal) > 25) clacks++;
            if (firstHitId === null) {
              if (a.id === 0) firstHitId = b.id;
              else if (b.id === 0) firstHitId = a.id;
            }
          }
        }
      }
    }
  }

  const allStopped = balls.every((b) => b.pocketed || (b.vx === 0 && b.vy === 0));
  return { clacks, pocketedIds, firstHitId, allStopped };
}

export function findSafeCueSpot(balls: PoolBall[], prefX: number, prefY: number): { x: number; y: number } {
  const clampedX = Math.max(POOL_RAIL + BALL_R + 4, Math.min(POOL_W - POOL_RAIL - BALL_R - 4, prefX));
  const clampedY = Math.max(POOL_RAIL + BALL_R + 4, Math.min(POOL_H - POOL_RAIL - BALL_R - 4, prefY));
  const overlaps = (tx: number, ty: number) =>
    balls.some((b) => !b.pocketed && b.id !== 0 && Math.hypot(b.x - tx, b.y - ty) < b.radius * 2.2);

  if (!overlaps(clampedX, clampedY)) return { x: clampedX, y: clampedY };
  for (let offset = 16; offset <= 160; offset += 16) {
    for (const [dx, dy] of [
      [-offset, 0],
      [offset, 0],
      [0, -offset],
      [0, offset],
    ]) {
      const tx = Math.max(POOL_RAIL + BALL_R + 4, Math.min(POOL_W - POOL_RAIL - BALL_R - 4, clampedX + dx));
      const ty = Math.max(POOL_RAIL + BALL_R + 4, Math.min(POOL_H - POOL_RAIL - BALL_R - 4, clampedY + dy));
      if (!overlaps(tx, ty)) return { x: tx, y: ty };
    }
  }
  return { x: POOL_RAIL + 170, y: POOL_H / 2 };
}

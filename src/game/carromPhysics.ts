export type CoinKind = 'white' | 'black' | 'queen' | 'striker';

export interface CarromBody {
  id: string;
  kind: CoinKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  pocketed: boolean;
}

export interface CarromStepEvents {
  clacks: number;
  pocketedThisStep: CoinKind[];
  allStopped: boolean;
}

export const BOARD_SIZE = 560;
export const RIM_WIDTH = 34;
export const PLAY_MIN = RIM_WIDTH;
export const PLAY_MAX = BOARD_SIZE - RIM_WIDTH;
export const POCKET_RADIUS = 23;
export const COIN_RADIUS = 13.5;
export const STRIKER_RADIUS = 18;

export const POCKETS = [
  { x: PLAY_MIN + 15, y: PLAY_MIN + 15 },
  { x: PLAY_MAX - 15, y: PLAY_MIN + 15 },
  { x: PLAY_MIN + 15, y: PLAY_MAX - 15 },
  { x: PLAY_MAX - 15, y: PLAY_MAX - 15 },
];

export function createInitialCarromBodies(): CarromBody[] {
  const cx = BOARD_SIZE / 2;
  const cy = BOARD_SIZE / 2;
  const bodies: CarromBody[] = [];

  // Queen in center
  bodies.push({
    id: 'queen',
    kind: 'queen',
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    radius: COIN_RADIUS,
    mass: 1,
    pocketed: false,
  });

  const gap = COIN_RADIUS * 2.04;
  // Inner ring: 6 alternating white/black
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    bodies.push({
      id: `inner_${i}`,
      kind: i % 2 === 0 ? 'white' : 'black',
      x: cx + Math.cos(angle) * gap,
      y: cy + Math.sin(angle) * gap,
      vx: 0,
      vy: 0,
      radius: COIN_RADIUS,
      mass: 1,
      pocketed: false,
    });
  }

  // Outer ring: 12 coins (remaining 6 white, 6 black -> total 9 white, 9 black)
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const dist = i % 2 === 0 ? gap * 2 : gap * 1.74;
    bodies.push({
      id: `outer_${i}`,
      kind: i % 2 === 0 ? 'white' : 'black',
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist,
      vx: 0,
      vy: 0,
      radius: COIN_RADIUS,
      mass: 1,
      pocketed: false,
    });
  }

  // Striker starts at bottom baseline
  bodies.push({
    id: 'striker',
    kind: 'striker',
    x: cx,
    y: BOARD_SIZE - 96,
    vx: 0,
    vy: 0,
    radius: STRIKER_RADIUS,
    mass: 2.3,
    pocketed: false,
  });

  return bodies;
}

export function stepCarromPhysics(bodies: CarromBody[], rawDt: number): CarromStepEvents {
  const dt = Math.min(rawDt, 0.04);
  const substeps = 4;
  const subDt = dt / substeps;
  const frictionPerSec = 0.24; // Exponential damping base
  const damping = Math.pow(frictionPerSec, subDt);

  let clacks = 0;
  const pocketedThisStep: CoinKind[] = [];

  for (let step = 0; step < substeps; step++) {
    for (const b of bodies) {
      if (b.pocketed) continue;
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      b.vx *= damping;
      b.vy *= damping;

      if (Math.hypot(b.vx, b.vy) < 7) {
        b.vx = 0;
        b.vy = 0;
      }

      // Wall bounce
      if (b.x - b.radius < PLAY_MIN) {
        b.x = PLAY_MIN + b.radius;
        b.vx = Math.abs(b.vx) * 0.82;
        if (Math.abs(b.vx) > 40) clacks++;
      } else if (b.x + b.radius > PLAY_MAX) {
        b.x = PLAY_MAX - b.radius;
        b.vx = -Math.abs(b.vx) * 0.82;
        if (Math.abs(b.vx) > 40) clacks++;
      }

      if (b.y - b.radius < PLAY_MIN) {
        b.y = PLAY_MIN + b.radius;
        b.vy = Math.abs(b.vy) * 0.82;
        if (Math.abs(b.vy) > 40) clacks++;
      } else if (b.y + b.radius > PLAY_MAX) {
        b.y = PLAY_MAX - b.radius;
        b.vy = -Math.abs(b.vy) * 0.82;
        if (Math.abs(b.vy) > 40) clacks++;
      }
    }

    // Circle-circle elastic collisions
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;

        if (dist < minDist && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          const totalMass = a.mass + b.mass;

          // Positional separation
          a.x -= nx * overlap * (b.mass / totalMass);
          a.y -= ny * overlap * (b.mass / totalMass);
          b.x += nx * overlap * (a.mass / totalMass);
          b.y += ny * overlap * (a.mass / totalMass);

          // Relative velocity along normal
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const restitution = 0.86;
            const impulse = (-(1 + restitution) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
            a.vx -= (impulse / a.mass) * nx;
            a.vy -= (impulse / a.mass) * ny;
            b.vx += (impulse / b.mass) * nx;
            b.vy += (impulse / b.mass) * ny;
            if (Math.abs(velAlongNormal) > 35) clacks++;
          }
        }
      }
    }

    // Pocket detection
    for (const b of bodies) {
      if (b.pocketed) continue;
      for (const p of POCKETS) {
        if (Math.hypot(b.x - p.x, b.y - p.y) < POCKET_RADIUS) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          pocketedThisStep.push(b.kind);
          break;
        }
      }
    }
  }

  const allStopped = bodies.every((b) => b.pocketed || (b.vx === 0 && b.vy === 0));
  return { clacks, pocketedThisStep, allStopped };
}

export function findSafeStrikerX(
  bodies: CarromBody[],
  desiredX: number,
  y: number,
  minX: number,
  maxX: number,
): number {
  const clamped = Math.max(minX, Math.min(maxX, desiredX));
  const overlaps = (x: number) =>
    bodies.some(
      (b) =>
        !b.pocketed &&
        b.kind !== 'striker' &&
        Math.hypot(b.x - x, b.y - y) < b.radius + STRIKER_RADIUS + 2,
    );

  if (!overlaps(clamped)) return clamped;
  for (let offset = 6; offset <= maxX - minX; offset += 6) {
    if (clamped + offset <= maxX && !overlaps(clamped + offset)) return clamped + offset;
    if (clamped - offset >= minX && !overlaps(clamped - offset)) return clamped - offset;
  }
  return clamped;
}

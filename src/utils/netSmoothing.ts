export interface TimedSnapshot<T> {
  ht: number;
  recvAt: number;
  data: T;
}

export interface SampledTimeline<T> {
  prev: T;
  next: T;
  alpha: number;
  extrapSec: number;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function smoothFactor(rate: number, dt: number): number {
  return 1 - Math.exp(-Math.max(0, rate) * Math.max(0, dt));
}

export function smoothConverge(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * smoothFactor(rate, dt);
}

export interface ReconcileOptions {
  teleportDist?: number;
  hardPullDist?: number;
  deadzone?: number;
  gentleRate?: number;
  firmRate?: number;
}

/**
 * Smoothly blends a client-side predicted local position toward the authoritative
 * host snapshot without jarring rubber-banding on minor RTT differences.
 */
export function reconcilePredictedPos(
  predX: number,
  predY: number,
  authX: number,
  authY: number,
  dt: number,
  opts?: ReconcileOptions,
): { x: number; y: number } {
  const teleportDist = opts?.teleportDist ?? 115;
  const hardPullDist = opts?.hardPullDist ?? 24;
  const deadzone = opts?.deadzone ?? 4;
  const gentleRate = opts?.gentleRate ?? 6;
  const firmRate = opts?.firmRate ?? 14;

  const dist = Math.hypot(authX - predX, authY - predY);
  if (dist >= teleportDist) {
    return { x: authX, y: authY };
  }
  if (dist <= deadzone) {
    const f = smoothFactor(gentleRate * 0.5, dt);
    return {
      x: lerp(predX, authX, f),
      y: lerp(predY, authY, f),
    };
  }
  const rate = dist > hardPullDist ? firmRate : gentleRate;
  const f = smoothFactor(rate, dt);
  return {
    x: lerp(predX, authX, f),
    y: lerp(predY, authY, f),
  };
}

/**
 * Snapshot timeline with host-clock alignment and adaptive jitter delay for
 * butter-smooth linear interpolation across variable-latency WebSocket updates.
 */
export class SnapshotTimeline<T> {
  private buffer: TimedSnapshot<T>[] = [];
  private clockOffsetMs: number | null = null;
  private interpDelayMs: number;
  private lastRecvAt: number | null = null;
  private jitterMs = 8;
  private readonly maxBuffer: number;
  private readonly minDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly maxExtrapSec: number;

  constructor(opts?: {
    initialDelayMs?: number;
    minDelayMs?: number;
    maxDelayMs?: number;
    maxBuffer?: number;
    maxExtrapSec?: number;
  }) {
    this.minDelayMs = opts?.minDelayMs ?? 52;
    this.maxDelayMs = opts?.maxDelayMs ?? 115;
    this.interpDelayMs = opts?.initialDelayMs ?? 68;
    this.maxBuffer = opts?.maxBuffer ?? 24;
    this.maxExtrapSec = opts?.maxExtrapSec ?? 0.11;
  }

  reset(): void {
    this.buffer = [];
    this.clockOffsetMs = null;
    this.lastRecvAt = null;
    this.jitterMs = 8;
    this.interpDelayMs = (this.minDelayMs + this.maxDelayMs) * 0.5;
  }

  push(hostTimeMs: number, data: T, recvAtMs = performance.now()): void {
    const ht = Number.isFinite(hostTimeMs) ? hostTimeMs : recvAtMs;
    const sampleOffset = recvAtMs - ht;

    if (this.clockOffsetMs === null) {
      this.clockOffsetMs = sampleOffset;
    } else {
      const drift = sampleOffset - this.clockOffsetMs;
      // Ignore massive clock jumps unless sustained, smoothly track normal oscillator drift
      if (Math.abs(drift) > 650) {
        this.clockOffsetMs = sampleOffset;
        this.buffer = [];
      } else {
        // Pull faster when packets arrive earlier (lower latency sample)
        const weight = drift < 0 ? 0.25 : 0.08;
        this.clockOffsetMs += drift * weight;
      }
    }

    if (this.lastRecvAt !== null && this.buffer.length > 0) {
      const prevSnap = this.buffer[this.buffer.length - 1];
      const expectedGap = Math.max(10, ht - prevSnap.ht);
      const actualGap = Math.max(0, recvAtMs - this.lastRecvAt);
      const dev = Math.abs(actualGap - expectedGap);
      this.jitterMs = this.jitterMs * 0.85 + Math.min(80, dev) * 0.15;
      const targetDelay = Math.max(
        this.minDelayMs,
        Math.min(this.maxDelayMs, expectedGap + this.jitterMs * 1.4 + 14),
      );
      this.interpDelayMs = this.interpDelayMs * 0.88 + targetDelay * 0.12;
    }
    this.lastRecvAt = recvAtMs;

    // Insert in monotonic host-time order
    if (this.buffer.length > 0 && ht <= this.buffer[this.buffer.length - 1].ht) {
      if (ht === this.buffer[this.buffer.length - 1].ht) {
        this.buffer[this.buffer.length - 1] = { ht, recvAt: recvAtMs, data };
      }
      return;
    }

    this.buffer.push({ ht, recvAt: recvAtMs, data });
    if (this.buffer.length > this.maxBuffer) {
      this.buffer.shift();
    }
  }

  latest(): T | null {
    return this.buffer.length > 0 ? this.buffer[this.buffer.length - 1].data : null;
  }

  sample(nowMs = performance.now()): SampledTimeline<T> | null {
    if (this.buffer.length === 0 || this.clockOffsetMs === null) return null;
    if (this.buffer.length === 1) {
      const only = this.buffer[0];
      const renderHt = nowMs - this.clockOffsetMs - this.interpDelayMs;
      const extrapSec = Math.max(0, Math.min(this.maxExtrapSec, (renderHt - only.ht) / 1000));
      return { prev: only.data, next: only.data, alpha: 0, extrapSec };
    }

    const renderHt = nowMs - this.clockOffsetMs - this.interpDelayMs;

    // Trim stale snapshots older than one step before renderHt
    while (this.buffer.length > 2 && this.buffer[1].ht <= renderHt) {
      this.buffer.shift();
    }

    const first = this.buffer[0];
    if (renderHt <= first.ht) {
      return { prev: first.data, next: first.data, alpha: 0, extrapSec: 0 };
    }

    for (let i = 0; i < this.buffer.length - 1; i++) {
      const a = this.buffer[i];
      const b = this.buffer[i + 1];
      if (renderHt >= a.ht && renderHt <= b.ht) {
        const span = Math.max(1, b.ht - a.ht);
        const alpha = clamp01((renderHt - a.ht) / span);
        return { prev: a.data, next: b.data, alpha, extrapSec: 0 };
      }
    }

    const last = this.buffer[this.buffer.length - 1];
    const extrapSec = Math.max(0, Math.min(this.maxExtrapSec, (renderHt - last.ht) / 1000));
    return { prev: last.data, next: last.data, alpha: 0, extrapSec };
  }
}

/**
 * Gates client input broadcasts so direction transitions and stops flush
 * quickly while steady holds stream cleanly around ~28-30Hz.
 */
export class InputRateGate {
  private lastSentAt = 0;
  private lastX = 0;
  private lastY = 0;
  private readonly holdIntervalMs: number;
  private readonly changeMinGapMs: number;

  constructor(holdIntervalMs = 34, changeMinGapMs = 16) {
    this.holdIntervalMs = holdIntervalMs;
    this.changeMinGapMs = changeMinGapMs;
  }

  shouldSend(x: number, y: number, nowMs: number): boolean {
    const activeNow = Math.hypot(x, y) > 0.04;
    const activePrev = Math.hypot(this.lastX, this.lastY) > 0.04;
    const changed =
      Math.abs(x - this.lastX) > 0.04 ||
      Math.abs(y - this.lastY) > 0.04 ||
      activeNow !== activePrev;

    const elapsed = nowMs - this.lastSentAt;

    // Always flush stop/start transitions immediately after tiny burst guard
    if (changed && (elapsed >= this.changeMinGapMs || !activeNow)) {
      this.lastSentAt = nowMs;
      this.lastX = x;
      this.lastY = y;
      return true;
    }

    if (activeNow && elapsed >= this.holdIntervalMs) {
      this.lastSentAt = nowMs;
      this.lastX = x;
      this.lastY = y;
      return true;
    }

    return false;
  }

  reset(): void {
    this.lastSentAt = 0;
    this.lastX = 0;
    this.lastY = 0;
  }
}

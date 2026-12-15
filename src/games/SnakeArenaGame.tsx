import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { AspectBoard } from '@/src/components/AspectBoard';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { CornerTouchPad, StickVec } from '@/src/components/CornerControls';
import { SplitscreenBackdrop } from '@/src/components/SplitscreenBackdrop';
import { soundEngine } from '@/src/audio/soundEngine';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawAvatarShapePath, drawCanvasAvatar } from '@/src/utils/canvasAvatar';
import {
  InputRateGate,
  SnapshotTimeline,
  lerp,
  lerpAngle,
} from '@/src/utils/netSmoothing';
import { PartyOnlineRole } from '@/src/games/TankMazeGame';

interface SnakeArenaProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface SnakeEntity {
  seat: number;
  active: boolean;
  isBot: boolean;
  alive: boolean;
  angle: number;
  targetAngle: number;
  boostTimer: number;
  boostCooldown: number;
  length: number;
  wins: number;
  fruits: number;
  trail: Array<{ x: number; y: number }>;
}

interface FruitItem {
  x: number;
  y: number;
  kind: 'berry' | 'golden';
}

const W = 860;
const H = 560;
const MAX_SEATS = 7;
const TARGET_WINS = 3;
const SEG_SPACING = 22;

const SPAWNS_7P = [
  { x: 130, y: H - 120, angle: -Math.PI / 6 },
  { x: W - 130, y: 120, angle: (5 * Math.PI) / 6 },
  { x: 130, y: 120, angle: Math.PI / 6 },
  { x: W - 130, y: H - 120, angle: (-5 * Math.PI) / 6 },
  { x: W / 2, y: 100, angle: Math.PI / 2 },
  { x: W / 2, y: H - 100, angle: -Math.PI / 2 },
  { x: 120, y: H / 2, angle: 0 },
];

function createInitialTrail(x: number, y: number, angle: number, count: number) {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    pts.push({
      x: x - Math.cos(angle) * i * 4,
      y: y - Math.sin(angle) * i * 4,
    });
  }
  return pts;
}

function spawnFruit(existing: FruitItem[]): FruitItem {
  for (let tries = 0; tries < 24; tries++) {
    const x = 60 + Math.random() * (W - 120);
    const y = 60 + Math.random() * (H - 120);
    if (existing.every((f) => Math.hypot(f.x - x, f.y - y) > 48)) {
      return { x, y, kind: Math.random() < 0.22 ? 'golden' : 'berry' };
    }
  }
  return { x: W / 2, y: H / 2, kind: 'berry' };
}

function sampleTrailPoints(trail: Array<{ x: number; y: number }>, count: number, spacing: number) {
  if (trail.length === 0) return [];
  const res: Array<{ x: number; y: number }> = [trail[0]];
  let needed = spacing;
  let prev = trail[0];

  for (let i = 1; i < trail.length && res.length < count; i++) {
    const cur = trail[i];
    const segLen = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (segLen < 0.001) continue;
    let d = segLen;
    let base = prev;
    while (d >= needed && res.length < count) {
      const t = needed / d;
      const nx = base.x + (cur.x - base.x) * t;
      const ny = base.y + (cur.y - base.y) * t;
      res.push({ x: nx, y: ny });
      base = { x: nx, y: ny };
      d -= needed;
      needed = spacing;
    }
    needed -= d;
    prev = cur;
  }
  return res;
}

function angleDiff(target: number, current: number) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export const SnakeArenaGame: React.FC<SnakeArenaProps> = ({
  setup,
  onlineRole,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);
  const isHostSim = !isOnline || Boolean(onlineRole?.isHost);

  const memberSeatsKey = (onlineRole?.memberSeats || []).join(',');
  const botSeatsKey = (onlineRole?.botSeats || []).join(',');

  const seatConfig = useMemo(() => {
    if (isOnline && onlineRole) {
      const mSeats = memberSeatsKey ? memberSeatsKey.split(',').map(Number) : [0];
      const bSeats = botSeatsKey ? botSeatsKey.split(',').map(Number) : [];
      const botSet = new Set(bSeats);
      const activeSet = new Set([...mSeats, ...bSeats]);
      const maxUsed = Math.max(2, ...Array.from(activeSet).map((s) => s + 1));
      const count = Math.min(MAX_SEATS, maxUsed);
      const avatars = Array.from(
        { length: MAX_SEATS },
        (_, seat) => onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
      );
      return { count, activeSet, botSet, avatars };
    }
    const count = Math.min(4, Math.max(1, setup.humanCount + setup.botCount));
    const activeSet = new Set(Array.from({ length: count }, (_, i) => i));
    const botSet = new Set<number>();
    for (let seat = 0; seat < count; seat++) {
      const cfg = setup.seats?.[seat];
      if (cfg ? cfg.isBot : seat >= setup.humanCount) botSet.add(seat);
    }
    const avatars = Array.from({ length: MAX_SEATS }, (_, seat) => getSeatAvatar(setup, seat));
    return { count, activeSet, botSet, avatars };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botSeatsKey, isOnline, memberSeatsKey, setup]);

  const isSolo = !isOnline && seatConfig.count === 1;

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [scores, setScores] = useState<number[]>(() => Array(MAX_SEATS).fill(0));
  const [roundNum, setRoundNum] = useState(1);
  const [roundSeed, setRoundSeed] = useState(0);
  const [winnerSeat, setWinnerSeat] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snakesRef = useRef<SnakeEntity[]>([]);
  const fruitsRef = useRef<FruitItem[]>([]);
  const roundNumRef = useRef(1);
  const roundResettingRef = useRef(false);
  const shellRef = useRef(shellStatus);
  shellRef.current = shellStatus;
  const countdownRef = useRef(isCountingDown);
  countdownRef.current = isCountingDown;
  const avatarsRef = useRef(seatConfig.avatars);
  avatarsRef.current = seatConfig.avatars;

  const keyInputsRef = useRef<Record<number, StickVec>>({});
  const joyInputsRef = useRef<Record<number, StickVec>>({});
  const boostPendingRef = useRef<Record<number, boolean>>({});
  const remoteInputsRef = useRef<Record<number, StickVec>>({});
  const lastSeqRef = useRef(-1);
  const timelineRef = useRef(
    new SnapshotTimeline<{ snakes: SnakeEntity[]; fruits: FruitItem[]; roundNum: number }>(),
  );
  const inputGateRef = useRef(new InputRateGate(34, 16));

  const onlineSend = onlineRole?.sendAction;
  const onlineSub = onlineRole?.subscribeActions;
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;

  const initRound = useCallback(
    (preserveWins = true) => {
      const prevWins = snakesRef.current.map((s) => s.wins);
      snakesRef.current = Array.from({ length: MAX_SEATS }, (_, seat) => {
        const sp = SPAWNS_7P[seat];
        const active = seatConfig.activeSet.has(seat);
        const startLen = 5;
        return {
          seat,
          active,
          isBot: seatConfig.botSet.has(seat),
          alive: active,
          angle: sp.angle,
          targetAngle: sp.angle,
          boostTimer: 0,
          boostCooldown: 0,
          length: startLen,
          wins: preserveWins ? prevWins[seat] || 0 : 0,
          fruits: 0,
          trail: createInitialTrail(sp.x, sp.y, sp.angle, 40),
        };
      });
      const initialFruits: FruitItem[] = [];
      for (let i = 0; i < 6; i++) initialFruits.push(spawnFruit(initialFruits));
      fruitsRef.current = initialFruits;
      roundResettingRef.current = false;
      timelineRef.current.reset();
      inputGateRef.current.reset();
    },
    [seatConfig.activeSet, seatConfig.botSet],
  );

  const resetMatch = useCallback(() => {
    initRound(false);
    setScores(Array(MAX_SEATS).fill(0));
    roundNumRef.current = 1;
    setRoundNum(1);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [initRound]);

  useEffect(() => {
    resetMatch();
  }, [resetMatch]);

  const triggerBoost = useCallback(
    (seat: number) => {
      if (isOnline && onlineRole && seat !== onlineRole.mySeat) return;
      if (isOnline && !isHostSim && onlineSend) {
        onlineSend({ type: 'snake:input', seat, vec: joyInputsRef.current[seat] || { x: 0, y: 0 }, boost: true });
        return;
      }
      boostPendingRef.current[seat] = true;
    },
    [isHostSim, isOnline, onlineRole, onlineSend],
  );

  useEffect(() => {
    const down = new Set<string>();
    const recompute = () => {
      const p1x = (down.has('KeyD') ? 1 : 0) - (down.has('KeyA') ? 1 : 0);
      const p1y = (down.has('KeyS') ? 1 : 0) - (down.has('KeyW') ? 1 : 0);
      const p2x = (down.has('KeyH') ? 1 : 0) - (down.has('KeyF') ? 1 : 0);
      const p2y = (down.has('KeyG') ? 1 : 0) - (down.has('KeyT') ? 1 : 0);
      const p3x = (down.has('KeyL') ? 1 : 0) - (down.has('KeyJ') ? 1 : 0);
      const p3y = (down.has('KeyK') ? 1 : 0) - (down.has('KeyI') ? 1 : 0);
      const p4x = (down.has('ArrowRight') ? 1 : 0) - (down.has('ArrowLeft') ? 1 : 0);
      const p4y = (down.has('ArrowDown') ? 1 : 0) - (down.has('ArrowUp') ? 1 : 0);

      if (isOnline && onlineRole) {
        const vec = p1x || p1y ? { x: p1x, y: p1y } : p4x || p4y ? { x: p4x, y: p4y } : { x: 0, y: 0 };
        keyInputsRef.current[onlineRole.mySeat] = vec;
      } else {
        keyInputsRef.current[0] = { x: p1x, y: p1y };
        keyInputsRef.current[1] = { x: p2x, y: p2y };
        keyInputsRef.current[2] = { x: p3x, y: p3y };
        keyInputsRef.current[3] = { x: p4x, y: p4y };
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      const first = !down.has(e.code);
      down.add(e.code);
      recompute();
      if (!first) return;

      if (isOnline && onlineRole) {
        if (e.code === 'KeyQ' || e.code === 'ControlRight' || e.code === 'Space') {
          triggerBoost(onlineRole.mySeat);
        }
      } else {
        if (e.code === 'KeyQ') triggerBoost(0);
        if (e.code === 'KeyR') triggerBoost(1);
        if (e.code === 'KeyU') triggerBoost(2);
        if (e.code === 'ControlRight') triggerBoost(3);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      down.delete(e.code);
      recompute();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isOnline, onlineRole, triggerBoost]);

  // Guest input broadcast is event/rate-gated inside the RAF loop

  const applyNetMsg = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastSeqRef.current) return;
      lastSeqRef.current = seq;
      const act = rawAct as {
        type?: string;
        ht?: number;
        seat?: number;
        vec?: StickVec;
        boost?: boolean;
        snakes?: SnakeEntity[];
        fruits?: FruitItem[];
        roundNum?: number;
        winnerSeat?: number;
      };
      if (act?.type === 'snake:input' && typeof act.seat === 'number' && isHostSim) {
        if (act.vec) remoteInputsRef.current[act.seat] = act.vec;
        if (act.boost) boostPendingRef.current[act.seat] = true;
      } else if (act?.type === 'snake:state' && !isHostSim) {
        const nextRound = typeof act.roundNum === 'number' ? act.roundNum : roundNumRef.current;
        if (nextRound !== roundNumRef.current) {
          roundNumRef.current = nextRound;
          setRoundNum(nextRound);
          timelineRef.current.reset();
        }
        if (Array.isArray(act.snakes) && Array.isArray(act.fruits)) {
          const clonedSnakes = act.snakes.map((s) => ({
            ...s,
            trail: s.trail.map((pt) => ({ ...pt })),
          }));
          timelineRef.current.push(act.ht ?? performance.now(), {
            snakes: clonedSnakes,
            fruits: act.fruits.map((f) => ({ ...f })),
            roundNum: nextRound,
          });
          setScores(act.snakes.map((s) => (isSolo ? s.fruits : s.wins)));
        }
      } else if (act?.type === 'snake:win' && !isHostSim) {
        if (typeof act.winnerSeat === 'number') setWinnerSeat(act.winnerSeat);
        soundEngine.play('win');
        setShellStatus('gameover');
      }
    },
    [isHostSim, isSolo],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((inc) => {
      if (inc.gameId !== 'snake') return;
      applyNetMsg(inc.seq, inc.action);
    });
  }, [applyNetMsg, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    applyNetMsg(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [applyNetMsg, isOnline, onlineRole?.incomingAction, onlineSub]);

  // Main 60FPS Simulation & Avatar-Train Rendering
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let syncAccum = 0;
    let specAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;

      if (isOnline && !isHostSim && onlineRole) {
        const mySeat = onlineRole.mySeat;
        const k = keyInputsRef.current[mySeat] || { x: 0, y: 0 };
        const j = joyInputsRef.current[mySeat] || { x: 0, y: 0 };
        const vec = Math.hypot(j.x, j.y) > 0.1 ? j : k;
        if (onlineSend && shellRef.current === 'playing' && inputGateRef.current.shouldSend(vec.x, vec.y, now)) {
          onlineSend({ type: 'snake:input', seat: mySeat, vec });
        }

        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha, extrapSec } = sampled;
          const prevMap = new Map(prev.snakes.map((s) => [s.seat, s]));
          snakesRef.current = next.snakes.map((ns) => {
            const ps = prevMap.get(ns.seat) || ns;
            const angle = lerpAngle(ps.angle, ns.angle, alpha);
            const pHead = ps.trail[0] || ns.trail[0];
            const nHead = ns.trail[0] || pHead;
            if (!nHead || !pHead) return ns;
            const speed = ns.boostTimer > 0 ? 270 : 178;
            const headX = Math.max(
              14,
              Math.min(W - 14, lerp(pHead.x, nHead.x, alpha) + Math.cos(angle) * speed * extrapSec),
            );
            const headY = Math.max(
              14,
              Math.min(H - 14, lerp(pHead.y, nHead.y, alpha) + Math.sin(angle) * speed * extrapSec),
            );
            const body = ns.trail.map((pt, i) => {
              const prevPt = ps.trail[i] || pt;
              return { x: lerp(prevPt.x, pt.x, alpha), y: lerp(prevPt.y, pt.y, alpha) };
            });
            return {
              ...ns,
              angle,
              trail: [{ x: headX, y: headY }, ...body],
            };
          });
          fruitsRef.current = next.fruits;
        }
      }

      const snakes = snakesRef.current;
      const fruits = fruitsRef.current;

      if (
        isHostSim &&
        shellRef.current === 'playing' &&
        !countdownRef.current &&
        !roundResettingRef.current
      ) {
        for (const s of snakes) {
          if (!s.active || !s.alive) continue;
          const head = s.trail[0];
          if (!head) continue;

          if (s.boostCooldown > 0) s.boostCooldown = Math.max(0, s.boostCooldown - dt);
          if (s.boostTimer > 0) s.boostTimer = Math.max(0, s.boostTimer - dt);

          if (boostPendingRef.current[s.seat]) {
            boostPendingRef.current[s.seat] = false;
            if (s.boostCooldown <= 0) {
              s.boostTimer = 0.55;
              s.boostCooldown = 1.6;
              soundEngine.play('hop');
            }
          }

          let desiredAngle = s.angle;
          if (s.isBot) {
            // Avoid walls & seek nearest fruit
            const margin = 76;
            if (head.x < margin) desiredAngle = 0;
            else if (head.x > W - margin) desiredAngle = Math.PI;
            else if (head.y < margin) desiredAngle = Math.PI / 2;
            else if (head.y > H - margin) desiredAngle = -Math.PI / 2;
            else if (fruits.length > 0) {
              const nearest = fruits.reduce((best, f) =>
                Math.hypot(f.x - head.x, f.y - head.y) < Math.hypot(best.x - head.x, best.y - head.y)
                  ? f
                  : best,
              );
              desiredAngle = Math.atan2(nearest.y - head.y, nearest.x - head.x);
            }
          } else {
            const k = keyInputsRef.current[s.seat] || { x: 0, y: 0 };
            const j = joyInputsRef.current[s.seat] || { x: 0, y: 0 };
            const r = remoteInputsRef.current[s.seat] || { x: 0, y: 0 };
            const vec =
              Math.hypot(j.x, j.y) > 0.1
                ? j
                : Math.hypot(k.x, k.y) > 0.1
                  ? k
                  : Math.hypot(r.x, r.y) > 0.1
                    ? r
                    : null;
            if (vec) {
              const cand = Math.atan2(vec.y, vec.x);
              // Prevent instant 180 reversal
              if (Math.abs(angleDiff(cand, s.angle)) < 2.65) {
                desiredAngle = cand;
              }
            }
          }

          const diff = angleDiff(desiredAngle, s.angle);
          const turnRate = 5.4;
          s.angle += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));

          const speed = s.boostTimer > 0 ? 270 : 178;
          const nx = head.x + Math.cos(s.angle) * speed * dt;
          const ny = head.y + Math.sin(s.angle) * speed * dt;

          s.trail.unshift({ x: nx, y: ny });
          const maxKeep = Math.max(45, s.length * 10 + 18);
          if (s.trail.length > maxKeep) s.trail.length = maxKeep;

          // Check fruits
          for (let fi = fruits.length - 1; fi >= 0; fi--) {
            if (Math.hypot(nx - fruits[fi].x, ny - fruits[fi].y) < 28) {
              const gain = fruits[fi].kind === 'golden' ? 2 : 1;
              s.length += gain;
              s.fruits += gain;
              soundEngine.play('pop');
              fruits[fi] = spawnFruit(fruits);
              if (isSolo) {
                setScores((prev) => {
                  const next = [...prev];
                  next[s.seat] = s.fruits;
                  return next;
                });
              }
            }
          }
        }

        // Check wall & rival-body collisions
        for (const s of snakes) {
          if (!s.active || !s.alive) continue;
          const head = s.trail[0];
          if (!head) continue;
          let crashed =
            head.x < 22 || head.x > W - 22 || head.y < 22 || head.y > H - 22;

          if (!crashed) {
            for (const other of snakes) {
              if (!other.active || !other.alive || other.seat === s.seat) continue;
              const pts = sampleTrailPoints(other.trail, other.length, SEG_SPACING);
              // Skip neck (index 0 is head) vs head-on tie
              for (let k = 0; k < pts.length; k++) {
                if (Math.hypot(head.x - pts[k].x, head.y - pts[k].y) < 23) {
                  crashed = true;
                  break;
                }
              }
              if (crashed) break;
            }
          }

          if (crashed) {
            s.alive = false;
            soundEngine.play('bump');
          }
        }

        const aliveSnakes = snakes.filter((s) => s.active && s.alive);
        if (isSolo) {
          if (aliveSnakes.length === 0) {
            soundEngine.play('win');
            setWinnerSeat(0);
            setShellStatus('gameover');
          }
        } else if (aliveSnakes.length <= 1) {
          roundResettingRef.current = true;
          const champ = aliveSnakes[0];
          if (champ) {
            champ.wins += 1;
            setScores(snakes.map((x) => x.wins));
          }
          if (champ && champ.wins >= TARGET_WINS) {
            setWinnerSeat(champ.seat);
            soundEngine.play('win');
            if (isOnline && onlineSend) {
              onlineSend({ type: 'snake:win', winnerSeat: champ.seat });
            }
            window.setTimeout(() => setShellStatus('gameover'), 420);
          } else {
            soundEngine.play('capture');
            window.setTimeout(() => {
              roundNumRef.current += 1;
              setRoundNum(roundNumRef.current);
              initRound(true);
            }, 950);
          }
        }

        if (isOnline && onlineSend) {
          syncAccum += dt;
          if (syncAccum >= 0.036) {
            syncAccum = 0;
            onlineSend({
              type: 'snake:state',
              ht: Math.round(now),
              snakes: snakes.filter((s) => s.active).map((s) => ({
                ...s,
                trail: s.trail.filter((_, idx) => idx % 2 === 0 || idx === 0),
              })),
              fruits,
              roundNum: roundNumRef.current,
            });
          }
          specAccum += dt;
          if (onlineSendSnap && specAccum >= 0.45) {
            specAccum = 0;
            onlineSendSnap({
              title: 'Tail Train',
              summary: `Round ${roundNumRef.current}`,
              entries: snakes
                .filter((s) => s.active)
                .map((s) => ({
                  seat: s.seat,
                  name: avatarsRef.current[s.seat]?.name || `P${s.seat + 1}`,
                  scoreLabel: `${s.wins}/${TARGET_WINS} wins`,
                  eliminated: !s.alive,
                })),
            });
          }
        }
      }

      // Draw Canvas
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#E5F7EE';
        ctx.fillRect(0, 0, W, H);

        // Subtle cozy grid
        ctx.strokeStyle = 'rgba(43, 40, 37, 0.06)';
        ctx.lineWidth = 1.5;
        for (let gx = 40; gx < W; gx += 40) {
          ctx.beginPath();
          ctx.moveTo(gx, 12);
          ctx.lineTo(gx, H - 12);
          ctx.stroke();
        }
        for (let gy = 40; gy < H; gy += 40) {
          ctx.beginPath();
          ctx.moveTo(12, gy);
          ctx.lineTo(W - 12, gy);
          ctx.stroke();
        }

        // Border frame
        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, W - 10, H - 10);

        // Fruits
        for (const f of fruits) {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.fillStyle = f.kind === 'golden' ? '#F2C14E' : '#F28482';
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, f.kind === 'golden' ? 12 : 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#6CC49E';
          ctx.beginPath();
          ctx.ellipse(3, -10, 5, 3, -0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Snakes: Extended tail train = player's avatar shape, Head = player's avatar with face!
        for (const s of snakes) {
          if (!s.active || !s.alive) continue;
          const avatar = avatarsRef.current[s.seat];
          const theme = getThemeForAvatar(avatar, s.seat);
          const shape = avatar.isBot ? 'star' : avatar.shape;
          const pts = sampleTrailPoints(s.trail, s.length, SEG_SPACING);

          // Draw train tail-to-neck using exact avatar shape
          for (let i = pts.length - 1; i >= 1; i--) {
            const p = pts[i];
            const taper = 1 - (i / Math.max(1, pts.length)) * 0.28;
            const segR = 13.5 * taper;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.fillStyle = i % 2 === 0 ? theme.solid : theme.soft;
            ctx.strokeStyle = '#2B2825';
            ctx.lineWidth = 2.2;
            drawAvatarShapePath(ctx, shape, segR);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Head with full Pico buddy face
          if (pts[0]) {
            drawCanvasAvatar(ctx, {
              x: pts[0].x,
              y: pts[0].y,
              radius: 17,
              avatar,
              seat: s.seat,
              lookAngle: s.angle,
              happy: s.boostTimer > 0,
              nowMs: now,
            });
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [initRound, isHostSim, isOnline, isSolo, onlineRole, onlineSend, onlineSendSnap]);

  const cornerPositions: Array<'bottom-left' | 'top-right' | 'top-left' | 'bottom-right'> = [
    'bottom-left',
    'top-right',
    'top-left',
    'bottom-right',
  ];

  const activeIndices = useMemo(
    () => Array.from(seatConfig.activeSet).sort((a, b) => a - b),
    [seatConfig.activeSet],
  );

  return (
    <GameShell
      title="Tail Train"
      status={shellStatus}
      stageBg="#FAF7F2"
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline && !isHostSim ? onExit() : resetMatch())}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat}
      winnerAvatar={seatConfig.avatars[winnerSeat]}
      outcomeTitle={
        isSolo
          ? `Collected ${scores[0] || 0} Fruits!`
          : `${seatConfig.avatars[winnerSeat]?.name || 'Captain'} Wins Tail Train!`
      }
      outcomeSubtitle={
        isSolo ? 'Keep growing that buddy train!' : `Best of ${TARGET_WINS} survival rounds.`
      }
      stats={activeIndices.map((seat) => ({
        label: seatConfig.avatars[seat].name,
        value: isSolo ? `${scores[seat] || 0} fruits` : `${scores[seat] || 0}/${TARGET_WINS} wins`,
      }))}
    >
      <SplitscreenBackdrop activeCount={seatConfig.count} avatars={seatConfig.avatars} />
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      {/* Touch Joysticks */}
      {(isOnline || setup.inputMode === 'touch') &&
        (isOnline && onlineRole
          ? [onlineRole.mySeat]
          : activeIndices.filter((s) => !seatConfig.botSet.has(s))
        ).map((seat) => (
          <CornerTouchPad
            key={seat}
            seat={seat}
            avatar={seatConfig.avatars[seat]}
            position={isOnline ? 'bottom-left' : cornerPositions[seat % 4]}
            label={seatConfig.avatars[seat].name}
            actionLabel="Boost"
            onVectorChange={(v) => {
              joyInputsRef.current[seat] = v;
            }}
            onActionPress={() => triggerBoost(seat)}
            hideKeysHint={setup.inputMode === 'touch'}
          />
        ))}

      <div className="relative z-10 w-full h-full min-h-0 flex flex-col items-center justify-center px-3 pt-14 pb-6 gap-2">
        <div className="shrink-0 flex items-center gap-3 flex-wrap justify-center">
          <span className="px-3 py-1 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 text-xs font-bold">
            {isSolo ? `Fruits: ${scores[0] || 0}` : `Round ${roundNum} · First to ${TARGET_WINS} wins`}
          </span>
          {activeIndices.map((seat) => {
            const t = getThemeForAvatar(seatConfig.avatars[seat], seat);
            return (
              <span
                key={seat}
                style={{ backgroundColor: t.soft, borderColor: t.solid }}
                className="px-2.5 py-1 rounded-xl border text-xs font-bold text-[#2B2825]"
              >
                {seatConfig.avatars[seat].name}: {scores[seat] || 0}
              </span>
            );
          })}
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md bg-[#E5F7EE]"
        >
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            className="w-full h-full block"
          />
        </AspectBoard>
      </div>
    </GameShell>
  );
};

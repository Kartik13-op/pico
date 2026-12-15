import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { AspectBoard } from '@/src/components/AspectBoard';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { CornerTouchPad, StickVec } from '@/src/components/CornerControls';
import { SplitscreenBackdrop } from '@/src/components/SplitscreenBackdrop';
import { soundEngine } from '@/src/audio/soundEngine';
import { AvatarProfile, GameMatchConfig, MatchSetupConfig, SpectatorSnapshot } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawCanvasAvatar } from '@/src/utils/canvasAvatar';
import {
  InputRateGate,
  SnapshotTimeline,
  lerp,
  lerpAngle,
  reconcilePredictedPos,
} from '@/src/utils/netSmoothing';

export interface PartyOnlineRole {
  enabled: boolean;
  isHost: boolean;
  mySeat: number;
  memberSeats: number[];
  botSeats?: number[];
  memberAvatars?: Record<number, AvatarProfile>;
  gameConfig?: GameMatchConfig;
  sendAction: (action: unknown) => void;
  incomingAction: { seq: number; action: unknown } | null;
  subscribeActions?: (cb: (act: { seq: number; gameId: string; action: unknown }) => void) => () => void;
  sendSpectatorSnapshot?: (snap: Omit<SpectatorSnapshot, 'updatedAt'>) => void;
}

interface TankProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BlasterPlayer {
  seat: number;
  team: number;
  active: boolean;
  isBot: boolean;
  x: number;
  y: number;
  angle: number;
  alive: boolean;
  cooldown: number;
  wins: number;
}

interface ShellBullet {
  id: number;
  active: boolean;
  owner: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  age: number;
}

const W = 820;
const H = 540;
const TARGET_WINS = 3;
const MAX_SEATS = 7;

const MAZE_WALLS: WallRect[] = [
  { x: 0, y: 0, w: W, h: 16 },
  { x: 0, y: H - 16, w: W, h: 16 },
  { x: 0, y: 0, w: 16, h: H },
  { x: W - 16, y: 0, w: 16, h: H },
  { x: 155, y: 98, w: 22, h: 120 },
  { x: W - 177, y: 98, w: 22, h: 120 },
  { x: 155, y: H - 218, w: 22, h: 120 },
  { x: W - 177, y: H - 218, w: 22, h: 120 },
  { x: 315, y: 168, w: 190, h: 22 },
  { x: 315, y: H - 190, w: 190, h: 22 },
  { x: W / 2 - 11, y: H / 2 - 32, w: 22, h: 64 },
];

const SPAWNS_7P = [
  { x: 76, y: H - 76, angle: -Math.PI / 4 },
  { x: W - 76, y: 76, angle: (3 * Math.PI) / 4 },
  { x: 76, y: 76, angle: Math.PI / 4 },
  { x: W - 76, y: H - 76, angle: (-3 * Math.PI) / 4 },
  { x: W / 2, y: 76, angle: Math.PI / 2 },
  { x: W / 2, y: H - 76, angle: -Math.PI / 2 },
  { x: 76, y: H / 2, angle: 0 },
];

export const TankMazeGame: React.FC<TankProps> = ({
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

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [scores, setScores] = useState<number[]>(() => Array(MAX_SEATS).fill(0));
  const [roundNum, setRoundNum] = useState(1);
  const [roundSeed, setRoundSeed] = useState(0);
  const [winnerSeat, setWinnerSeat] = useState(0);

  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const memberSeatsKey = (onlineRole?.memberSeats || []).join(',');
  const botSeatsKey = (onlineRole?.botSeats || []).join(',');

  const seatConfig = useMemo(() => {
    if (isOnline && onlineRole) {
      const mSeats = memberSeatsKey ? memberSeatsKey.split(',').map(Number) : [];
      const bSeats = botSeatsKey ? botSeatsKey.split(',').map(Number) : [];
      const botSet = new Set(bSeats);
      const activeSet = new Set([...mSeats, ...bSeats]);
      const maxUsed = Math.max(2, ...Array.from(activeSet).map((s) => s + 1));
      const count = Math.min(MAX_SEATS, maxUsed);
      const avatars = Array.from({ length: MAX_SEATS }, (_, seat) =>
        onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
      );
      return { count, activeSet, botSet, avatars };
    }
    const count = Math.min(4, Math.max(2, setup.humanCount + setup.botCount));
    const activeSet = new Set(Array.from({ length: count }, (_, i) => i));
    const botSet = new Set<number>();
    for (let seat = 0; seat < count; seat++) {
      const cfg = setup.seats?.[seat];
      if (cfg ? cfg.isBot : seat >= setup.humanCount) botSet.add(seat);
    }
    const avatars = Array.from({ length: MAX_SEATS }, (_, seat) => getSeatAvatar(setup, seat));
    return { count, activeSet, botSet, avatars };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, memberSeatsKey, botSeatsKey, setup]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef(isCountingDown);
  const avatarsRef = useRef(seatConfig.avatars);
  const onlineRef = useRef(onlineRole);
  onlineRef.current = onlineRole;

  const sticksRef = useRef<StickVec[]>(Array.from({ length: MAX_SEATS }, () => ({ x: 0, y: 0 })));
  const remoteSticksRef = useRef<StickVec[]>(Array.from({ length: MAX_SEATS }, () => ({ x: 0, y: 0 })));
  const keysRef = useRef<Set<string>>(new Set());

  const simRef = useRef({
    tanks: [] as BlasterPlayer[],
    bullets: [] as ShellBullet[],
    roundResetTimer: 0,
    round: 1,
  });
  const nextBulletIdRef = useRef(1);
  const timelineRef = useRef(
    new SnapshotTimeline<{ tanks: BlasterPlayer[]; bullets: ShellBullet[]; round: number }>(),
  );
  const inputGateRef = useRef(new InputRateGate(34, 16));
  const predMyRef = useRef<{ x: number; y: number; angle: number; round: number } | null>(null);

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);

  useEffect(() => {
    countdownRef.current = isCountingDown;
  }, [isCountingDown]);

  useEffect(() => {
    avatarsRef.current = seatConfig.avatars;
  }, [seatConfig.avatars]);

  const spawnRound = useCallback(
    (resetWins: boolean) => {
      const s = simRef.current;
      s.bullets = [];
      s.roundResetTimer = 0;
      if (resetWins) {
        s.round = 1;
        setRoundNum(1);
      }
      timelineRef.current.reset();
      inputGateRef.current.reset();
      predMyRef.current = null;
      setRoundSeed((prev) => prev + 1);

      const prevWins = s.tanks.map((t) => t.wins);
      s.tanks = Array.from({ length: MAX_SEATS }, (_, seat) => {
        const active = seatConfig.activeSet.has(seat);
        const sp = SPAWNS_7P[seat % SPAWNS_7P.length];
        return {
          seat,
          team: !isOnline && setup.teamMode === 'teams' ? seat % 2 : seat,
          active,
          isBot: seatConfig.botSet.has(seat),
          x: sp.x,
          y: sp.y,
          angle: sp.angle,
          alive: active,
          cooldown: 0,
          wins: resetWins ? 0 : prevWins[seat] || 0,
        };
      });
      setScores(s.tanks.map((t) => t.wins));
    },
    [isOnline, seatConfig.activeSet, seatConfig.botSet, setup.teamMode],
  );

  useEffect(() => {
    spawnRound(true);
  }, [spawnRound]);

  const fireBlaster = useCallback((seat: number) => {
    if (shellRef.current !== 'playing' || countdownRef.current) return;
    if (onlineRef.current?.enabled && !onlineRef.current.isHost) {
      onlineRef.current.sendAction({ type: 'tanks:fire', seat });
      soundEngine.play('tankShoot');
      return;
    }

    const t = simRef.current.tanks[seat];
    if (!t || !t.active || !t.alive || t.cooldown > 0) return;
    const activeOwn = simRef.current.bullets.filter((b) => b.active && b.owner === seat).length;
    if (activeOwn >= 3) return;

    const speed = 355;
    simRef.current.bullets.push({
      id: nextBulletIdRef.current++,
      active: true,
      owner: seat,
      x: t.x + Math.cos(t.angle) * 24,
      y: t.y + Math.sin(t.angle) * 24,
      vx: Math.cos(t.angle) * speed,
      vy: Math.sin(t.angle) * speed,
      bounces: 3,
      age: 0,
    });
    t.cooldown = 0.44;
    soundEngine.play('tankShoot');
  }, []);

  const lastActionSeqRef = useRef<number>(-1);

  const handleIncomingTankAction = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastActionSeqRef.current) return;
      lastActionSeqRef.current = seq;
      const act = rawAct as {
        type?: string;
        ht?: number;
        seat?: number;
        x?: number;
        y?: number;
        tanks?: BlasterPlayer[];
        bullets?: ShellBullet[];
        round?: number;
        winnerSeat?: number;
        status?: ShellStatus;
      };

      if (onlineRef.current?.isHost) {
        if (act?.type === 'tanks:input' && typeof act.seat === 'number') {
          remoteSticksRef.current[act.seat] = {
            x: Number(act.x) || 0,
            y: Number(act.y) || 0,
          };
        } else if (act?.type === 'tanks:fire' && typeof act.seat === 'number') {
          fireBlaster(act.seat);
        }
      } else if (act?.type === 'tanks:sync' && Array.isArray(act.tanks) && Array.isArray(act.bullets)) {
        const nextRound = typeof act.round === 'number' ? act.round : simRef.current.round;
        if (nextRound !== simRef.current.round) {
          timelineRef.current.reset();
          predMyRef.current = null;
          simRef.current.round = nextRound;
          setRoundNum(nextRound);
        }
        const clonedTanks = act.tanks.map((t) => ({ ...t }));
        const clonedBullets = act.bullets.map((b) => ({ ...b }));
        timelineRef.current.push(act.ht ?? performance.now(), {
          tanks: clonedTanks,
          bullets: clonedBullets,
          round: nextRound,
        });
        if (simRef.current.tanks.length === 0 || act.status === 'gameover') {
          simRef.current.tanks = clonedTanks.map((t) => ({ ...t }));
          simRef.current.bullets = clonedBullets.map((b) => ({ ...b }));
        }
        setScores(act.tanks.map((t) => t.wins));
        if (typeof act.winnerSeat === 'number') setWinnerSeat(act.winnerSeat);
        if (act.status && act.status !== shellRef.current) {
          setShellStatus(act.status);
        }
      }
    },
    [fireBlaster],
  );

  // Subscribe to online action stream (never drops simultaneous client packets)
  useEffect(() => {
    if (!isOnline || !onlineRole?.subscribeActions) return;
    return onlineRole.subscribeActions((item) => {
      if (item.gameId === 'tanks') {
        handleIncomingTankAction(item.seq, item.action);
      }
    });
  }, [handleIncomingTankAction, isOnline, onlineRole?.subscribeActions]);

  // Fallback for single incomingAction prop
  useEffect(() => {
    if (!isOnline || !onlineRole?.incomingAction) return;
    handleIncomingTankAction(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncomingTankAction, isOnline, onlineRole?.incomingAction]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (shellRef.current !== 'playing' || countdownRef.current) return;
      const k = e.key.toLowerCase();
      keysRef.current.add(k);

      if (isOnline && onlineRef.current) {
        if (
          e.code === 'ShiftLeft' ||
          e.code === 'Space' ||
          k === 'q' ||
          k === 'r' ||
          k === 'u' ||
          e.code === 'ControlRight'
        ) {
          e.preventDefault();
          fireBlaster(onlineRef.current.mySeat);
        }
        return;
      }

      if (k === 'q' || e.code === 'ShiftLeft' || e.code === 'Space') {
        e.preventDefault();
        fireBlaster(0);
      } else if (k === 'r' || e.code === 'ShiftRight') {
        e.preventDefault();
        fireBlaster(1);
      } else if (k === 'u' || e.key === 'Enter') {
        e.preventDefault();
        fireBlaster(2);
      } else if (e.code === 'ControlRight') {
        e.preventDefault();
        fireBlaster(3);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const clr = () => keysRef.current.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clr);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clr);
    };
  }, [fireBlaster, isOnline]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastSyncSent = 0;
    let lastSpecSent = 0;

    const circleIntersectsRect = (cx: number, cy: number, r: number, rect: WallRect) => {
      const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
      const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
      return Math.hypot(cx - closestX, cy - closestY) < r;
    };

    const getKeyVec = (seat: number): StickVec => {
      const k = keysRef.current;
      let x = 0;
      let y = 0;
      if (isOnline) {
        if (seat !== onlineRef.current?.mySeat) return { x: 0, y: 0 };
        if (k.has('a') || k.has('arrowleft')) x -= 1;
        if (k.has('d') || k.has('arrowright')) x += 1;
        if (k.has('w') || k.has('arrowup')) y -= 1;
        if (k.has('s') || k.has('arrowdown')) y += 1;
      } else if (seat === 0) {
        if (k.has('a')) x -= 1;
        if (k.has('d')) x += 1;
        if (k.has('w')) y -= 1;
        if (k.has('s')) y += 1;
      } else if (seat === 1) {
        if (k.has('f')) x -= 1;
        if (k.has('h')) x += 1;
        if (k.has('t')) y -= 1;
        if (k.has('g')) y += 1;
      } else if (seat === 2) {
        if (k.has('j')) x -= 1;
        if (k.has('l')) x += 1;
        if (k.has('i')) y -= 1;
        if (k.has('k')) y += 1;
      } else if (seat === 3) {
        if (k.has('arrowleft')) x -= 1;
        if (k.has('arrowright')) x += 1;
        if (k.has('arrowup')) y -= 1;
        if (k.has('arrowdown')) y += 1;
      }
      const len = Math.hypot(x, y);
      return len > 1 ? { x: x / len, y: y / len } : { x, y };
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const s = simRef.current;
      const role = onlineRef.current;

      // Non-host online client streams rate-gated inputs and renders interpolated/predicted state
      if (role?.enabled && !role.isHost) {
        const mySeat = role.mySeat;
        let lx = sticksRef.current[mySeat]?.x || 0;
        let ly = sticksRef.current[mySeat]?.y || 0;
        if (Math.hypot(lx, ly) < 0.05) {
          const kv = getKeyVec(mySeat);
          lx = kv.x;
          ly = kv.y;
        }
        if (inputGateRef.current.shouldSend(lx, ly, now)) {
          role.sendAction({ type: 'tanks:input', seat: mySeat, x: lx, y: ly });
        }

        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha, extrapSec } = sampled;
          const prevTanks = new Map(prev.tanks.map((t) => [t.seat, t]));
          const prevBullets = new Map(prev.bullets.map((b) => [b.id, b]));

          s.tanks = next.tanks.map((nt) => {
            const pt = prevTanks.get(nt.seat) || nt;
            const authX = lerp(pt.x, nt.x, alpha);
            const authY = lerp(pt.y, nt.y, alpha);
            const authAngle = lerpAngle(pt.angle, nt.angle, alpha);

            if (nt.seat === mySeat && nt.alive && shellRef.current === 'playing') {
              const pred = predMyRef.current;
              if (!pred || pred.round !== next.round || !pt.alive) {
                predMyRef.current = { x: authX, y: authY, angle: authAngle, round: next.round };
                return { ...nt, x: authX, y: authY, angle: authAngle };
              }
              if (Math.hypot(lx, ly) > 0.1) {
                pred.angle = Math.atan2(ly, lx);
                const spd = 165;
                const nx = pred.x + lx * spd * dt;
                const ny = pred.y + ly * spd * dt;
                if (!MAZE_WALLS.some((w) => circleIntersectsRect(nx, pred.y, 16, w))) {
                  pred.x = nx;
                }
                if (!MAZE_WALLS.some((w) => circleIntersectsRect(pred.x, ny, 16, w))) {
                  pred.y = ny;
                }
              } else {
                pred.angle = lerpAngle(pred.angle, authAngle, Math.min(1, 12 * dt));
              }
              const rec = reconcilePredictedPos(pred.x, pred.y, authX, authY, dt, {
                teleportDist: 110,
                hardPullDist: 26,
                gentleRate: 5,
                firmRate: 14,
              });
              pred.x = rec.x;
              pred.y = rec.y;
              return { ...nt, x: pred.x, y: pred.y, angle: pred.angle };
            }

            if (nt.seat === mySeat && !nt.alive) {
              predMyRef.current = null;
            }
            return { ...nt, x: authX, y: authY, angle: authAngle };
          });

          s.bullets = next.bullets.map((nb) => {
            const pb = prevBullets.get(nb.id);
            const bx = pb ? lerp(pb.x, nb.x, alpha) + nb.vx * extrapSec : nb.x + nb.vx * extrapSec;
            const by = pb ? lerp(pb.y, nb.y, alpha) + nb.vy * extrapSec : nb.y + nb.vy * extrapSec;
            return { ...nb, x: bx, y: by };
          });
        }
      }

      if (isHostSim && shellRef.current === 'playing' && !countdownRef.current) {
        if (s.roundResetTimer > 0) {
          s.roundResetTimer -= dt;
          if (s.roundResetTimer <= 0) {
            s.round += 1;
            setRoundNum(s.round);
            spawnRound(false);
          }
        } else {
          for (const t of s.tanks) {
            if (!t.active || !t.alive) continue;
            t.cooldown = Math.max(0, t.cooldown - dt);

            let ix = sticksRef.current[t.seat]?.x || 0;
            let iy = sticksRef.current[t.seat]?.y || 0;
            if (role?.enabled && t.seat !== role.mySeat && !t.isBot) {
              ix = remoteSticksRef.current[t.seat]?.x || 0;
              iy = remoteSticksRef.current[t.seat]?.y || 0;
            } else if (Math.hypot(ix, iy) < 0.05) {
              const kv = getKeyVec(t.seat);
              ix = kv.x;
              iy = kv.y;
            }

            if (t.isBot) {
              const target = s.tanks.find(
                (o) => o.active && o.alive && o.team !== t.team,
              );
              if (target) {
                const angToTarget = Math.atan2(target.y - t.y, target.x - t.x);
                const orbit = angToTarget + Math.sin(now * 0.0012 + t.seat * 2) * 0.85;
                ix = Math.cos(orbit) * 0.78;
                iy = Math.sin(orbit) * 0.78;
                const muzzleX = t.x + Math.cos(angToTarget) * 42;
                const muzzleY = t.y + Math.sin(angToTarget) * 42;
                const wallBlocked = MAZE_WALLS.some((w) => circleIntersectsRect(muzzleX, muzzleY, 8, w));
                if (!wallBlocked && t.cooldown <= 0 && Math.random() < 0.018) {
                  t.angle = angToTarget;
                  fireBlaster(t.seat);
                }
              }
            }

            if (Math.hypot(ix, iy) > 0.1) {
              t.angle = Math.atan2(iy, ix);
              const spd = 165;
              const nx = t.x + ix * spd * dt;
              const ny = t.y + iy * spd * dt;
              if (!MAZE_WALLS.some((w) => circleIntersectsRect(nx, t.y, 16, w))) {
                t.x = nx;
              }
              if (!MAZE_WALLS.some((w) => circleIntersectsRect(t.x, ny, 16, w))) {
                t.y = ny;
              }
            }
          }

          for (const b of s.bullets) {
            if (!b.active) continue;
            b.age += dt;
            const nextX = b.x + b.vx * dt;
            const nextY = b.y + b.vy * dt;

            let hitX = false;
            let hitY = false;
            for (const w of MAZE_WALLS) {
              if (circleIntersectsRect(nextX, b.y, 5, w)) hitX = true;
              if (circleIntersectsRect(b.x, nextY, 5, w)) hitY = true;
            }

            if (hitX || hitY) {
              if (b.bounces <= 0) {
                b.active = false;
                continue;
              }
              if (hitX) b.vx = -b.vx;
              if (hitY) b.vy = -b.vy;
              b.bounces -= 1;
              soundEngine.play('bounce');
            } else {
              b.x = nextX;
              b.y = nextY;
            }

            for (const t of s.tanks) {
              if (!t.active || !t.alive) continue;
              if (t.seat === b.owner && b.age < 0.18) continue;
              if (Math.hypot(b.x - t.x, b.y - t.y) < 19) {
                b.active = false;
                t.alive = false;
                soundEngine.play('bump');
                break;
              }
            }
          }

          // Cull inactive bullets cleanly
          if (s.bullets.length > 24) {
            s.bullets = s.bullets.filter((b) => b.active);
          }

          const alive = s.tanks.filter((t) => t.active && t.alive);
          const aliveTeams = new Set(alive.map((t) => t.team));
          if (aliveTeams.size <= 1 && s.roundResetTimer === 0) {
            if (alive.length >= 1) {
              const winTeam = alive[0].team;
              const winners = s.tanks.filter((t) => t.active && t.team === winTeam);
              winners.forEach((w) => (w.wins += 1));
              setScores(s.tanks.map((t) => t.wins));
              if (winners[0].wins >= TARGET_WINS) {
                setWinnerSeat(winners[0].seat);
                soundEngine.play('win');
                setShellStatus('gameover');
                if (role?.enabled && role.isHost) {
                  role.sendAction({
                    type: 'tanks:sync',
                    ht: Math.round(now),
                    tanks: s.tanks,
                    bullets: s.bullets.filter((b) => b.active),
                    round: s.round,
                    winnerSeat: winners[0].seat,
                    status: 'gameover',
                  });
                }
              } else {
                s.roundResetTimer = 1.05;
              }
            } else {
              s.roundResetTimer = 0.9;
            }
          }
        }

        // Host broadcasts timestamped 7P simulation snapshot at ~28Hz
        if (role?.enabled && role.isHost && now - lastSyncSent > 36) {
          lastSyncSent = now;
          role.sendAction({
            type: 'tanks:sync',
            ht: Math.round(now),
            tanks: s.tanks,
            bullets: s.bullets.filter((b) => b.active),
            round: s.round,
            status: shellRef.current,
          });
        }

        // Host sends Spectator scoreboard snapshot at ~3Hz
        if (role?.enabled && role.isHost && role.sendSpectatorSnapshot && now - lastSpecSent > 320) {
          lastSpecSent = now;
          role.sendSpectatorSnapshot({
            title: `Blaster Maze · Round ${s.round}`,
            summary: `First to ${TARGET_WINS} wins`,
            entries: s.tanks
              .filter((t) => t.active)
              .map((t) => ({
                seat: t.seat,
                name: avatarsRef.current[t.seat]?.name || `Player ${t.seat + 1}`,
                scoreLabel: `${t.wins}/${TARGET_WINS} wins`,
                eliminated: !t.alive,
              })),
          });
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FAF7F2';
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = '#E6DFD3';
        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 2.5;
        for (const w of MAZE_WALLS) {
          ctx.beginPath();
          ctx.roundRect(w.x, w.y, w.w, w.h, w.x === 0 || w.y === 0 ? 0 : 6);
          ctx.fill();
          ctx.stroke();
        }

        for (const b of s.bullets) {
          if (!b.active) continue;
          const bTheme = getThemeForAvatar(avatarsRef.current[b.owner], b.owner);
          ctx.fillStyle = bTheme.solid;
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(b.x, b.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        for (const t of s.tanks) {
          if (!t.active || !t.alive) continue;
          const av = avatarsRef.current[t.seat];
          drawCanvasAvatar(ctx, {
            x: t.x,
            y: t.y,
            radius: 16,
            avatar: av,
            seat: t.seat,
            lookAngle: t.angle,
            gunAngle: t.angle,
            nowMs: now,
            teamRingColor:
              !isOnline && setup.teamMode === 'teams'
                ? t.team === 0
                  ? '#FFFDF8'
                  : '#2B2825'
                : undefined,
          });
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fireBlaster, isHostSim, isOnline, setup.teamMode, spawnRound]);

  const padPositions: ('bottom-left' | 'top-right' | 'top-left' | 'bottom-right')[] = [
    'bottom-left',
    'top-right',
    'top-left',
    'bottom-right',
  ];

  const activeTanks = simRef.current.tanks.filter((t) => t.active);

  return (
    <GameShell
      title="Blaster Maze"
      status={shellStatus}
      stageBg={
        isOnline && onlineRole
          ? getThemeForAvatar(seatConfig.avatars[onlineRole.mySeat], onlineRole.mySeat).soft
          : undefined
      }
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => {
        if (isOnline) {
          onExit();
        } else {
          spawnRound(true);
          setShellStatus('playing');
        }
      }}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat}
      winnerAvatar={seatConfig.avatars[winnerSeat]}
      outcomeTitle={
        !isOnline && setup.teamMode === 'teams'
          ? `Team ${winnerSeat % 2 === 0 ? `${seatConfig.avatars[0].name} & ${seatConfig.avatars[2].name}` : `${seatConfig.avatars[1].name} & ${seatConfig.avatars[3].name}`} Wins!`
          : `${seatConfig.avatars[winnerSeat]?.name || 'Blaster'} Rules the Maze!`
      }
      outcomeSubtitle={`First to ${TARGET_WINS} round wins.`}
      stats={activeTanks.map((t) => ({
        label: seatConfig.avatars[t.seat]?.name || `P${t.seat + 1}`,
        value: `${scores[t.seat] || 0} / ${TARGET_WINS}`,
      }))}
    >
      {!isOnline && (
        <SplitscreenBackdrop activeCount={Math.min(4, seatConfig.count)} avatars={seatConfig.avatars} />
      )}
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="relative z-10 w-full h-full min-h-0 flex flex-col items-center justify-center p-2 pt-11 pb-12">
        <div className="shrink-0 flex items-center gap-1.5 mb-1.5 text-xs font-bold tabular-nums flex-wrap justify-center max-w-4xl">
          <span className="px-2.5 py-0.5 rounded-lg bg-[#FFFDF8] border border-[#2B2825]/15 text-[#2B2825]">
            Round {roundNum}
          </span>
          {activeTanks.map((t) => {
            const av = seatConfig.avatars[t.seat];
            const theme = getThemeForAvatar(av, t.seat);
            return (
              <span
                key={t.seat}
                className={`px-2 py-0.5 rounded-lg border border-[#2B2825]/15 ${
                  !t.alive ? 'opacity-45 line-through' : ''
                }`}
                style={{
                  backgroundColor: theme.soft,
                  color: theme.ink,
                }}
              >
                {av?.name || `P${t.seat + 1}`}: {scores[t.seat] || 0}
              </span>
            );
          })}
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md"
        >
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            data-testid="tanks-canvas"
            className="w-full h-full block"
          />
        </AspectBoard>
      </div>

      {isOnline && onlineRole ? (
        <CornerTouchPad
          seat={onlineRole.mySeat}
          avatar={seatConfig.avatars[onlineRole.mySeat]}
          position="bottom-left"
          label={seatConfig.avatars[onlineRole.mySeat]?.name || 'You'}
          actionLabel="Fire"
          onVectorChange={(v) => {
            sticksRef.current[onlineRole.mySeat] = v;
          }}
          onActionPress={() => fireBlaster(onlineRole.mySeat)}
        />
      ) : (
        setup.inputMode === 'touch' &&
        Array.from({ length: setup.humanCount }).map((_, seat) => (
          <CornerTouchPad
            key={seat}
            seat={seat}
            avatar={seatConfig.avatars[seat]}
            position={padPositions[seat]}
            label={seatConfig.avatars[seat].name}
            actionLabel="Fire"
            onVectorChange={(v) => {
              sticksRef.current[seat] = v;
            }}
            onActionPress={() => fireBlaster(seat)}
          />
        ))
      )}
    </GameShell>
  );
};

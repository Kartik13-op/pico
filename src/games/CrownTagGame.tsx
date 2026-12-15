import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { AspectBoard } from '@/src/components/AspectBoard';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { CornerTouchPad, StickVec } from '@/src/components/CornerControls';
import { SplitscreenBackdrop } from '@/src/components/SplitscreenBackdrop';
import { soundEngine } from '@/src/audio/soundEngine';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawCanvasAvatar } from '@/src/utils/canvasAvatar';
import {
  InputRateGate,
  SnapshotTimeline,
  lerp,
  reconcilePredictedPos,
} from '@/src/utils/netSmoothing';
import { PartyOnlineRole } from '@/src/games/TankMazeGame';

interface CrownTagProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface Runner {
  seat: number;
  active: boolean;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dashCd: number;
  dashTimer: number;
  score: number;
}

interface Pillar {
  x: number;
  y: number;
  r: number;
}

const W = 880;
const H = 560;
const R = 21;
const TARGET_SCORE = 15;
const PILLARS: Pillar[] = [
  { x: 255, y: 175, r: 28 },
  { x: 625, y: 175, r: 28 },
  { x: 255, y: 385, r: 28 },
  { x: 625, y: 385, r: 28 },
];

const SPAWNS = [
  { x: 140, y: 120 },
  { x: 740, y: 120 },
  { x: 140, y: 440 },
  { x: 740, y: 440 },
  { x: 440, y: 95 },
  { x: 440, y: 465 },
  { x: 110, y: 280 },
];

export const CrownTagGame: React.FC<CrownTagProps> = ({
  setup,
  onlineRole,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);
  const onlineIsHost = Boolean(onlineRole?.isHost);
  const onlineMySeat = onlineRole?.mySeat ?? 0;
  const memberSeatsKey = onlineRole?.memberSeats?.join(',') || '';
  const botSeatsKey = onlineRole?.botSeats?.join(',') || '';
  const onlineSend = onlineRole?.sendAction;
  const onlineSub = onlineRole?.subscribeActions;
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;

  const seatConfig = useMemo(() => {
    if (isOnline && onlineRole) {
      const mSeats = memberSeatsKey ? memberSeatsKey.split(',').map(Number) : [0];
      const bSeats = botSeatsKey ? botSeatsKey.split(',').map(Number) : [];
      const botSet = new Set(bSeats);
      const allSeats = Array.from(new Set([...mSeats, ...bSeats])).sort((a, b) => a - b).slice(0, 7);
      return allSeats.map((seat) => ({
        seat,
        isBot: botSet.has(seat),
        avatar: onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
      }));
    }
    const total = Math.max(2, Math.min(4, setup.humanCount + setup.botCount));
    return Array.from({ length: total }, (_, seat) => {
      const cfg = setup.seats?.[seat];
      return {
        seat,
        isBot: cfg ? cfg.isBot : seat >= setup.humanCount,
        avatar: getSeatAvatar(setup, seat),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botSeatsKey, isOnline, memberSeatsKey, setup]);

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [scores, setScores] = useState<number[]>(Array(7).fill(0));
  const [crownHolder, setCrownHolder] = useState<number | null>(null);
  const [winnerSeat, setWinnerSeat] = useState<number | null>(null);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runnersRef = useRef<Runner[]>([]);
  const crownRef = useRef<{ holder: number | null; x: number; y: number; stealCd: number }>({
    holder: null,
    x: W / 2,
    y: H / 2,
    stealCd: 0,
  });
  const sticksRef = useRef<Record<number, StickVec>>({});
  const keysRef = useRef<Set<string>>(new Set());
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef<boolean>(isCountingDown);
  const avatarsRef = useRef<Record<number, AvatarProfile>>({});
  const syncClockRef = useRef(0);
  const specClockRef = useRef(0);
  const timelineRef = useRef(
    new SnapshotTimeline<{
      runners: Array<{ seat: number; x: number; y: number; vx: number; vy: number; dashTimer: number; score: number }>;
      crown: { holder: number | null; x: number; y: number };
    }>(),
  );
  const inputGateRef = useRef(new InputRateGate(34, 16));
  const predMyRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);
  useEffect(() => {
    countdownRef.current = isCountingDown;
  }, [isCountingDown]);
  useEffect(() => {
    const map: Record<number, AvatarProfile> = {};
    for (const s of seatConfig) map[s.seat] = s.avatar;
    avatarsRef.current = map;
  }, [seatConfig]);

  const resetGame = useCallback(() => {
    runnersRef.current = seatConfig.map((cfg, idx) => {
      const sp = SPAWNS[idx % SPAWNS.length];
      return {
        seat: cfg.seat,
        active: true,
        isBot: cfg.isBot,
        x: sp.x,
        y: sp.y,
        vx: 0,
        vy: 0,
        dashCd: 0,
        dashTimer: 0,
        score: 0,
      };
    });
    crownRef.current = { holder: null, x: W / 2, y: H / 2, stealCd: 0 };
    timelineRef.current.reset();
    inputGateRef.current.reset();
    predMyRef.current = null;
    setScores(Array(7).fill(0));
    setCrownHolder(null);
    setWinnerSeat(null);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [seatConfig]);

  useEffect(() => {
    resetGame();
  }, [resetGame]);

  const triggerDash = useCallback(
    (seat: number, fromRemote = false) => {
      if (shellRef.current !== 'playing' || countdownRef.current) return;
      if (isOnline && !onlineIsHost && !fromRemote && onlineSend) {
        onlineSend({ type: 'crowntag:dash', seat });
        return;
      }
      const r = runnersRef.current.find((p) => p.seat === seat);
      if (!r || r.dashCd > 0) return;
      r.dashTimer = 0.24;
      r.dashCd = 1.1;
      soundEngine.play('hop');
    },
    [isOnline, onlineIsHost, onlineSend],
  );

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keysRef.current.add(e.code);
      if (e.repeat) return;
      if (isOnline) {
        if (e.code === 'KeyQ' || e.code === 'Space' || e.code === 'ShiftLeft') {
          e.preventDefault();
          triggerDash(onlineMySeat);
        }
        return;
      }
      if (e.code === 'KeyQ') triggerDash(0);
      if (e.code === 'KeyR') triggerDash(1);
      if (e.code === 'KeyU') triggerDash(2);
      if (e.code === 'ControlRight') triggerDash(3);
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [isOnline, onlineMySeat, triggerDash]);

  const handleIncoming = useCallback(
    (_seq: number, rawAct: unknown) => {
      const act = rawAct as {
        type?: string;
        ht?: number;
        seat?: number;
        dx?: number;
        dy?: number;
        runners?: Array<{
          seat: number;
          x: number;
          y: number;
          vx?: number;
          vy?: number;
          dashTimer?: number;
          score: number;
        }>;
        crown?: { holder: number | null; x: number; y: number };
        winner?: number | null;
      };
      if (act?.type === 'crowntag:input' && typeof act.seat === 'number' && onlineIsHost) {
        sticksRef.current[act.seat] = { x: act.dx || 0, y: act.dy || 0 };
      } else if (act?.type === 'crowntag:dash' && typeof act.seat === 'number' && onlineIsHost) {
        triggerDash(act.seat, true);
      } else if (act?.type === 'crowntag:sync' && !onlineIsHost) {
        if (Array.isArray(act.runners) && act.crown) {
          const snapRunners = act.runners.map((rr) => ({
            seat: rr.seat,
            x: rr.x,
            y: rr.y,
            vx: rr.vx ?? 0,
            vy: rr.vy ?? 0,
            dashTimer: rr.dashTimer ?? 0,
            score: rr.score,
          }));
          timelineRef.current.push(act.ht ?? performance.now(), {
            runners: snapRunners,
            crown: { ...act.crown },
          });
          const arr = Array(7).fill(0);
          for (const rr of act.runners) arr[rr.seat] = Math.floor(rr.score);
          setScores(arr);
          setCrownHolder(act.crown.holder);
        }
        if (typeof act.winner === 'number' && shellRef.current === 'playing') {
          setWinnerSeat(act.winner);
          soundEngine.play('win');
          setShellStatus('gameover');
        }
      }
    },
    [onlineIsHost, triggerDash],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((inc) => {
      if (inc.gameId !== 'crowntag') return;
      handleIncoming(inc.seq, inc.action);
    });
  }, [handleIncoming, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleIncoming(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncoming, isOnline, onlineRole?.incomingAction, onlineSub]);

  const readHumanInput = useCallback(
    (seat: number): StickVec => {
      if (!isOnline && setup.inputMode === 'keyboard') {
        const k = keysRef.current;
        let dx = 0;
        let dy = 0;
        if (seat === 0) {
          if (k.has('KeyA')) dx -= 1;
          if (k.has('KeyD')) dx += 1;
          if (k.has('KeyW')) dy -= 1;
          if (k.has('KeyS')) dy += 1;
        } else if (seat === 1) {
          if (k.has('KeyF')) dx -= 1;
          if (k.has('KeyH')) dx += 1;
          if (k.has('KeyT')) dy -= 1;
          if (k.has('KeyG')) dy += 1;
        } else if (seat === 2) {
          if (k.has('KeyJ')) dx -= 1;
          if (k.has('KeyL')) dx += 1;
          if (k.has('KeyI')) dy -= 1;
          if (k.has('KeyK')) dy += 1;
        } else if (seat === 3) {
          if (k.has('ArrowLeft')) dx -= 1;
          if (k.has('ArrowRight')) dx += 1;
          if (k.has('ArrowUp')) dy -= 1;
          if (k.has('ArrowDown')) dy += 1;
        }
        const m = Math.hypot(dx, dy);
        if (m > 0) return { x: dx / m, y: dy / m };
      }
      if (isOnline && seat === onlineMySeat) {
        const k = keysRef.current;
        let dx = 0;
        let dy = 0;
        if (k.has('KeyA') || k.has('ArrowLeft')) dx -= 1;
        if (k.has('KeyD') || k.has('ArrowRight')) dx += 1;
        if (k.has('KeyW') || k.has('ArrowUp')) dy -= 1;
        if (k.has('KeyS') || k.has('ArrowDown')) dy += 1;
        const m = Math.hypot(dx, dy);
        if (m > 0) return { x: dx / m, y: dy / m };
      }
      return sticksRef.current[seat] || { x: 0, y: 0 };
    },
    [isOnline, onlineMySeat, setup.inputMode],
  );

  // Client input stream is event/rate-gated inside the RAF loop for low latency

  // Physics loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const draw = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      ctx.fillStyle = '#FAF7F2';
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = '#E6DFD2';
      ctx.lineWidth = 2;
      for (let gx = 80; gx < W; gx += 80) {
        ctx.beginPath();
        ctx.moveTo(gx, 24);
        ctx.lineTo(gx, H - 24);
        ctx.stroke();
      }
      for (let gy = 80; gy < H; gy += 80) {
        ctx.beginPath();
        ctx.moveTo(24, gy);
        ctx.lineTo(W - 24, gy);
        ctx.stroke();
      }

      ctx.strokeStyle = '#2B2825';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 18, W - 36, H - 36);

      for (const pil of PILLARS) {
        ctx.fillStyle = '#EFE9DD';
        ctx.beginPath();
        ctx.arc(pil.x, pil.y, pil.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#2B2825';
        ctx.stroke();
      }

      const crown = crownRef.current;
      if (crown.holder === null) {
        const pulse = Math.sin(nowMs / 180) * 3;
        ctx.save();
        ctx.translate(crown.x, crown.y + pulse);
        ctx.fillStyle = '#F2C14E';
        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-14, 9);
        ctx.lineTo(-16, -8);
        ctx.lineTo(-6, 0);
        ctx.lineTo(0, -13);
        ctx.lineTo(6, 0);
        ctx.lineTo(16, -8);
        ctx.lineTo(14, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      for (const p of runnersRef.current) {
        const isKing = crown.holder === p.seat;
        const speedBoost = p.dashTimer > 0;
        if (speedBoost) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, R + 7, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(242, 193, 78, 0.35)';
          ctx.fill();
        }
        drawCanvasAvatar(ctx, {
          x: p.x,
          y: p.y,
          radius: R,
          avatar: avatarsRef.current[p.seat],
          seat: p.seat,
          happy: isKing,
          nowMs,
        });
        if (isKing) {
          ctx.save();
          ctx.translate(p.x, p.y - R - 10);
          ctx.fillStyle = '#F2C14E';
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-10, 6);
          ctx.lineTo(-12, -5);
          ctx.lineTo(-4, 0);
          ctx.lineTo(0, -8);
          ctx.lineTo(4, 0);
          ctx.lineTo(12, -5);
          ctx.lineTo(10, 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (isOnline && !onlineIsHost) {
        const localVec = readHumanInput(onlineMySeat);
        if (onlineSend && shellRef.current === 'playing' && inputGateRef.current.shouldSend(localVec.x, localVec.y, now)) {
          onlineSend({ type: 'crowntag:input', seat: onlineMySeat, dx: localVec.x, dy: localVec.y });
        }

        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha, extrapSec } = sampled;
          const prevBySeat = new Map(prev.runners.map((r) => [r.seat, r]));
          crownRef.current.holder = next.crown.holder;

          for (const nr of next.runners) {
            const target = runnersRef.current.find((p) => p.seat === nr.seat);
            if (!target) continue;
            const pr = prevBySeat.get(nr.seat) || nr;
            const authX = Math.max(20 + R, Math.min(W - 20 - R, lerp(pr.x, nr.x, alpha) + nr.vx * extrapSec * 0.65));
            const authY = Math.max(20 + R, Math.min(H - 20 - R, lerp(pr.y, nr.y, alpha) + nr.vy * extrapSec * 0.65));
            target.score = nr.score;
            target.dashTimer = lerp(pr.dashTimer, nr.dashTimer, alpha);

            if (nr.seat === onlineMySeat && shellRef.current === 'playing') {
              const pred = predMyRef.current;
              if (!pred) {
                predMyRef.current = { x: authX, y: authY };
                target.x = authX;
                target.y = authY;
              } else {
                const speed = target.dashTimer > 0 ? 410 : next.crown.holder === onlineMySeat ? 235 : 265;
                pred.x = Math.max(20 + R, Math.min(W - 20 - R, pred.x + localVec.x * speed * dt));
                pred.y = Math.max(20 + R, Math.min(H - 20 - R, pred.y + localVec.y * speed * dt));
                for (const pil of PILLARS) {
                  const dx = pred.x - pil.x;
                  const dy = pred.y - pil.y;
                  const dist = Math.hypot(dx, dy);
                  const minD = R + pil.r;
                  if (dist < minD && dist > 0.01) {
                    pred.x = pil.x + (dx / dist) * minD;
                    pred.y = pil.y + (dy / dist) * minD;
                  }
                }
                const rec = reconcilePredictedPos(pred.x, pred.y, authX, authY, dt, {
                  teleportDist: 140,
                  hardPullDist: 32,
                  gentleRate: 5,
                  firmRate: 14,
                });
                pred.x = rec.x;
                pred.y = rec.y;
                target.x = pred.x;
                target.y = pred.y;
              }
            } else {
              target.x = authX;
              target.y = authY;
            }
          }

          if (next.crown.holder !== null) {
            const king = runnersRef.current.find((p) => p.seat === next.crown.holder);
            if (king) {
              crownRef.current.x = king.x;
              crownRef.current.y = king.y;
            }
          } else {
            crownRef.current.x = lerp(prev.crown.x, next.crown.x, alpha);
            crownRef.current.y = lerp(prev.crown.y, next.crown.y, alpha);
          }
        }
      }

      if (shellRef.current === 'playing' && !countdownRef.current && (!isOnline || onlineIsHost)) {
        const crown = crownRef.current;
        crown.stealCd = Math.max(0, crown.stealCd - dt);

        for (const p of runnersRef.current) {
          p.dashCd = Math.max(0, p.dashCd - dt);
          p.dashTimer = Math.max(0, p.dashTimer - dt);

          let input: StickVec = { x: 0, y: 0 };
          if (p.isBot) {
            if (crown.holder === p.seat) {
              // Flee nearest rival
              const nearest = runnersRef.current
                .filter((o) => o.seat !== p.seat)
                .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
              if (nearest) {
                const dx = p.x - nearest.x;
                const dy = p.y - nearest.y;
                const d = Math.hypot(dx, dy) || 1;
                input = { x: dx / d, y: dy / d };
                if (d < 95 && p.dashCd <= 0) triggerDash(p.seat);
              }
            } else {
              const target =
                crown.holder !== null
                  ? runnersRef.current.find((r) => r.seat === crown.holder) || crown
                  : crown;
              const dx = target.x - p.x;
              const dy = target.y - p.y;
              const d = Math.hypot(dx, dy) || 1;
              input = { x: dx / d, y: dy / d };
              if (d < 120 && p.dashCd <= 0 && Math.random() < 0.04) triggerDash(p.seat);
            }
          } else {
            input = readHumanInput(p.seat);
          }

          const speed = p.dashTimer > 0 ? 410 : crown.holder === p.seat ? 235 : 265;
          p.vx = input.x * speed;
          p.vy = input.y * speed;
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          p.x = Math.max(20 + R, Math.min(W - 20 - R, p.x));
          p.y = Math.max(20 + R, Math.min(H - 20 - R, p.y));

          for (const pil of PILLARS) {
            const dx = p.x - pil.x;
            const dy = p.y - pil.y;
            const dist = Math.hypot(dx, dy);
            const minD = R + pil.r;
            if (dist < minD && dist > 0.01) {
              p.x = pil.x + (dx / dist) * minD;
              p.y = pil.y + (dy / dist) * minD;
            }
          }
        }

        // Player-to-player bounce + crown steal
        for (let i = 0; i < runnersRef.current.length; i++) {
          for (let j = i + 1; j < runnersRef.current.length; j++) {
            const a = runnersRef.current[i];
            const b = runnersRef.current[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy);
            const minD = R * 2;
            if (d < minD && d > 0.01) {
              const nx = dx / d;
              const ny = dy / d;
              const overlap = (minD - d) * 0.52;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              if (crown.stealCd <= 0) {
                if (crown.holder === a.seat) {
                  crown.holder = b.seat;
                  crown.stealCd = 0.65;
                  setCrownHolder(b.seat);
                  soundEngine.play('bump');
                } else if (crown.holder === b.seat) {
                  crown.holder = a.seat;
                  crown.stealCd = 0.65;
                  setCrownHolder(a.seat);
                  soundEngine.play('bump');
                }
              }
            }
          }
        }

        if (crown.holder === null) {
          for (const p of runnersRef.current) {
            if (Math.hypot(p.x - crown.x, p.y - crown.y) < R + 16) {
              crown.holder = p.seat;
              crown.stealCd = 0.55;
              p.score += 1;
              setCrownHolder(p.seat);
              soundEngine.play('pop');
              break;
            }
          }
        } else {
          const king = runnersRef.current.find((p) => p.seat === crown.holder);
          if (king) {
            king.score += dt * 1.35;
            crown.x = king.x;
            crown.y = king.y;
            if (king.score >= TARGET_SCORE) {
              setWinnerSeat(king.seat);
              soundEngine.play('win');
              setShellStatus('gameover');
              if (isOnline && onlineSend) {
                onlineSend({
                  type: 'crowntag:sync',
                  ht: Math.round(now),
                  runners: runnersRef.current.map((r) => ({
                    seat: r.seat,
                    x: Math.round(r.x),
                    y: Math.round(r.y),
                    vx: Math.round(r.vx),
                    vy: Math.round(r.vy),
                    dashTimer: Number(r.dashTimer.toFixed(2)),
                    score: Number(r.score.toFixed(1)),
                  })),
                  crown: { holder: crown.holder, x: Math.round(crown.x), y: Math.round(crown.y) },
                  winner: king.seat,
                });
              }
            }
          }
        }

        const nextScores = Array(7).fill(0);
        for (const r of runnersRef.current) nextScores[r.seat] = Math.floor(r.score);
        setScores(nextScores);

        if (isOnline && onlineSend && now - syncClockRef.current > 36) {
          syncClockRef.current = now;
          onlineSend({
            type: 'crowntag:sync',
            ht: Math.round(now),
            runners: runnersRef.current.map((r) => ({
              seat: r.seat,
              x: Math.round(r.x),
              y: Math.round(r.y),
              vx: Math.round(r.vx),
              vy: Math.round(r.vy),
              dashTimer: Number(r.dashTimer.toFixed(2)),
              score: Number(r.score.toFixed(1)),
            })),
            crown: { holder: crown.holder, x: Math.round(crown.x), y: Math.round(crown.y) },
          });
        }

        if (isOnline && onlineSendSnap && now - specClockRef.current > 350) {
          specClockRef.current = now;
          onlineSendSnap({
            title: 'Crown Tag',
            summary:
              crown.holder !== null
                ? `${avatarsRef.current[crown.holder]?.name || 'Buddy'} holds the Crown!`
                : 'Race for the center crown!',
            entries: seatConfig.map((s) => ({
              seat: s.seat,
              name: s.avatar.name,
              scoreLabel: `${Math.floor(runnersRef.current.find((r) => r.seat === s.seat)?.score || 0)}/${TARGET_SCORE}`,
            })),
          });
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) draw(ctx, now);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isOnline, onlineIsHost, onlineSend, onlineSendSnap, readHumanInput, seatConfig, triggerDash]);

  const activeSeatIds = isOnline
    ? seatConfig.some((s) => s.seat === onlineMySeat)
      ? [onlineMySeat]
      : []
    : seatConfig.filter((s) => !s.isBot).map((s) => s.seat);

  const showTouchPads = isOnline || setup.inputMode === 'touch';
  const winSeat = winnerSeat ?? 0;

  return (
    <GameShell
      title="Crown Tag"
      status={shellStatus}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={resetGame}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winSeat}
      winnerAvatar={seatConfig.find((s) => s.seat === winSeat)?.avatar}
      outcomeTitle={`${seatConfig.find((s) => s.seat === winSeat)?.avatar.name || 'Buddy'} Wins the Crown!`}
      outcomeSubtitle={`First captain to ${TARGET_SCORE} crown points takes the trophy.`}
      stats={seatConfig.map((s) => ({
        label: s.avatar.name,
        value: `${scores[s.seat]}/${TARGET_SCORE}`,
      }))}
    >
      <SplitscreenBackdrop
        activeCount={seatConfig.length}
        avatars={seatConfig.map((s) => s.avatar)}
      />
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="relative z-10 w-full h-full min-h-0 flex flex-col items-center justify-center px-3 pt-12 pb-3 gap-2">
        <div className="shrink-0 flex flex-wrap items-center justify-center gap-2">
          {seatConfig.map((s) => {
            const theme = getThemeForAvatar(s.avatar, s.seat);
            const hasCrown = crownHolder === s.seat;
            return (
              <div
                key={s.seat}
                style={{ backgroundColor: hasCrown ? '#FDF5DC' : theme.soft }}
                className={`px-3 py-1 rounded-xl border-2 text-xs font-display font-bold flex items-center gap-1.5 ${
                  hasCrown ? 'border-[#2B2825] shadow-xs scale-105' : 'border-[#2B2825]/25'
                }`}
              >
                <span>{hasCrown ? '👑 ' : ''}{s.avatar.name}</span>
                <span style={{ color: theme.ink }} className="tabular-nums">
                  {scores[s.seat]}/{TARGET_SCORE}
                </span>
              </div>
            );
          })}
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md bg-[#FAF7F2]"
        >
          <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block" />
        </AspectBoard>
      </div>

      {showTouchPads &&
        activeSeatIds.map((seat) => {
          const av = seatConfig.find((s) => s.seat === seat)?.avatar;
          const positions = ['bottom-left', 'top-right', 'top-left', 'bottom-right'] as const;
          const pos = isOnline ? 'bottom-left' : positions[seat % 4];
          return (
            <CornerTouchPad
              key={seat}
              seat={seat}
              avatar={av}
              position={pos}
              label={av?.name || `P${seat + 1}`}
              actionLabel="Dash"
              onVectorChange={(vec: StickVec) => {
                sticksRef.current[seat] = vec;
              }}
              onActionPress={() => triggerDash(seat)}
            />
          );
        })}
    </GameShell>
  );
};

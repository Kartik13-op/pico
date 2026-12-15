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

interface BerryDropProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface Catcher {
  seat: number;
  isBot: boolean;
  x: number;
  boostTimer: number;
  boostCd: number;
  score: number;
}

interface FallingDrop {
  id: number;
  kind: 'berry' | 'star' | 'cone';
  x: number;
  y: number;
  vy: number;
  color: string;
}

const W = 880;
const H = 560;
const GROUND_Y = H - 56;
const R = 22;
const ROUND_SECONDS = 35;

export const BerryDropGame: React.FC<BerryDropProps> = ({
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
      const allSeats = Array.from(new Set([...mSeats, ...bSeats])).sort((a, b) => a - b).slice(0, 4);
      return allSeats.map((seat) => ({
        seat,
        isBot: botSet.has(seat),
        avatar: onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
      }));
    }
    const total = Math.max(1, Math.min(4, setup.humanCount + setup.botCount));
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
  const [scores, setScores] = useState<number[]>([0, 0, 0, 0]);
  const [timeLeft, setTimeLeft] = useState<number>(ROUND_SECONDS);
  const [winnerSeat, setWinnerSeat] = useState<number | null>(null);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const catchersRef = useRef<Catcher[]>([]);
  const dropsRef = useRef<FallingDrop[]>([]);
  const dropSeqRef = useRef(0);
  const spawnTimerRef = useRef(0);
  const clockRef = useRef(ROUND_SECONDS);
  const sticksRef = useRef<Record<number, StickVec>>({});
  const keysRef = useRef<Set<string>>(new Set());
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef<boolean>(isCountingDown);
  const avatarsRef = useRef<Record<number, AvatarProfile>>({});
  const syncClockRef = useRef(0);
  const timelineRef = useRef(
    new SnapshotTimeline<{
      catchers: Array<{ seat: number; x: number; score: number; boostTimer: number }>;
      drops: FallingDrop[];
    }>(),
  );
  const inputGateRef = useRef(new InputRateGate(34, 16));
  const predMyXRef = useRef<number | null>(null);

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
    catchersRef.current = seatConfig.map((cfg, idx) => ({
      seat: cfg.seat,
      isBot: cfg.isBot,
      x: ((idx + 1) * W) / (seatConfig.length + 1),
      boostTimer: 0,
      boostCd: 0,
      score: 0,
    }));
    dropsRef.current = [];
    spawnTimerRef.current = 0;
    clockRef.current = ROUND_SECONDS;
    timelineRef.current.reset();
    inputGateRef.current.reset();
    predMyXRef.current = null;
    setScores([0, 0, 0, 0]);
    setTimeLeft(ROUND_SECONDS);
    setWinnerSeat(null);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [seatConfig]);

  useEffect(() => {
    resetGame();
  }, [resetGame]);

  const triggerBoost = useCallback(
    (seat: number, fromRemote = false) => {
      if (shellRef.current !== 'playing' || countdownRef.current) return;
      if (isOnline && !onlineIsHost && !fromRemote && onlineSend) {
        onlineSend({ type: 'berry:boost', seat });
        return;
      }
      const c = catchersRef.current.find((p) => p.seat === seat);
      if (!c || c.boostCd > 0) return;
      c.boostTimer = 0.35;
      c.boostCd = 1.0;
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
          triggerBoost(onlineMySeat);
        }
        return;
      }
      if (e.code === 'KeyQ') triggerBoost(0);
      if (e.code === 'KeyR') triggerBoost(1);
      if (e.code === 'KeyU') triggerBoost(2);
      if (e.code === 'ControlRight') triggerBoost(3);
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [isOnline, onlineMySeat, triggerBoost]);

  const handleIncoming = useCallback(
    (_seq: number, rawAct: unknown) => {
      const act = rawAct as {
        type?: string;
        ht?: number;
        seat?: number;
        dx?: number;
        catchers?: Array<{ seat: number; x: number; score: number; boostTimer?: number }>;
        drops?: FallingDrop[];
        timeLeft?: number;
        winner?: number;
      };
      if (act?.type === 'berry:input' && typeof act.seat === 'number' && onlineIsHost) {
        sticksRef.current[act.seat] = { x: act.dx || 0, y: 0 };
      } else if (act?.type === 'berry:boost' && typeof act.seat === 'number' && onlineIsHost) {
        triggerBoost(act.seat, true);
      } else if (act?.type === 'berry:sync' && !onlineIsHost) {
        if (Array.isArray(act.catchers) && Array.isArray(act.drops)) {
          timelineRef.current.push(act.ht ?? performance.now(), {
            catchers: act.catchers.map((cc) => ({
              seat: cc.seat,
              x: cc.x,
              score: cc.score,
              boostTimer: cc.boostTimer ?? 0,
            })),
            drops: act.drops.map((d) => ({ ...d })),
          });
          const arr = [0, 0, 0, 0];
          for (const cc of act.catchers) arr[cc.seat] = cc.score;
          setScores(arr);
        }
        if (typeof act.timeLeft === 'number') setTimeLeft(act.timeLeft);
        if (typeof act.winner === 'number' && shellRef.current === 'playing') {
          setWinnerSeat(act.winner);
          soundEngine.play('win');
          setShellStatus('gameover');
        }
      }
    },
    [onlineIsHost, triggerBoost],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((inc) => {
      if (inc.gameId !== 'berrydrop') return;
      handleIncoming(inc.seq, inc.action);
    });
  }, [handleIncoming, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleIncoming(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncoming, isOnline, onlineRole?.incomingAction, onlineSub]);

  const readDirX = useCallback(
    (seat: number): number => {
      const k = keysRef.current;
      if (!isOnline && setup.inputMode === 'keyboard') {
        if (seat === 0) return (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
        if (seat === 1) return (k.has('KeyH') ? 1 : 0) - (k.has('KeyF') ? 1 : 0);
        if (seat === 2) return (k.has('KeyL') ? 1 : 0) - (k.has('KeyJ') ? 1 : 0);
        if (seat === 3) return (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
      }
      if (isOnline && seat === onlineMySeat) {
        const kb =
          (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
          (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
        if (kb !== 0) return kb;
      }
      return sticksRef.current[seat]?.x || 0;
    },
    [isOnline, onlineMySeat, setup.inputMode],
  );

  // Client input stream is event/rate-gated inside the RAF loop for low latency

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const draw = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      ctx.fillStyle = '#E6F0FC';
      ctx.fillRect(0, 0, W, GROUND_Y);

      // Meadow ground
      ctx.fillStyle = '#BFE0CC';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.strokeStyle = '#2B2825';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(W, GROUND_Y);
      ctx.stroke();

      for (const drop of dropsRef.current) {
        ctx.save();
        ctx.translate(drop.x, drop.y);
        if (drop.kind === 'berry') {
          ctx.fillStyle = drop.color;
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#6CC49E';
          ctx.fillRect(-3, -15, 6, 5);
        } else if (drop.kind === 'star') {
          ctx.fillStyle = '#F2C14E';
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const rad = i % 2 === 0 ? 15 : 7;
            const ang = (i * Math.PI) / 5 - Math.PI / 2;
            if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // Prickly Pinecone
          ctx.fillStyle = '#8C6239';
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(0, -15);
          ctx.lineTo(13, 10);
          ctx.lineTo(-13, 10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      for (const p of catchersRef.current) {
        const py = GROUND_Y - R - (p.boostTimer > 0 ? 10 : 0);
        drawCanvasAvatar(ctx, {
          x: p.x,
          y: py,
          radius: R,
          avatar: avatarsRef.current[p.seat],
          seat: p.seat,
          happy: p.boostTimer > 0,
          nowMs,
        });
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (isOnline && !onlineIsHost) {
        const dx = readDirX(onlineMySeat);
        if (onlineSend && shellRef.current === 'playing' && inputGateRef.current.shouldSend(dx, 0, now)) {
          onlineSend({ type: 'berry:input', seat: onlineMySeat, dx });
        }

        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha, extrapSec } = sampled;
          const prevCatcherMap = new Map(prev.catchers.map((c) => [c.seat, c]));
          for (const nc of next.catchers) {
            const target = catchersRef.current.find((p) => p.seat === nc.seat);
            if (!target) continue;
            const pc = prevCatcherMap.get(nc.seat) || nc;
            const authX = Math.max(R + 12, Math.min(W - R - 12, lerp(pc.x, nc.x, alpha)));
            target.score = nc.score;
            target.boostTimer = lerp(pc.boostTimer, nc.boostTimer, alpha);

            if (nc.seat === onlineMySeat && shellRef.current === 'playing') {
              if (predMyXRef.current === null) {
                predMyXRef.current = authX;
                target.x = authX;
              } else {
                const spd = target.boostTimer > 0 ? 480 : 320;
                const nextPredX = Math.max(
                  R + 12,
                  Math.min(W - R - 12, predMyXRef.current + dx * spd * dt),
                );
                const rec = reconcilePredictedPos(nextPredX, 0, authX, 0, dt, {
                  teleportDist: 140,
                  hardPullDist: 30,
                  gentleRate: 5,
                  firmRate: 14,
                });
                predMyXRef.current = rec.x;
                target.x = rec.x;
              }
            } else {
              target.x = authX;
            }
          }

          const prevDropMap = new Map(prev.drops.map((d) => [d.id, d]));
          dropsRef.current = next.drops.map((nd) => {
            const pd = prevDropMap.get(nd.id);
            const baseY = pd ? lerp(pd.y, nd.y, alpha) : nd.y - nd.vy * (1 - alpha) * 0.036;
            return {
              ...nd,
              y: Math.max(-32, baseY + nd.vy * extrapSec),
            };
          });
        }
      }

      if (shellRef.current === 'playing' && !countdownRef.current && (!isOnline || onlineIsHost)) {
        clockRef.current = Math.max(0, clockRef.current - dt);
        setTimeLeft(Math.ceil(clockRef.current));

        spawnTimerRef.current -= dt;
        if (spawnTimerRef.current <= 0) {
          spawnTimerRef.current = 0.42 + Math.random() * 0.28;
          const r = Math.random();
          const kind: FallingDrop['kind'] = r < 0.14 ? 'star' : r < 0.32 ? 'cone' : 'berry';
          dropSeqRef.current += 1;
          dropsRef.current.push({
            id: dropSeqRef.current,
            kind,
            x: 36 + Math.random() * (W - 72),
            y: -20,
            vy: kind === 'star' ? 250 : kind === 'cone' ? 230 : 185 + Math.random() * 70,
            color: Math.random() < 0.5 ? '#F28482' : '#6BA4E8',
          });
        }

        for (const p of catchersRef.current) {
          p.boostTimer = Math.max(0, p.boostTimer - dt);
          p.boostCd = Math.max(0, p.boostCd - dt);
          let dx = 0;
          if (p.isBot) {
            const goodies = dropsRef.current
              .filter((d) => d.kind !== 'cone' && d.y < GROUND_Y - 12)
              .sort((a, b) => b.y - a.y);
            const target = goodies[0];
            if (target) {
              const diff = target.x - p.x;
              if (Math.abs(diff) > 10) dx = Math.sign(diff);
            }
          } else {
            dx = readDirX(p.seat);
          }
          const spd = p.boostTimer > 0 ? 480 : 320;
          p.x = Math.max(R + 12, Math.min(W - R - 12, p.x + dx * spd * dt));
        }

        const keptDrops: FallingDrop[] = [];
        for (const d of dropsRef.current) {
          d.y += d.vy * dt;
          let caught = false;
          for (const p of catchersRef.current) {
            const py = GROUND_Y - R;
            if (Math.hypot(d.x - p.x, d.y - py) < R + 14) {
              caught = true;
              if (d.kind === 'berry') {
                p.score += 1;
                soundEngine.play('pop');
              } else if (d.kind === 'star') {
                p.score += 3;
                soundEngine.play('win');
              } else {
                p.score = Math.max(0, p.score - 2);
                soundEngine.play('bump');
              }
              break;
            }
          }
          if (!caught && d.y < GROUND_Y + 10) keptDrops.push(d);
        }
        dropsRef.current = keptDrops;

        const nextScores = [0, 0, 0, 0];
        for (const p of catchersRef.current) nextScores[p.seat] = p.score;
        setScores(nextScores);

        if (clockRef.current <= 0) {
          const sorted = [...catchersRef.current].sort((a, b) => b.score - a.score);
          const win = sorted[0]?.seat ?? 0;
          setWinnerSeat(win);
          soundEngine.play('win');
          setShellStatus('gameover');
          if (isOnline && onlineSend) {
            onlineSend({
              type: 'berry:sync',
              ht: Math.round(now),
              catchers: catchersRef.current.map((c) => ({
                seat: c.seat,
                x: Math.round(c.x),
                score: c.score,
                boostTimer: Number(c.boostTimer.toFixed(2)),
              })),
              drops: dropsRef.current,
              timeLeft: 0,
              winner: win,
            });
          }
        } else if (isOnline && onlineSend && now - syncClockRef.current > 36) {
          syncClockRef.current = now;
          onlineSend({
            type: 'berry:sync',
            ht: Math.round(now),
            catchers: catchersRef.current.map((c) => ({
              seat: c.seat,
              x: Math.round(c.x),
              score: c.score,
              boostTimer: Number(c.boostTimer.toFixed(2)),
            })),
            drops: dropsRef.current,
            timeLeft: Math.ceil(clockRef.current),
          });
          if (onlineSendSnap) {
            onlineSendSnap({
              title: 'Berry Catch',
              summary: `${Math.ceil(clockRef.current)}s left`,
              entries: seatConfig.map((s) => ({
                seat: s.seat,
                name: s.avatar.name,
                scoreLabel: `${nextScores[s.seat]} pts`,
              })),
            });
          }
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) draw(ctx, now);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isOnline, onlineIsHost, onlineSend, onlineSendSnap, readDirX, seatConfig]);

  const activeSeatIds = isOnline
    ? seatConfig.some((s) => s.seat === onlineMySeat)
      ? [onlineMySeat]
      : []
    : seatConfig.filter((s) => !s.isBot).map((s) => s.seat);

  const showTouchPads = isOnline || setup.inputMode === 'touch';
  const winSeat = winnerSeat ?? 0;

  return (
    <GameShell
      title="Berry Catch"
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
      outcomeTitle={`${seatConfig.find((s) => s.seat === winSeat)?.avatar.name || 'Buddy'} Harvested the Most!`}
      outcomeSubtitle="Berries +1 · Golden Stars +3 · Pinecones -2"
      stats={seatConfig.map((s) => ({
        label: s.avatar.name,
        value: `${scores[s.seat]} pts`,
      }))}
    >
      <SplitscreenBackdrop
        activeCount={seatConfig.length}
        avatars={seatConfig.map((s) => s.avatar)}
      />
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="relative z-10 w-full h-full min-h-0 flex flex-col items-center justify-center px-3 pt-12 pb-3 gap-2">
        <div className="shrink-0 flex flex-wrap items-center justify-center gap-2">
          <span className="px-3 py-1 rounded-xl bg-[#FFFDF8] border-2 border-[#2B2825] text-xs font-mono font-bold">
            {timeLeft}s
          </span>
          {seatConfig.map((s) => {
            const theme = getThemeForAvatar(s.avatar, s.seat);
            return (
              <div
                key={s.seat}
                style={{ backgroundColor: theme.soft }}
                className="px-3 py-1 rounded-xl border border-[#2B2825]/30 text-xs font-display font-bold flex items-center gap-1.5"
              >
                <span>{s.avatar.name}</span>
                <span style={{ color: theme.ink }} className="tabular-nums">
                  {scores[s.seat]}
                </span>
              </div>
            );
          })}
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md bg-[#E6F0FC]"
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
              actionLabel="Boost"
              onVectorChange={(vec: StickVec) => {
                sticksRef.current[seat] = vec;
              }}
              onActionPress={() => triggerBoost(seat)}
            />
          );
        })}
    </GameShell>
  );
};

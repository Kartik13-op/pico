import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { AspectBoard } from '@/src/components/AspectBoard';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { CornerTouchPad, StickVec } from '@/src/components/CornerControls';
import { SplitscreenBackdrop } from '@/src/components/SplitscreenBackdrop';
import { soundEngine } from '@/src/audio/soundEngine';
import { MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawCanvasAvatar } from '@/src/utils/canvasAvatar';
import {
  InputRateGate,
  SnapshotTimeline,
  lerp,
  reconcilePredictedPos,
} from '@/src/utils/netSmoothing';
import { PartyOnlineRole } from '@/src/games/TankMazeGame';

interface SplashProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

const COLS = 20;
const ROWS = 14;
const TILE = 34;
const W = COLS * TILE;
const H = ROWS * TILE;
const ROUND_SECONDS = 35;

interface Painter {
  seat: number;
  team: number;
  active: boolean;
  isBot: boolean;
  x: number;
  y: number;
  botTargetC: number;
  botTargetR: number;
}

export const ColorSplashGame: React.FC<SplashProps> = ({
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
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [counts, setCounts] = useState<number[]>([0, 0, 0, 0]);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const memberSeatsKey = (onlineRole?.memberSeats || []).join(',');
  const botSeatsKey = (onlineRole?.botSeats || []).join(',');

  const seatConfig = useMemo(() => {
    if (isOnline && onlineRole) {
      const mSeats = memberSeatsKey ? memberSeatsKey.split(',').map(Number) : [];
      const bSeats = botSeatsKey ? botSeatsKey.split(',').map(Number) : [];
      const botSet = new Set(bSeats);
      const allSeats = Array.from(new Set([...mSeats, ...bSeats])).sort((a, b) => a - b);
      const totalActive = Math.min(4, Math.max(2, allSeats.length));
      const avatars = [0, 1, 2, 3].map(
        (seat) => onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
      );
      return { totalActive, botSet, avatars };
    }
    const totalActive = Math.min(4, Math.max(2, setup.humanCount + setup.botCount));
    const botSet = new Set<number>();
    for (let seat = 0; seat < totalActive; seat++) {
      const cfg = setup.seats?.[seat];
      if (cfg ? cfg.isBot : seat >= setup.humanCount) botSet.add(seat);
    }
    const avatars = [0, 1, 2, 3].map((seat) => getSeatAvatar(setup, seat));
    return { totalActive, botSet, avatars };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, memberSeatsKey, botSeatsKey, setup]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef(isCountingDown);
  const avatarsRef = useRef(seatConfig.avatars);
  const onlineRef = useRef(onlineRole);
  onlineRef.current = onlineRole;

  const sticksRef = useRef<StickVec[]>([
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ]);
  const remoteSticksRef = useRef<StickVec[]>([
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ]);
  const keysRef = useRef<Set<string>>(new Set());

  const simRef = useRef({
    grid: new Int8Array(COLS * ROWS).fill(-1),
    painters: [] as Painter[],
    timer: ROUND_SECONDS,
    star: { active: true, c: Math.floor(COLS / 2), r: Math.floor(ROWS / 2), timer: 0 },
    lastHudSec: ROUND_SECONDS,
  });
  const timelineRef = useRef(new SnapshotTimeline<{ painters: Painter[] }>());
  const inputGateRef = useRef(new InputRateGate(34, 16));
  const predMyRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);

  useEffect(() => {
    countdownRef.current = isCountingDown;
  }, [isCountingDown]);

  useEffect(() => {
    avatarsRef.current = seatConfig.avatars;
  }, [seatConfig.avatars]);

  const resetGame = useCallback(() => {
    const s = simRef.current;
    s.grid.fill(-1);
    s.timer = ROUND_SECONDS;
    s.lastHudSec = ROUND_SECONDS;
    s.star = { active: true, c: Math.floor(COLS / 2), r: Math.floor(ROWS / 2), timer: 0 };

    const starts = [
      { c: 2, r: ROWS - 3 },
      { c: COLS - 3, r: 2 },
      { c: 2, r: 2 },
      { c: COLS - 3, r: ROWS - 3 },
    ];

    s.painters = [0, 1, 2, 3].map((seat) => {
      const active = seat < seatConfig.totalActive;
      const st = starts[seat];
      if (active) s.grid[st.r * COLS + st.c] = seat;
      return {
        seat,
        team: !isOnline && setup.teamMode === 'teams' ? seat % 2 : seat,
        active,
        isBot: seatConfig.botSet.has(seat),
        x: (st.c + 0.5) * TILE,
        y: (st.r + 0.5) * TILE,
        botTargetC: Math.floor(COLS / 2),
        botTargetR: Math.floor(ROWS / 2),
      };
    });

    timelineRef.current.reset();
    inputGateRef.current.reset();
    predMyRef.current = null;
    setTimeLeft(ROUND_SECONDS);
    setCounts([1, 1, seatConfig.totalActive >= 3 ? 1 : 0, seatConfig.totalActive >= 4 ? 1 : 0]);
    setShellStatus('playing');
    setRoundSeed((prev) => prev + 1);
  }, [isOnline, seatConfig.botSet, seatConfig.totalActive, setup.teamMode]);

  useEffect(() => {
    resetGame();
  }, [resetGame]);

  const lastActionSeqRef = useRef<number>(-1);

  const handleIncomingSplashAction = useCallback((seq: number, rawAct: unknown) => {
    if (seq <= lastActionSeqRef.current) return;
    lastActionSeqRef.current = seq;
    const act = rawAct as {
      type?: string;
      ht?: number;
      seat?: number;
      x?: number;
      y?: number;
      grid?: number[];
      painters?: Painter[];
      star?: { active: boolean; c: number; r: number; timer: number };
      timeLeft?: number;
      counts?: number[];
      status?: ShellStatus;
    };

    if (onlineRef.current?.isHost) {
      if (act?.type === 'splash:input' && typeof act.seat === 'number' && act.seat < 4) {
        remoteSticksRef.current[act.seat] = { x: Number(act.x) || 0, y: Number(act.y) || 0 };
      }
    } else if (act?.type === 'splash:sync' && Array.isArray(act.grid) && Array.isArray(act.painters)) {
      simRef.current.grid = Int8Array.from(act.grid);
      const clonedPainters = act.painters.map((p) => ({ ...p }));
      timelineRef.current.push(act.ht ?? performance.now(), { painters: clonedPainters });
      if (simRef.current.painters.length === 0 || act.status === 'gameover') {
        simRef.current.painters = clonedPainters.map((p) => ({ ...p }));
      }
      if (act.star) simRef.current.star = act.star;
      if (typeof act.timeLeft === 'number') setTimeLeft(act.timeLeft);
      if (Array.isArray(act.counts)) setCounts(act.counts);
      if (act.status && act.status !== shellRef.current) setShellStatus(act.status);
    }
  }, []);

  useEffect(() => {
    if (!isOnline || !onlineRole?.subscribeActions) return;
    return onlineRole.subscribeActions((item) => {
      if (item.gameId === 'splash') {
        handleIncomingSplashAction(item.seq, item.action);
      }
    });
  }, [handleIncomingSplashAction, isOnline, onlineRole?.subscribeActions]);

  useEffect(() => {
    if (!isOnline || !onlineRole?.incomingAction) return;
    handleIncomingSplashAction(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncomingSplashAction, isOnline, onlineRole?.incomingAction]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      keysRef.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const clr = () => keysRef.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clr);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clr);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastSyncSent = 0;
    let lastSpecSent = 0;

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

    const countTiles = () => {
      const c = [0, 0, 0, 0];
      for (let i = 0; i < simRef.current.grid.length; i++) {
        const owner = simRef.current.grid[i];
        if (owner >= 0 && owner < 4) c[owner]++;
      }
      return c;
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const s = simRef.current;
      const role = onlineRef.current;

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
          role.sendAction({ type: 'splash:input', seat: mySeat, x: lx, y: ly });
        }

        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha } = sampled;
          const prevBySeat = new Map(prev.painters.map((p) => [p.seat, p]));
          s.painters = next.painters.map((np) => {
            const pp = prevBySeat.get(np.seat) || np;
            const authX = lerp(pp.x, np.x, alpha);
            const authY = lerp(pp.y, np.y, alpha);

            if (np.seat === mySeat && np.active && shellRef.current === 'playing') {
              const pred = predMyRef.current;
              if (!pred) {
                predMyRef.current = { x: authX, y: authY };
                return { ...np, x: authX, y: authY };
              }
              const speed = 225;
              pred.x = Math.max(16, Math.min(W - 16, pred.x + lx * speed * dt));
              pred.y = Math.max(16, Math.min(H - 16, pred.y + ly * speed * dt));
              const rec = reconcilePredictedPos(pred.x, pred.y, authX, authY, dt, {
                teleportDist: 130,
                hardPullDist: 28,
                gentleRate: 5,
                firmRate: 14,
              });
              pred.x = rec.x;
              pred.y = rec.y;
              const col = Math.floor(pred.x / TILE);
              const row = Math.floor(pred.y / TILE);
              if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
                s.grid[row * COLS + col] = mySeat;
              }
              return { ...np, x: pred.x, y: pred.y };
            }
            return { ...np, x: authX, y: authY };
          });
        }
      }

      if (isHostSim && shellRef.current === 'playing' && !countdownRef.current) {
        s.timer = Math.max(0, s.timer - dt);
        const ceilSec = Math.ceil(s.timer);
        if (ceilSec !== s.lastHudSec) {
          s.lastHudSec = ceilSec;
          setTimeLeft(ceilSec);
          setCounts(countTiles());
          if (ceilSec <= 3 && ceilSec > 0) soundEngine.play('countdown');
        }

        if (!s.star.active) {
          s.star.timer -= dt;
          if (s.star.timer <= 0) {
            s.star = {
              active: true,
              c: 2 + Math.floor(Math.random() * (COLS - 4)),
              r: 2 + Math.floor(Math.random() * (ROWS - 4)),
              timer: 0,
            };
          }
        }

        for (const p of s.painters) {
          if (!p.active) continue;
          let ix = sticksRef.current[p.seat]?.x || 0;
          let iy = sticksRef.current[p.seat]?.y || 0;
          if (role?.enabled && p.seat !== role.mySeat && !p.isBot) {
            ix = remoteSticksRef.current[p.seat]?.x || 0;
            iy = remoteSticksRef.current[p.seat]?.y || 0;
          } else if (Math.hypot(ix, iy) < 0.05) {
            const kv = getKeyVec(p.seat);
            ix = kv.x;
            iy = kv.y;
          }

          if (p.isBot) {
            if (s.star.active) {
              p.botTargetC = s.star.c;
              p.botTargetR = s.star.r;
            } else {
              const curCol = Math.floor(p.x / TILE);
              const curRow = Math.floor(p.y / TILE);
              if (
                (curCol === p.botTargetC && curRow === p.botTargetR) ||
                s.grid[p.botTargetR * COLS + p.botTargetC] === p.seat
              ) {
                p.botTargetC = Math.floor(Math.random() * COLS);
                p.botTargetR = Math.floor(Math.random() * ROWS);
              }
            }
            const tx = (p.botTargetC + 0.5) * TILE;
            const ty = (p.botTargetR + 0.5) * TILE;
            const ang = Math.atan2(ty - p.y, tx - p.x);
            ix = Math.cos(ang) * 0.85;
            iy = Math.sin(ang) * 0.85;
          }

          const speed = 225;
          p.x = Math.max(16, Math.min(W - 16, p.x + ix * speed * dt));
          p.y = Math.max(16, Math.min(H - 16, p.y + iy * speed * dt));

          const col = Math.floor(p.x / TILE);
          const row = Math.floor(p.y / TILE);
          if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
            const idx = row * COLS + col;
            if (s.grid[idx] !== p.seat) {
              s.grid[idx] = p.seat;
              soundEngine.play('paint');
            }

            if (s.star.active && col === s.star.c && row === s.star.r) {
              s.star.active = false;
              s.star.timer = 4.5;
              soundEngine.play('capture');
              for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                  const nr = row + dr;
                  const nc = col + dc;
                  if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
                    s.grid[nr * COLS + nc] = p.seat;
                  }
                }
              }
            }
          }
        }

        const latestCounts = countTiles();
        if (s.timer <= 0) {
          setCounts(latestCounts);
          soundEngine.play('win');
          setShellStatus('gameover');
          if (role?.enabled && role.isHost) {
            role.sendAction({
              type: 'splash:sync',
              ht: Math.round(now),
              grid: Array.from(s.grid),
              painters: s.painters,
              star: s.star,
              timeLeft: 0,
              counts: latestCounts,
              status: 'gameover',
            });
          }
        } else if (role?.enabled && role.isHost && now - lastSyncSent > 36) {
          lastSyncSent = now;
          role.sendAction({
            type: 'splash:sync',
            ht: Math.round(now),
            grid: Array.from(s.grid),
            painters: s.painters,
            star: s.star,
            timeLeft: ceilSec,
            counts: latestCounts,
            status: shellRef.current,
          });
        }

        if (role?.enabled && role.isHost && role.sendSpectatorSnapshot && now - lastSpecSent > 320) {
          lastSpecSent = now;
          const total = COLS * ROWS;
          role.sendSpectatorSnapshot({
            title: 'Color Splash',
            summary: `${ceilSec}s remaining`,
            entries: s.painters
              .filter((p) => p.active)
              .map((p) => ({
                seat: p.seat,
                name: avatarsRef.current[p.seat]?.name || `Player ${p.seat + 1}`,
                scoreLabel: `${Math.round((latestCounts[p.seat] / total) * 100)}%`,
              })),
          });
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FAF7F2';
        ctx.fillRect(0, 0, W, H);

        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const owner = s.grid[r * COLS + c];
            const tileColor =
              owner >= 0
                ? getThemeForAvatar(avatarsRef.current[owner], owner).solid
                : '#F1ECE3';
            ctx.fillStyle = tileColor;
            ctx.beginPath();
            ctx.roundRect(c * TILE + 2, r * TILE + 2, TILE - 4, TILE - 4, 7);
            ctx.fill();
          }
        }

        if (s.star.active) {
          const sx = (s.star.c + 0.5) * TILE;
          const sy = (s.star.r + 0.5) * TILE;
          ctx.fillStyle = '#FFFDF8';
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const rad = i % 2 === 0 ? 13 : 6;
            const ang = (i * Math.PI) / 5 - Math.PI / 2 + now * 0.002;
            const px = sx + Math.cos(ang) * rad;
            const py = sy + Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        for (const p of s.painters) {
          if (!p.active) continue;
          drawCanvasAvatar(ctx, {
            x: p.x,
            y: p.y,
            radius: 15,
            avatar: avatarsRef.current[p.seat],
            seat: p.seat,
            nowMs: now,
          });
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isHostSim, isOnline]);

  const topSeat = counts.reduce((best, val, idx) => (val > counts[best] ? idx : best), 0);
  const totalTiles = COLS * ROWS;
  const padPositions: ('bottom-left' | 'top-right' | 'top-left' | 'bottom-right')[] = [
    'bottom-left',
    'top-right',
    'top-left',
    'bottom-right',
  ];

  const team0Score = counts[0] + counts[2];
  const team1Score = counts[1] + counts[3];
  const winnerIdx = !isOnline && setup.teamMode === 'teams' ? (team0Score >= team1Score ? 0 : 1) : topSeat;

  return (
    <GameShell
      title="Color Splash"
      status={shellStatus}
      stageBg={
        isOnline && onlineRole
          ? getThemeForAvatar(seatConfig.avatars[onlineRole.mySeat], onlineRole.mySeat).soft
          : undefined
      }
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline ? onExit() : resetGame())}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerIdx}
      winnerAvatar={seatConfig.avatars[winnerIdx]}
      outcomeTitle={
        !isOnline && setup.teamMode === 'teams'
          ? `Team ${team0Score >= team1Score ? `${seatConfig.avatars[0].name} & ${seatConfig.avatars[2].name}` : `${seatConfig.avatars[1].name} & ${seatConfig.avatars[3].name}`} Wins!`
          : `${seatConfig.avatars[topSeat].name} Painted the Most!`
      }
      outcomeSubtitle="Time is up — final tile coverage counted."
      stats={simRef.current.painters
        .filter((p) => p.active)
        .map((p) => ({
          label: seatConfig.avatars[p.seat].name,
          value: `${Math.round((counts[p.seat] / totalTiles) * 100)}%`,
        }))}
    >
      {!isOnline && <SplitscreenBackdrop activeCount={seatConfig.totalActive} avatars={seatConfig.avatars} />}
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="relative z-10 w-full h-full min-h-0 flex flex-col items-center justify-center p-2 pt-11 pb-12">
        <div className="shrink-0 w-full max-w-[92vw] flex items-center justify-center gap-2 mb-1.5 text-xs sm:text-sm font-bold tabular-nums flex-wrap">
          {simRef.current.painters
            .filter((p) => p.active)
            .map((p) => {
              const av = seatConfig.avatars[p.seat];
              const theme = getThemeForAvatar(av, p.seat);
              return (
                <span
                  key={p.seat}
                  className="px-2.5 py-0.5 rounded-lg border border-[#2B2825]/15"
                  style={{
                    backgroundColor: theme.soft,
                    color: theme.ink,
                  }}
                >
                  {av.name}: {Math.round((counts[p.seat] / totalTiles) * 100)}%
                </span>
              );
            })}
          <span className="font-display font-bold text-base px-3 py-0.5 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/20 tabular-nums">
            {timeLeft}s
          </span>
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md"
        >
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            data-testid="splash-canvas"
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
          onVectorChange={(v) => {
            sticksRef.current[onlineRole.mySeat] = v;
          }}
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
            onVectorChange={(v) => {
              sticksRef.current[seat] = v;
            }}
          />
        ))
      )}
    </GameShell>
  );
};

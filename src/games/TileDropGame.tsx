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

interface TileDropProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface HexTile {
  id: number;
  cx: number;
  cy: number;
  state: 'solid' | 'cracking' | 'gone';
  timer: number;
}

interface Hopper {
  seat: number;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  hopTimer: number;
  hopCd: number;
  alive: boolean;
  wins: number;
}

const W = 880;
const H = 560;
const TILE_R = 35;
const BUDDY_R = 17;
const WIN_TARGET = 3;

function buildHexGrid(): HexTile[] {
  const tiles: HexTile[] = [];
  const cols = 10;
  const rows = 6;
  const dx = TILE_R * 1.85;
  const dy = TILE_R * 1.62;
  const startX = (W - (cols - 1) * dx - dx * 0.5) / 2;
  const startY = (H - (rows - 1) * dy) / 2;

  let id = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Cozy clipped corners for octagonal arena feel
      if ((r === 0 || r === rows - 1) && (c === 0 || c === cols - 1)) continue;
      const offsetX = r % 2 === 1 ? dx * 0.5 : 0;
      tiles.push({
        id: id++,
        cx: startX + c * dx + offsetX,
        cy: startY + r * dy,
        state: 'solid',
        timer: 0,
      });
    }
  }
  return tiles;
}

export const TileDropGame: React.FC<TileDropProps> = ({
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
  const [wins, setWins] = useState<number[]>(Array(7).fill(0));
  const [winnerSeat, setWinnerSeat] = useState<number | null>(null);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tilesRef = useRef<HexTile[]>(buildHexGrid());
  const hoppersRef = useRef<Hopper[]>([]);
  const sticksRef = useRef<Record<number, StickVec>>({});
  const keysRef = useRef<Set<string>>(new Set());
  const roundBreakRef = useRef(0);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef<boolean>(isCountingDown);
  const avatarsRef = useRef<Record<number, AvatarProfile>>({});
  const syncClockRef = useRef(0);
  const roundIdRef = useRef(1);
  const timelineRef = useRef(
    new SnapshotTimeline<{
      roundId: number;
      hoppers: Array<{ seat: number; x: number; y: number; alive: boolean; wins: number; hop: boolean }>;
    }>(),
  );
  const inputGateRef = useRef(new InputRateGate(34, 16));
  const predMyRef = useRef<{ x: number; y: number; roundId: number } | null>(null);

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

  const spawnRound = useCallback((existingWins?: number[]) => {
    const grid = buildHexGrid();
    tilesRef.current = grid;
    const spawnIndices = [10, 17, 36, 43, 4, 49, 26];
    hoppersRef.current = seatConfig.map((cfg, idx) => {
      const t = grid[spawnIndices[idx % spawnIndices.length]] || grid[idx % grid.length];
      return {
        seat: cfg.seat,
        isBot: cfg.isBot,
        x: t.cx,
        y: t.cy,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0,
        hopTimer: 0,
        hopCd: 0,
        alive: true,
        wins: existingWins ? existingWins[cfg.seat] || 0 : 0,
      };
    });
    roundBreakRef.current = 0;
    roundIdRef.current += 1;
    timelineRef.current.reset();
    inputGateRef.current.reset();
    predMyRef.current = null;
  }, [seatConfig]);

  const resetGame = useCallback(() => {
    spawnRound();
    setWins(Array(7).fill(0));
    setWinnerSeat(null);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [spawnRound]);

  useEffect(() => {
    resetGame();
  }, [resetGame]);

  const triggerHop = useCallback(
    (seat: number, fromRemote = false) => {
      if (shellRef.current !== 'playing' || countdownRef.current) return;
      if (isOnline && !onlineIsHost && !fromRemote && onlineSend) {
        onlineSend({ type: 'tiledrop:hop', seat });
        return;
      }
      const p = hoppersRef.current.find((h) => h.seat === seat);
      if (!p || !p.alive || p.hopCd > 0) return;
      p.hopTimer = 0.28;
      p.hopCd = 1.0;
      p.vx = p.facingX * 360;
      p.vy = p.facingY * 360;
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
          triggerHop(onlineMySeat);
        }
        return;
      }
      if (e.code === 'KeyQ') triggerHop(0);
      if (e.code === 'KeyR') triggerHop(1);
      if (e.code === 'KeyU') triggerHop(2);
      if (e.code === 'ControlRight') triggerHop(3);
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [isOnline, onlineMySeat, triggerHop]);

  const handleIncoming = useCallback(
    (_seq: number, rawAct: unknown) => {
      const act = rawAct as {
        type?: string;
        ht?: number;
        roundId?: number;
        seat?: number;
        dx?: number;
        dy?: number;
        hoppers?: Array<{ seat: number; x: number; y: number; alive: boolean; wins: number; hop: boolean }>;
        tiles?: Array<{ id: number; s: 'solid' | 'cracking' | 'gone' }>;
        winner?: number;
      };
      if (act?.type === 'tiledrop:input' && typeof act.seat === 'number' && onlineIsHost) {
        sticksRef.current[act.seat] = { x: act.dx || 0, y: act.dy || 0 };
      } else if (act?.type === 'tiledrop:hop' && typeof act.seat === 'number' && onlineIsHost) {
        triggerHop(act.seat, true);
      } else if (act?.type === 'tiledrop:sync' && !onlineIsHost) {
        const nextRoundId = typeof act.roundId === 'number' ? act.roundId : roundIdRef.current;
        if (nextRoundId !== roundIdRef.current) {
          roundIdRef.current = nextRoundId;
          timelineRef.current.reset();
          predMyRef.current = null;
          for (const tile of tilesRef.current) tile.state = 'solid';
        }
        if (Array.isArray(act.hoppers)) {
          timelineRef.current.push(act.ht ?? performance.now(), {
            roundId: nextRoundId,
            hoppers: act.hoppers.map((hh) => ({ ...hh })),
          });
          const wArr = Array(7).fill(0);
          for (const hh of act.hoppers) {
            wArr[hh.seat] = hh.wins;
          }
          setWins(wArr);
        }
        if (Array.isArray(act.tiles)) {
          const stateById = new Map(act.tiles.map((tt) => [tt.id, tt.s]));
          for (const tile of tilesRef.current) {
            tile.state = stateById.get(tile.id) ?? 'solid';
          }
        }
        if (typeof act.winner === 'number' && shellRef.current === 'playing') {
          setWinnerSeat(act.winner);
          soundEngine.play('win');
          setShellStatus('gameover');
        }
      }
    },
    [onlineIsHost, triggerHop],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((inc) => {
      if (inc.gameId !== 'tiledrop') return;
      handleIncoming(inc.seq, inc.action);
    });
  }, [handleIncoming, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleIncoming(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncoming, isOnline, onlineRole?.incomingAction, onlineSub]);

  const readInput = useCallback(
    (seat: number): StickVec => {
      const k = keysRef.current;
      if (!isOnline && setup.inputMode === 'keyboard') {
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

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const drawHex = (ctx: CanvasRenderingContext2D, cx: number, cy: number, rad: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 6;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    const draw = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      ctx.fillStyle = '#D7EBF7';
      ctx.fillRect(0, 0, W, H);

      for (const t of tilesRef.current) {
        if (t.state === 'gone') continue;
        const jitter = t.state === 'cracking' ? Math.sin(nowMs / 25 + t.id) * 2.2 : 0;
        drawHex(ctx, t.cx + jitter, t.cy, TILE_R - 2);
        ctx.fillStyle = t.state === 'cracking' ? '#F2C14E' : '#FFFDF8';
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = t.state === 'cracking' ? '#9E3331' : '#2B2825';
        ctx.stroke();
      }

      for (const p of hoppersRef.current) {
        if (!p.alive) continue;
        const scale = p.hopTimer > 0 ? 1.24 : 1;
        ctx.save();
        ctx.translate(p.x, p.y - (p.hopTimer > 0 ? 8 : 0));
        ctx.scale(scale, scale);
        drawCanvasAvatar(ctx, {
          x: 0,
          y: 0,
          radius: BUDDY_R,
          avatar: avatarsRef.current[p.seat],
          seat: p.seat,
          happy: p.hopTimer > 0,
          nowMs,
        });
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (isOnline && !onlineIsHost) {
        const v = readInput(onlineMySeat);
        if (onlineSend && shellRef.current === 'playing' && inputGateRef.current.shouldSend(v.x, v.y, now)) {
          onlineSend({ type: 'tiledrop:input', seat: onlineMySeat, dx: v.x, dy: v.y });
        }

        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha } = sampled;
          const prevMap = new Map(prev.hoppers.map((h) => [h.seat, h]));
          for (const nh of next.hoppers) {
            const p = hoppersRef.current.find((x) => x.seat === nh.seat);
            if (!p) continue;
            const ph = prevMap.get(nh.seat) || nh;
            const authX = lerp(ph.x, nh.x, alpha);
            const authY = lerp(ph.y, nh.y, alpha);
            p.alive = nh.alive;
            p.wins = nh.wins;
            p.hopTimer = nh.hop ? 0.12 : 0;

            if (nh.seat === onlineMySeat && nh.alive && shellRef.current === 'playing') {
              const pred = predMyRef.current;
              if (!pred || pred.roundId !== next.roundId || !ph.alive) {
                predMyRef.current = { x: authX, y: authY, roundId: next.roundId };
                p.x = authX;
                p.y = authY;
              } else {
                if (!nh.hop) {
                  pred.x += v.x * 215 * dt;
                  pred.y += v.y * 215 * dt;
                }
                const rec = reconcilePredictedPos(pred.x, pred.y, authX, authY, dt, {
                  teleportDist: 120,
                  hardPullDist: 28,
                  gentleRate: 5,
                  firmRate: 15,
                });
                pred.x = rec.x;
                pred.y = rec.y;
                p.x = pred.x;
                p.y = pred.y;
              }
            } else {
              if (nh.seat === onlineMySeat && !nh.alive) predMyRef.current = null;
              p.x = authX;
              p.y = authY;
            }
          }
        }
      }

      if (shellRef.current === 'playing' && !countdownRef.current && (!isOnline || onlineIsHost)) {
        if (roundBreakRef.current > 0) {
          roundBreakRef.current -= dt;
          if (roundBreakRef.current <= 0) {
            const wMap = Array(7).fill(0);
            for (const p of hoppersRef.current) wMap[p.seat] = p.wins;
            spawnRound(wMap);
          }
        } else {
          for (const t of tilesRef.current) {
            if (t.state === 'cracking') {
              t.timer -= dt;
              if (t.timer <= 0) t.state = 'gone';
            }
          }

          for (const p of hoppersRef.current) {
            if (!p.alive) continue;
            p.hopTimer = Math.max(0, p.hopTimer - dt);
            p.hopCd = Math.max(0, p.hopCd - dt);

            if (p.hopTimer > 0) {
              p.x += p.vx * dt;
              p.y += p.vy * dt;
            } else {
              let input: StickVec = { x: 0, y: 0 };
              if (p.isBot) {
                const safeTiles = tilesRef.current
                  .filter((t) => t.state === 'solid')
                  .sort((a, b) => Math.hypot(a.cx - p.x, a.cy - p.y) - Math.hypot(b.cx - p.x, b.cy - p.y));
                const nextTile = safeTiles[0];
                if (nextTile) {
                  const dx = nextTile.cx - p.x;
                  const dy = nextTile.cy - p.y;
                  const d = Math.hypot(dx, dy) || 1;
                  input = { x: dx / d, y: dy / d };
                  if (d > TILE_R * 1.6 && p.hopCd <= 0) triggerHop(p.seat);
                }
              } else {
                input = readInput(p.seat);
              }
              if (Math.hypot(input.x, input.y) > 0.1) {
                p.facingX = input.x;
                p.facingY = input.y;
              }
              p.x += input.x * 215 * dt;
              p.y += input.y * 215 * dt;
            }

            // Ground check only when not mid-hop
            if (p.hopTimer <= 0) {
              const underfoot = tilesRef.current.find(
                (t) => t.state !== 'gone' && Math.hypot(t.cx - p.x, t.cy - p.y) <= TILE_R * 0.96,
              );
              if (!underfoot) {
                p.alive = false;
                soundEngine.play('splash');
              } else if (underfoot.state === 'solid') {
                underfoot.state = 'cracking';
                underfoot.timer = 0.65;
              }
            }
          }

          const alive = hoppersRef.current.filter((p) => p.alive);
          if (alive.length <= 1) {
            if (alive.length === 1) {
              alive[0].wins += 1;
              const nextWins = Array(7).fill(0);
              for (const p of hoppersRef.current) nextWins[p.seat] = p.wins;
              setWins(nextWins);

              if (alive[0].wins >= WIN_TARGET) {
                setWinnerSeat(alive[0].seat);
                soundEngine.play('win');
                setShellStatus('gameover');
              } else {
                soundEngine.play('pop');
                roundBreakRef.current = 1.0;
              }
            } else {
              roundBreakRef.current = 0.9;
            }
          }
        }

        if (isOnline && onlineSend && now - syncClockRef.current > 36) {
          syncClockRef.current = now;
          onlineSend({
            type: 'tiledrop:sync',
            ht: Math.round(now),
            roundId: roundIdRef.current,
            hoppers: hoppersRef.current.map((h) => ({
              seat: h.seat,
              x: Math.round(h.x),
              y: Math.round(h.y),
              alive: h.alive,
              wins: h.wins,
              hop: h.hopTimer > 0,
            })),
            tiles: tilesRef.current
              .filter((t) => t.state !== 'solid')
              .map((t) => ({ id: t.id, s: t.state })),
            winner: winnerSeat ?? undefined,
          });
          if (onlineSendSnap) {
            onlineSendSnap({
              title: 'Crumble Hex',
              summary: `First to ${WIN_TARGET} round wins`,
              entries: hoppersRef.current.map((h) => ({
                seat: h.seat,
                name: avatarsRef.current[h.seat]?.name || `P${h.seat + 1}`,
                scoreLabel: `${h.wins}/${WIN_TARGET} wins`,
                eliminated: !h.alive,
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
  }, [isOnline, onlineIsHost, onlineSend, onlineSendSnap, readInput, spawnRound, triggerHop, winnerSeat]);

  const activeSeatIds = isOnline
    ? seatConfig.some((s) => s.seat === onlineMySeat)
      ? [onlineMySeat]
      : []
    : seatConfig.filter((s) => !s.isBot).map((s) => s.seat);

  const showTouchPads = isOnline || setup.inputMode === 'touch';
  const winSeat = winnerSeat ?? 0;

  return (
    <GameShell
      title="Crumble Hex"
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
      outcomeTitle={`${seatConfig.find((s) => s.seat === winSeat)?.avatar.name || 'Buddy'} Stays Afloat!`}
      outcomeSubtitle={`First survivor to ${WIN_TARGET} round victories wins Crumble Hex.`}
      stats={seatConfig.map((s) => ({
        label: s.avatar.name,
        value: `${wins[s.seat]}/${WIN_TARGET}`,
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
            return (
              <div
                key={s.seat}
                style={{ backgroundColor: theme.soft }}
                className="px-3 py-1 rounded-xl border border-[#2B2825]/25 text-xs font-display font-bold flex items-center gap-1.5"
              >
                <span>{s.avatar.name}</span>
                <span style={{ color: theme.ink }} className="tabular-nums">
                  {wins[s.seat]}/{WIN_TARGET}
                </span>
              </div>
            );
          })}
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md bg-[#D7EBF7]"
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
              actionLabel="Hop"
              onVectorChange={(vec: StickVec) => {
                sticksRef.current[seat] = vec;
              }}
              onActionPress={() => triggerHop(seat)}
            />
          );
        })}
    </GameShell>
  );
};

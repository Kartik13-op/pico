import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { CornerTouchPad, StickVec } from '@/src/components/CornerControls';
import { AspectBoard } from '@/src/components/AspectBoard';
import { soundEngine } from '@/src/audio/soundEngine';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawCanvasAvatar } from '@/src/utils/canvasAvatar';

interface AirHockeyProps {
  setup: MatchSetupConfig;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface Mallet {
  seat: number;
  side: 0 | 1;
  lane: 0 | 1;
  active: boolean;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dashCd: number;
}

const W = 880;
const H = 520;
const WALL = 22;
const GOAL_HALF_H = 104;
const MALLET_R = 29;
const PUCK_R = 17;
const WIN_GOALS = 7;

export const AirHockeyGame: React.FC<AirHockeyProps> = ({
  setup,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [scoreLeft, setScoreLeft] = useState<number>(0);
  const [scoreRight, setScoreRight] = useState<number>(0);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(roundSeed);

  const totalSeats = Math.max(2, Math.min(4, setup.humanCount + setup.botCount));
  const is2v2 = totalSeats === 4;

  const seatAvatars = useMemo<AvatarProfile[]>(
    () => [0, 1, 2, 3].map((seat) => getSeatAvatar(setup, seat)),
    [setup],
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef(isCountingDown);
  const avatarsRef = useRef(seatAvatars);
  const sticksRef = useRef<Record<number, StickVec>>({});
  const keysRef = useRef<Set<string>>(new Set());
  const dragMapRef = useRef<Map<number, { seat: number; x: number; y: number }>>(new Map());
  const pauseGoalTimerRef = useRef<number>(0);

  const createMallets = useCallback((): Mallet[] => {
    const seatsConfig: Array<{ seat: number; side: 0 | 1; lane: 0 | 1; x: number; y: number }> = is2v2
      ? [
          { seat: 0, side: 0, lane: 0, x: 140, y: H * 0.32 },
          { seat: 1, side: 1, lane: 0, x: W - 140, y: H * 0.32 },
          { seat: 2, side: 0, lane: 1, x: 220, y: H * 0.68 },
          { seat: 3, side: 1, lane: 1, x: W - 220, y: H * 0.68 },
        ]
      : [
          { seat: 0, side: 0, lane: 0, x: 140, y: H / 2 },
          { seat: 1, side: 1, lane: 0, x: W - 140, y: H / 2 },
        ];

    return seatsConfig.map((cfg, idx) => {
      const seatCfg = setup.seats?.[idx];
      const isBot = seatCfg ? seatCfg.isBot : idx >= setup.humanCount;
      return {
        seat: cfg.seat,
        side: cfg.side,
        lane: cfg.lane,
        active: true,
        isBot,
        x: cfg.x,
        y: cfg.y,
        vx: 0,
        vy: 0,
        dashCd: 0,
      };
    });
  }, [is2v2, setup.humanCount, setup.seats]);

  const malletsRef = useRef<Mallet[]>(createMallets());
  const puckRef = useRef<{ x: number; y: number; vx: number; vy: number }>({
    x: W / 2,
    y: H / 2,
    vx: 0,
    vy: 0,
  });
  const scoreRef = useRef<{ left: number; right: number }>({ left: 0, right: 0 });

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);

  useEffect(() => {
    countdownRef.current = isCountingDown;
  }, [isCountingDown]);

  useEffect(() => {
    avatarsRef.current = seatAvatars;
  }, [seatAvatars]);

  const resetPositions = useCallback(
    (serveDir: -1 | 1) => {
      const fresh = createMallets();
      malletsRef.current.forEach((m, i) => {
        if (fresh[i]) {
          m.x = fresh[i].x;
          m.y = fresh[i].y;
          m.vx = 0;
          m.vy = 0;
        }
      });
      puckRef.current = {
        x: W / 2 + serveDir * 60,
        y: H / 2 + (Math.random() - 0.5) * 40,
        vx: 0,
        vy: 0,
      };
      pauseGoalTimerRef.current = 0.55;
    },
    [createMallets],
  );

  const resetGame = useCallback(() => {
    malletsRef.current = createMallets();
    scoreRef.current = { left: 0, right: 0 };
    setScoreLeft(0);
    setScoreRight(0);
    dragMapRef.current.clear();
    resetPositions(Math.random() < 0.5 ? -1 : 1);
    pauseGoalTimerRef.current = 0;
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [createMallets, resetPositions]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keysRef.current.add(e.code);
      keysRef.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      keysRef.current.delete(e.key.toLowerCase());
    };
    const clear = () => keysRef.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const getKeyboardInput = (seat: number) => {
      const k = keysRef.current;
      let dx = 0;
      let dy = 0;
      let dash = false;
      if (seat === 0) {
        if (k.has('a')) dx -= 1;
        if (k.has('d')) dx += 1;
        if (k.has('w')) dy -= 1;
        if (k.has('s')) dy += 1;
        dash = k.has('q') || k.has('ShiftLeft') || k.has(' ');
      } else if (seat === 1) {
        if (k.has('f')) dx -= 1;
        if (k.has('h')) dx += 1;
        if (k.has('t')) dy -= 1;
        if (k.has('g')) dy += 1;
        dash = k.has('r') || k.has('ShiftRight');
      } else if (seat === 2) {
        if (k.has('j')) dx -= 1;
        if (k.has('l')) dx += 1;
        if (k.has('i')) dy -= 1;
        if (k.has('k')) dy += 1;
        dash = k.has('u') || k.has('Enter');
      } else if (seat === 3) {
        if (k.has('ArrowLeft')) dx -= 1;
        if (k.has('ArrowRight')) dx += 1;
        if (k.has('ArrowUp')) dy -= 1;
        if (k.has('ArrowDown')) dy += 1;
        dash = k.has('ControlRight');
      }
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      return { dx, dy, dash };
    };

    const drawRink = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      const t0 = getThemeForAvatar(avatarsRef.current[0], 0);
      const t1 = getThemeForAvatar(avatarsRef.current[1], 1);

      ctx.fillStyle = '#2B2825';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#FFFDF8';
      ctx.fillRect(WALL, WALL, W - WALL * 2, H - WALL * 2);

      ctx.fillStyle = t0.soft;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(WALL, WALL, W / 2 - WALL, H - WALL * 2);
      ctx.fillStyle = t1.soft;
      ctx.fillRect(W / 2, WALL, W / 2 - WALL, H - WALL * 2);
      ctx.globalAlpha = 1;

      ctx.strokeStyle = '#2B2825';
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(W / 2, WALL);
      ctx.lineTo(W / 2, H - WALL);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      const goalTop = H / 2 - GOAL_HALF_H;
      const goalBot = H / 2 + GOAL_HALF_H;

      ctx.strokeStyle = t0.solid;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(WALL, H / 2, GOAL_HALF_H + 10, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();

      ctx.strokeStyle = t1.solid;
      ctx.beginPath();
      ctx.arc(W - WALL, H / 2, GOAL_HALF_H + 10, Math.PI / 2, -Math.PI / 2);
      ctx.stroke();

      ctx.fillStyle = t0.soft;
      ctx.fillRect(0, goalTop, WALL + 2, GOAL_HALF_H * 2);
      ctx.fillStyle = t1.soft;
      ctx.fillRect(W - WALL - 2, goalTop, WALL + 2, GOAL_HALF_H * 2);

      for (const gy of [goalTop, goalBot]) {
        for (const gx of [WALL, W - WALL]) {
          ctx.fillStyle = '#2B2825';
          ctx.beginPath();
          ctx.arc(gx, gy, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw Mallets as Player Avatars
      for (const m of malletsRef.current) {
        drawCanvasAvatar(ctx, {
          x: m.x,
          y: m.y,
          radius: MALLET_R,
          avatar: avatarsRef.current[m.seat],
          seat: m.seat,
          happy: Math.hypot(m.vx, m.vy) > 120,
          nowMs,
        });
      }

      const p = puckRef.current;
      ctx.save();
      ctx.fillStyle = '#2B2825';
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 3, PUCK_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#F2C14E';
      ctx.strokeStyle = '#2B2825';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PUCK_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.arc(p.x - 4, p.y - 4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (shellRef.current === 'playing' && !countdownRef.current) {
        if (pauseGoalTimerRef.current > 0) {
          pauseGoalTimerRef.current -= dt;
        } else {
          const p = puckRef.current;

          for (const m of malletsRef.current) {
            m.dashCd = Math.max(0, m.dashCd - dt);
            const dragTarget = Array.from(dragMapRef.current.values()).find(
              (d) => d.seat === m.seat,
            );

            const minX = m.side === 0 ? WALL + MALLET_R : W / 2 + MALLET_R;
            const maxX = m.side === 0 ? W / 2 - MALLET_R : W - WALL - MALLET_R;
            const minY = WALL + MALLET_R;
            const maxY = H - WALL - MALLET_R;

            const prevX = m.x;
            const prevY = m.y;

            if (dragTarget) {
              const tx = Math.max(minX, Math.min(maxX, dragTarget.x));
              const ty = Math.max(minY, Math.min(maxY, dragTarget.y));
              const lerp = Math.min(1, dt * 26);
              m.x += (tx - m.x) * lerp;
              m.y += (ty - m.y) * lerp;
              m.vx = (m.x - prevX) / Math.max(0.004, dt);
              m.vy = (m.y - prevY) / Math.max(0.004, dt);
            } else if (m.isBot) {
              const homeX = m.side === 0 ? (m.lane === 0 ? 115 : 230) : (m.lane === 0 ? W - 115 : W - 230);
              const puckOnMySide = (m.side === 0 && p.x < W * 0.56) || (m.side === 1 && p.x > W * 0.44);
              const myLaneOk =
                !is2v2 ||
                (m.lane === 0 && p.y <= H * 0.54) ||
                (m.lane === 1 && p.y >= H * 0.46);

              let targetX = homeX;
              let targetY = Math.max(H * 0.25, Math.min(H * 0.75, p.y));
              if (puckOnMySide && myLaneOk) {
                targetX = p.x + (m.side === 0 ? -12 : 12);
                targetY = p.y;
              }
              targetX = Math.max(minX, Math.min(maxX, targetX));
              targetY = Math.max(minY, Math.min(maxY, targetY));

              const dx = targetX - m.x;
              const dy = targetY - m.y;
              const dist = Math.hypot(dx, dy);
              const maxBotSpeed = 320;
              if (dist > 4) {
                const step = Math.min(dist, maxBotSpeed * dt);
                m.x += (dx / dist) * step;
                m.y += (dy / dist) * step;
              }
              m.vx = (m.x - prevX) / Math.max(0.004, dt);
              m.vy = (m.y - prevY) / Math.max(0.004, dt);
            } else {
              const stick = sticksRef.current[m.seat] || { x: 0, y: 0 };
              const kb = getKeyboardInput(m.seat);
              const ix = Math.abs(stick.x) > 0.05 ? stick.x : kb.dx;
              const iy = Math.abs(stick.y) > 0.05 ? stick.y : kb.dy;
              let speed = 510;
              if (kb.dash && m.dashCd <= 0 && (ix !== 0 || iy !== 0)) {
                m.dashCd = 0.7;
              }
              if (m.dashCd > 0.52) speed = 820;

              m.vx = ix * speed;
              m.vy = iy * speed;
              m.x = Math.max(minX, Math.min(maxX, m.x + m.vx * dt));
              m.y = Math.max(minY, Math.min(maxY, m.y + m.vy * dt));
            }
          }

          const substeps = 4;
          const sdt = dt / substeps;
          const goalTop = H / 2 - GOAL_HALF_H;
          const goalBot = H / 2 + GOAL_HALF_H;

          for (let s = 0; s < substeps; s++) {
            p.x += p.vx * sdt;
            p.y += p.vy * sdt;
            const drag = Math.pow(0.84, sdt);
            p.vx *= drag;
            p.vy *= drag;

            const spd = Math.hypot(p.vx, p.vy);
            if (spd > 1100) {
              p.vx = (p.vx / spd) * 1100;
              p.vy = (p.vy / spd) * 1100;
            }

            if (p.y - PUCK_R < WALL) {
              p.y = WALL + PUCK_R;
              p.vy = Math.abs(p.vy) * 0.9;
              soundEngine.play('carromClack');
            } else if (p.y + PUCK_R > H - WALL) {
              p.y = H - WALL - PUCK_R;
              p.vy = -Math.abs(p.vy) * 0.9;
              soundEngine.play('carromClack');
            }

            const inGoalMouth = p.y > goalTop + PUCK_R * 0.4 && p.y < goalBot - PUCK_R * 0.4;
            if (!inGoalMouth) {
              if (p.x - PUCK_R < WALL) {
                p.x = WALL + PUCK_R;
                p.vx = Math.abs(p.vx) * 0.9;
                soundEngine.play('carromClack');
              } else if (p.x + PUCK_R > W - WALL) {
                p.x = W - WALL - PUCK_R;
                p.vx = -Math.abs(p.vx) * 0.9;
                soundEngine.play('carromClack');
              }
            }

            for (const m of malletsRef.current) {
              const dx = p.x - m.x;
              const dy = p.y - m.y;
              const dist = Math.hypot(dx, dy);
              const minD = MALLET_R + PUCK_R;
              if (dist > 0 && dist < minD) {
                const nx = dx / dist;
                const ny = dy / dist;
                p.x = m.x + nx * (minD + 1);
                p.y = m.y + ny * (minD + 1);

                const rvx = p.vx - m.vx;
                const rvy = p.vy - m.vy;
                const rel = rvx * nx + rvy * ny;
                if (rel < 0) {
                  p.vx = p.vx - 1.85 * rel * nx + m.vx * 0.32;
                  p.vy = p.vy - 1.85 * rel * ny + m.vy * 0.32;
                } else {
                  p.vx += nx * 240 + m.vx * 0.35;
                  p.vy += ny * 240 + m.vy * 0.35;
                }
                soundEngine.play('bump');
              }
            }

            if (p.x < 4) {
              soundEngine.play('capture');
              scoreRef.current.right += 1;
              setScoreRight(scoreRef.current.right);
              if (scoreRef.current.right >= WIN_GOALS) {
                soundEngine.play('win');
                setShellStatus('gameover');
              } else {
                resetPositions(-1);
              }
              break;
            } else if (p.x > W - 4) {
              soundEngine.play('capture');
              scoreRef.current.left += 1;
              setScoreLeft(scoreRef.current.left);
              if (scoreRef.current.left >= WIN_GOALS) {
                soundEngine.play('win');
                setShellStatus('gameover');
              } else {
                resetPositions(1);
              }
              break;
            }
          }
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawRink(ctx, now);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [is2v2, resetPositions]);

  const toRinkCoord = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (shellStatus !== 'playing' || isCountingDown) return;
    const pt = toRinkCoord(e.clientX, e.clientY);
    const side: 0 | 1 = pt.x < W / 2 ? 0 : 1;
    const candidates = malletsRef.current.filter((m) => m.side === side && !m.isBot);
    if (candidates.length === 0) return;
    candidates.sort(
      (a, b) => Math.hypot(a.x - pt.x, a.y - pt.y) - Math.hypot(b.x - pt.x, b.y - pt.y),
    );
    const chosen = candidates[0];
    e.currentTarget.setPointerCapture(e.pointerId);
    dragMapRef.current.set(e.pointerId, { seat: chosen.seat, x: pt.x, y: pt.y });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cur = dragMapRef.current.get(e.pointerId);
    if (!cur) return;
    const pt = toRinkCoord(e.clientX, e.clientY);
    cur.x = pt.x;
    cur.y = pt.y;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragMapRef.current.delete(e.pointerId);
  };

  const showTouchSticks = setup.inputMode === 'touch';
  const leftTheme = getThemeForAvatar(seatAvatars[0], 0);
  const rightTheme = getThemeForAvatar(seatAvatars[1], 1);
  const winnerIdx = scoreLeft >= scoreRight ? 0 : 1;

  return (
    <GameShell
      title="Air Hockey"
      status={shellStatus}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={resetGame}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerIdx}
      winnerAvatar={seatAvatars[winnerIdx]}
      outcomeTitle={
        scoreLeft >= scoreRight
          ? is2v2
            ? `${seatAvatars[0].name} & ${seatAvatars[2].name} Win!`
            : `${seatAvatars[0].name} Wins!`
          : is2v2
            ? `${seatAvatars[1].name} & ${seatAvatars[3].name} Win!`
            : `${seatAvatars[1].name} Wins!`
      }
      outcomeSubtitle={`First to ${WIN_GOALS} goals.`}
      stats={[
        { label: is2v2 ? `${seatAvatars[0].name} + ${seatAvatars[2].name}` : seatAvatars[0].name, value: scoreLeft },
        { label: is2v2 ? `${seatAvatars[1].name} + ${seatAvatars[3].name}` : seatAvatars[1].name, value: scoreRight },
      ]}
    >
      <CountdownOverlay countLabel={countLabel} />

      <div className="relative w-full h-full flex flex-col items-center justify-center px-3 pt-12 pb-3 gap-2">
        <div className="flex items-center gap-4 text-sm sm:text-base font-display font-bold tabular-nums">
          <span
            className="px-3.5 py-1 rounded-xl border border-[#2B2825]/20"
            style={{ backgroundColor: leftTheme.soft, color: leftTheme.ink }}
          >
            {is2v2 ? 'Left Team' : seatAvatars[0].name}: {scoreLeft}
          </span>
          <span className="text-xs text-[#6E685F] font-semibold">First to {WIN_GOALS}</span>
          <span
            className="px-3.5 py-1 rounded-xl border border-[#2B2825]/20"
            style={{ backgroundColor: rightTheme.soft, color: rightTheme.ink }}
          >
            {is2v2 ? 'Right Team' : seatAvatars[1].name}: {scoreRight}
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
            data-testid="hockey-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: 'none' }}
            className="w-full h-full block cursor-grab active:cursor-grabbing"
          />
        </AspectBoard>

        {showTouchSticks &&
          malletsRef.current
            .filter((m) => !m.isBot)
            .map((m) => {
              const pos: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' =
                m.seat === 0
                  ? 'bottom-left'
                  : m.seat === 1
                    ? 'top-right'
                    : m.seat === 2
                      ? 'top-left'
                      : 'bottom-right';
              return (
                <CornerTouchPad
                  key={m.seat}
                  seat={m.seat}
                  avatar={seatAvatars[m.seat]}
                  position={pos}
                  label={seatAvatars[m.seat].name}
                  hideKeysHint
                  onVectorChange={(vec: StickVec) => {
                    sticksRef.current[m.seat] = vec;
                  }}
                />
              );
            })}
      </div>
    </GameShell>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { soundEngine } from '@/src/audio/soundEngine';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawCanvasAvatar } from '@/src/utils/canvasAvatar';

interface FlappyDuelProps {
  setup: MatchSetupConfig;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface BirdState {
  seat: number;
  active: boolean;
  isBot: boolean;
  gravityDir: 1 | -1;
  x: number;
  y: number;
  vy: number;
  alive: boolean;
  score: number;
  flapVisual: number;
}

interface PipePair {
  x: number;
  gapY: number;
  gapHalf: number;
  passedBy: boolean[];
}

const W = 880;
const H = 560;
const GRAVITY = 880;
const FLAP_VEL = 335;
const PIPE_W = 66;
const PIPE_SPEED = 205;
const BIRD_R = 19;

export const FlappyDuelGame: React.FC<FlappyDuelProps> = ({
  setup,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const totalBirds = Math.max(1, Math.min(2, setup.humanCount + setup.botCount));
  const seatAvatars = useMemo<[AvatarProfile, AvatarProfile]>(
    () => [getSeatAvatar(setup, 0), getSeatAvatar(setup, 1)],
    [setup],
  );

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [winnerSeat, setWinnerSeat] = useState<number | null>(null);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef(isCountingDown);
  const avatarsRef = useRef(seatAvatars);

  const createBirds = useCallback((): BirdState[] => {
    const birds: BirdState[] = [
      {
        seat: 0,
        active: true,
        isBot: false,
        gravityDir: 1,
        x: 195,
        y: H * 0.48,
        vy: 0,
        alive: true,
        score: 0,
        flapVisual: 0,
      },
    ];
    if (totalBirds === 2) {
      const seatCfg = setup.seats?.[1];
      const isBot = seatCfg ? seatCfg.isBot : setup.humanCount === 1 && setup.botCount > 0;
      birds.push({
        seat: 1,
        active: true,
        isBot,
        gravityDir: -1,
        x: 245,
        y: H * 0.52,
        vy: 0,
        alive: true,
        score: 0,
        flapVisual: 0,
      });
    }
    return birds;
  }, [setup.botCount, setup.humanCount, setup.seats, totalBirds]);

  const birdsRef = useRef<BirdState[]>(createBirds());
  const pipesRef = useRef<PipePair[]>([]);
  const spawnTimerRef = useRef<number>(0);

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);

  useEffect(() => {
    countdownRef.current = isCountingDown;
  }, [isCountingDown]);

  useEffect(() => {
    avatarsRef.current = seatAvatars;
  }, [seatAvatars]);

  const flapBird = useCallback((seat: number) => {
    if (shellRef.current !== 'playing' || countdownRef.current) return;
    const bird = birdsRef.current.find((b) => b.seat === seat && b.alive);
    if (!bird || bird.isBot) return;
    bird.vy = -bird.gravityDir * FLAP_VEL;
    bird.flapVisual = 0.22;
    soundEngine.play('hop');
  }, []);

  const resetGame = useCallback(() => {
    birdsRef.current = createBirds();
    pipesRef.current = [
      { x: 560, gapY: H / 2, gapHalf: 92, passedBy: [false, false] },
      { x: 860, gapY: H * 0.42, gapHalf: 92, passedBy: [false, false] },
    ];
    spawnTimerRef.current = 0;
    setScores([0, 0]);
    setWinnerSeat(null);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [createBirds]);

  useEffect(() => {
    pipesRef.current = [
      { x: 560, gapY: H / 2, gapHalf: 92, passedBy: [false, false] },
      { x: 860, gapY: H * 0.42, gapHalf: 92, passedBy: [false, false] },
    ];
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shellRef.current !== 'playing' || countdownRef.current || e.repeat) return;
      const lower = e.key.toLowerCase();
      if (lower === 'w' || e.code === 'ShiftLeft' || e.code === 'Space') {
        e.preventDefault();
        flapBird(0);
      } else if (lower === 'i' || e.code === 'ShiftRight' || e.code === 'ArrowUp') {
        e.preventDefault();
        flapBird(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flapBird]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const drawScene = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      const t0 = getThemeForAvatar(avatarsRef.current[0], 0);
      const t1 = getThemeForAvatar(avatarsRef.current[1], 1);

      ctx.fillStyle = totalBirds === 2 ? t1.soft : '#E6F0FC';
      ctx.fillRect(0, 0, W, H / 2);
      ctx.fillStyle = t0.soft;
      ctx.fillRect(0, H / 2, W, H / 2);

      ctx.strokeStyle = '#2B2825';
      ctx.globalAlpha = 0.1;
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      ctx.fillStyle = t0.solid;
      ctx.fillRect(0, H - 14, W, 14);
      if (totalBirds === 2) {
        ctx.fillStyle = t1.solid;
        ctx.fillRect(0, 0, W, 14);
      }

      for (const pipe of pipesRef.current) {
        const topH = Math.max(0, pipe.gapY - pipe.gapHalf);
        const botY = pipe.gapY + pipe.gapHalf;
        const botH = Math.max(0, H - botY);

        ctx.fillStyle = '#6CC49E';
        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 3;

        if (topH > 0) {
          ctx.fillRect(pipe.x, -4, PIPE_W, topH + 4);
          ctx.strokeRect(pipe.x, -4, PIPE_W, topH + 4);
          ctx.fillRect(pipe.x - 5, topH - 22, PIPE_W + 10, 22);
          ctx.strokeRect(pipe.x - 5, topH - 22, PIPE_W + 10, 22);
        }

        if (botH > 0) {
          ctx.fillRect(pipe.x, botY, PIPE_W, botH + 4);
          ctx.strokeRect(pipe.x, botY, PIPE_W, botH + 4);
          ctx.fillRect(pipe.x - 5, botY, PIPE_W + 10, 22);
          ctx.strokeRect(pipe.x - 5, botY, PIPE_W + 10, 22);
        }
      }

      for (const b of birdsRef.current) {
        const av = avatarsRef.current[b.seat];
        const theme = getThemeForAvatar(av, b.seat);
        ctx.save();
        ctx.translate(b.x, b.y);
        if (!b.alive) ctx.globalAlpha = 0.38;

        const tilt = Math.max(-0.45, Math.min(0.45, b.vy / 620));
        ctx.rotate(tilt);

        // Gravity direction chevron
        ctx.fillStyle = theme.ink;
        ctx.globalAlpha = b.alive ? 0.5 : 0.2;
        ctx.beginPath();
        const gY = b.gravityDir > 0 ? 27 : -27;
        ctx.moveTo(0, gY + b.gravityDir * 7);
        ctx.lineTo(-5, gY);
        ctx.lineTo(5, gY);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = b.alive ? 1 : 0.38;

        // Shaped Avatar Body
        drawCanvasAvatar(ctx, {
          x: 0,
          y: 0,
          radius: BIRD_R,
          avatar: av,
          seat: b.seat,
          happy: b.flapVisual > 0,
          nowMs,
        });

        // Cute flapping wing + beak accent on side
        ctx.fillStyle = theme.soft;
        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const wingOffset = b.flapVisual > 0 ? -4 : 3;
        ctx.ellipse(-BIRD_R * 0.45, wingOffset, 8, 5, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#F2C14E';
        ctx.beginPath();
        ctx.moveTo(BIRD_R - 2, -2);
        ctx.lineTo(BIRD_R + 9, 2);
        ctx.lineTo(BIRD_R - 2, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (shellRef.current === 'playing' && !countdownRef.current) {
        spawnTimerRef.current += dt;
        for (const pipe of pipesRef.current) {
          pipe.x -= PIPE_SPEED * dt;
        }
        pipesRef.current = pipesRef.current.filter((p) => p.x + PIPE_W > -30);
        const lastPipe = pipesRef.current[pipesRef.current.length - 1];
        if (!lastPipe || lastPipe.x < W - 300) {
          const prevY = lastPipe ? lastPipe.gapY : H / 2;
          const nextY = Math.max(
            135,
            Math.min(H - 135, prevY + (Math.random() - 0.5) * 180),
          );
          pipesRef.current.push({
            x: Math.max(W + 30, (lastPipe?.x ?? W) + 300),
            gapY: nextY,
            gapHalf: 88,
            passedBy: [false, false],
          });
        }

        for (const b of birdsRef.current) {
          if (!b.alive) continue;
          b.flapVisual = Math.max(0, b.flapVisual - dt);

          if (b.isBot) {
            const upcoming =
              pipesRef.current.find((p) => p.x + PIPE_W > b.x - BIRD_R) || pipesRef.current[0];
            const targetY = upcoming ? upcoming.gapY : H / 2;
            const driftingPastTarget =
              b.gravityDir === -1
                ? b.y < targetY - 12 && b.vy <= 20
                : b.y > targetY + 12 && b.vy >= -20;
            const tooCloseToOwnEdge =
              b.gravityDir === -1 ? b.y < 52 : b.y > H - 52;
            if ((driftingPastTarget || tooCloseToOwnEdge) && b.flapVisual <= 0.02) {
              b.vy = -b.gravityDir * FLAP_VEL;
              b.flapVisual = 0.24;
            }
          }

          b.vy += b.gravityDir * GRAVITY * dt;
          b.y += b.vy * dt;

          if (b.y - BIRD_R < 14 || b.y + BIRD_R > H - 14) {
            b.alive = false;
            soundEngine.play('lose');
            continue;
          }

          for (const pipe of pipesRef.current) {
            if (b.x + BIRD_R > pipe.x && b.x - BIRD_R < pipe.x + PIPE_W) {
              if (b.y - BIRD_R < pipe.gapY - pipe.gapHalf || b.y + BIRD_R > pipe.gapY + pipe.gapHalf) {
                b.alive = false;
                soundEngine.play('lose');
                break;
              }
            }
            if (!pipe.passedBy[b.seat] && pipe.x + PIPE_W < b.x) {
              pipe.passedBy[b.seat] = true;
              b.score += 1;
              soundEngine.play('pop');
              setScores([birdsRef.current[0]?.score ?? 0, birdsRef.current[1]?.score ?? 0]);
            }
          }
        }

        const aliveBirds = birdsRef.current.filter((b) => b.alive);
        if (totalBirds === 1 && aliveBirds.length === 0) {
          setWinnerSeat(0);
          setShellStatus('gameover');
        } else if (totalBirds === 2 && aliveBirds.length <= 1) {
          if (aliveBirds.length === 1) {
            setWinnerSeat(aliveBirds[0].seat);
          } else {
            const s0 = birdsRef.current[0].score;
            const s1 = birdsRef.current[1].score;
            setWinnerSeat(s0 >= s1 ? 0 : 1);
          }
          soundEngine.play('win');
          setShellStatus('gameover');
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawScene(ctx, now);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [totalBirds]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (shellStatus !== 'playing' || isCountingDown) return;
    if (totalBirds === 1) {
      flapBird(0);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    if (relY < rect.height / 2) {
      flapBird(1);
    } else {
      flapBird(0);
    }
  };

  const t0 = getThemeForAvatar(seatAvatars[0], 0);
  const t1 = getThemeForAvatar(seatAvatars[1], 1);
  const winSeat = winnerSeat ?? 0;

  return (
    <GameShell
      title="Flappy Duel"
      status={shellStatus}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={resetGame}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winSeat}
      winnerAvatar={seatAvatars[winSeat]}
      outcomeTitle={
        totalBirds === 1
          ? `${seatAvatars[0].name} Cleared ${scores[0]} Pipes!`
          : `${seatAvatars[winSeat].name} Wins!`
      }
      outcomeSubtitle="Gravity pulls toward your own side edge while pipe gaps stay shared."
      stats={
        totalBirds === 1
          ? [{ label: 'Pipes Cleared', value: scores[0] }]
          : [
              { label: `${seatAvatars[0].name} (Bottom)`, value: scores[0] },
              { label: `${seatAvatars[1].name} (Top)`, value: scores[1] },
            ]
      }
    >
      <CountdownOverlay countLabel={countLabel} />

      <div className="relative w-full h-full flex flex-col items-center justify-center px-3 pt-12 pb-3 gap-2">
        <div className="w-[min(96vw,132dvh)] flex items-center justify-between text-xs sm:text-sm font-display font-bold tabular-nums">
          <div
            className="px-3 py-1 rounded-xl border border-[#2B2825]/20"
            style={{ backgroundColor: t0.soft, color: t0.ink }}
          >
            {seatAvatars[0].name} Bottom: {scores[0]}
          </div>
          <span className="hidden sm:inline text-xs font-medium text-[#6E685F]">
            {totalBirds === 2
              ? setup.inputMode === 'keyboard'
                ? 'P1: W / L-Shift · P2: I / R-Shift'
                : 'Tap Bottom Half (P1) · Tap Top Half (P2)'
              : setup.inputMode === 'keyboard'
                ? 'Press W / Space / L-Shift to Flap'
                : 'Tap anywhere to Flap'}
          </span>
          {totalBirds === 2 && (
            <div
              className="px-3 py-1 rounded-xl border border-[#2B2825]/20"
              style={{ backgroundColor: t1.soft, color: t1.ink }}
            >
              {seatAvatars[1].name} Top: {scores[1]}
            </div>
          )}
        </div>

        <div className="w-[min(96vw,132dvh)] aspect-[880/560] rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            data-testid="flappy-canvas"
            onPointerDown={handleCanvasPointerDown}
            style={{ touchAction: 'none' }}
            className="w-full h-full block cursor-pointer"
          />
        </div>

        <p className="sm:hidden text-xs font-medium text-[#6E685F] text-center">
          {totalBirds === 2
            ? 'Tap Top Half (P2) · Tap Bottom Half (P1)'
            : 'Tap anywhere to flap'}
        </p>
      </div>
    </GameShell>
  );
};

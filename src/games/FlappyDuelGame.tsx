import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { AspectBoard } from '@/src/components/AspectBoard';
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
const BIRD_R = 18;

export const FlappyDuelGame: React.FC<FlappyDuelProps> = ({
  setup,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const totalBirds = Math.max(1, Math.min(4, setup.humanCount + setup.botCount));
  const seatAvatars = useMemo<AvatarProfile[]>(
    () => [0, 1, 2, 3].map((seat) => getSeatAvatar(setup, seat)),
    [setup],
  );

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [scores, setScores] = useState<number[]>([0, 0, 0, 0]);
  const [aliveMask, setAliveMask] = useState<boolean[]>([true, true, true, true]);
  const [winnerSeat, setWinnerSeat] = useState<number | null>(null);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef(isCountingDown);
  const avatarsRef = useRef(seatAvatars);

  const createBirds = useCallback((): BirdState[] => {
    const birds: BirdState[] = [];
    for (let seat = 0; seat < totalBirds; seat++) {
      const seatCfg = setup.seats?.[seat];
      const isBot = seatCfg ? seatCfg.isBot : seat >= setup.humanCount;
      // Coral & Sky (seats 0, 1) share gravity toward bottom large edge (1);
      // Butter & Mint (seats 2, 3) share gravity toward opposite top large edge (-1).
      // In 2P duel, P1 falls bottom (1) and P2 floats top (-1).
      const gravityDir: 1 | -1 =
        totalBirds <= 2 ? (seat === 0 ? 1 : -1) : seat < 2 ? 1 : -1;

      birds.push({
        seat,
        active: true,
        isBot,
        gravityDir,
        x: 165 + seat * 42,
        y: gravityDir === 1 ? H * 0.56 : H * 0.44,
        vy: 0,
        alive: true,
        score: 0,
        flapVisual: 0,
      });
    }
    return birds;
  }, [setup.humanCount, setup.seats, totalBirds]);

  const birdsRef = useRef<BirdState[]>(createBirds());
  const pipesRef = useRef<PipePair[]>([]);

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
      { x: 560, gapY: H / 2, gapHalf: 95, passedBy: [false, false, false, false] },
      { x: 860, gapY: H * 0.42, gapHalf: 95, passedBy: [false, false, false, false] },
    ];
    setScores([0, 0, 0, 0]);
    setAliveMask([0, 1, 2, 3].map((i) => i < totalBirds));
    setWinnerSeat(null);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [createBirds, totalBirds]);

  useEffect(() => {
    pipesRef.current = [
      { x: 560, gapY: H / 2, gapHalf: 95, passedBy: [false, false, false, false] },
      { x: 860, gapY: H * 0.42, gapHalf: 95, passedBy: [false, false, false, false] },
    ];
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shellRef.current !== 'playing' || countdownRef.current || e.repeat) return;
      const lower = e.key.toLowerCase();
      if (lower === 'w' || lower === 'q' || e.code === 'ShiftLeft' || e.code === 'Space') {
        e.preventDefault();
        flapBird(0);
      } else if (lower === 't' || lower === 'r') {
        e.preventDefault();
        flapBird(1);
      } else if (lower === 'i' || lower === 'u') {
        e.preventDefault();
        flapBird(totalBirds === 2 ? 1 : 2);
      } else if (e.code === 'ArrowUp' || e.code === 'ControlRight') {
        e.preventDefault();
        flapBird(totalBirds === 2 ? 1 : 3);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flapBird, totalBirds]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const drawScene = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      const themes = [0, 1, 2, 3].map((i) => getThemeForAvatar(avatarsRef.current[i], i));

      if (totalBirds === 1) {
        ctx.fillStyle = '#E6F0FC';
        ctx.fillRect(0, 0, W, H / 2);
        ctx.fillStyle = themes[0].soft;
        ctx.fillRect(0, H / 2, W, H / 2);
        ctx.fillStyle = themes[0].solid;
        ctx.fillRect(0, H - 14, W, 14);
      } else if (totalBirds === 2) {
        ctx.fillStyle = themes[1].soft;
        ctx.fillRect(0, 0, W, H / 2);
        ctx.fillStyle = themes[0].soft;
        ctx.fillRect(0, H / 2, W, H / 2);
        ctx.fillStyle = themes[1].solid;
        ctx.fillRect(0, 0, W, 14);
        ctx.fillStyle = themes[0].solid;
        ctx.fillRect(0, H - 14, W, 14);
      } else {
        // 4 corners matching screen POV: bottom-left (0), bottom-right (1), top-left (2), top-right (3)
        ctx.fillStyle = themes[2].soft;
        ctx.fillRect(0, 0, W / 2, H / 2);
        ctx.fillStyle = totalBirds === 4 ? themes[3].soft : '#FAF7F2';
        ctx.fillRect(W / 2, 0, W / 2, H / 2);
        ctx.fillStyle = themes[0].soft;
        ctx.fillRect(0, H / 2, W / 2, H / 2);
        ctx.fillStyle = themes[1].soft;
        ctx.fillRect(W / 2, H / 2, W / 2, H / 2);

        // Top & bottom edge gravity strips
        ctx.fillStyle = themes[2].solid;
        ctx.fillRect(0, 0, W / 2, 14);
        if (totalBirds === 4) {
          ctx.fillStyle = themes[3].solid;
          ctx.fillRect(W / 2, 0, W / 2, 14);
        }
        ctx.fillStyle = themes[0].solid;
        ctx.fillRect(0, H - 14, W / 2, 14);
        ctx.fillStyle = themes[1].solid;
        ctx.fillRect(W / 2, H - 14, W / 2, 14);
      }

      // Dashed divider lines
      ctx.strokeStyle = '#2B2825';
      ctx.globalAlpha = 0.12;
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      if (totalBirds >= 3) {
        ctx.moveTo(W / 2, 0);
        ctx.lineTo(W / 2, H);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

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
        if (!b.alive) ctx.globalAlpha = 0.32;

        const tilt = Math.max(-0.45, Math.min(0.45, b.vy / 620));
        ctx.rotate(tilt);

        // Gravity direction chevron
        ctx.fillStyle = theme.ink;
        ctx.globalAlpha = b.alive ? 0.65 : 0.2;
        ctx.beginPath();
        const gY = b.gravityDir > 0 ? 25 : -25;
        ctx.moveTo(0, gY + b.gravityDir * 7);
        ctx.lineTo(-5, gY);
        ctx.lineTo(5, gY);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = b.alive ? 1 : 0.32;

        drawCanvasAvatar(ctx, {
          x: 0,
          y: 0,
          radius: BIRD_R,
          avatar: av,
          seat: b.seat,
          happy: b.flapVisual > 0,
          nowMs,
        });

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
        for (const pipe of pipesRef.current) {
          pipe.x -= PIPE_SPEED * dt;
        }
        pipesRef.current = pipesRef.current.filter((p) => p.x + PIPE_W > -30);
        const lastPipe = pipesRef.current[pipesRef.current.length - 1];
        if (!lastPipe || lastPipe.x < W - 300) {
          const prevY = lastPipe ? lastPipe.gapY : H / 2;
          const nextY = Math.max(
            140,
            Math.min(H - 140, prevY + (Math.random() - 0.5) * 175),
          );
          pipesRef.current.push({
            x: Math.max(W + 30, (lastPipe?.x ?? W) + 300),
            gapY: nextY,
            gapHalf: 92,
            passedBy: [false, false, false, false],
          });
        }

        let changedAlive = false;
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
            const tooCloseToOwnEdge = b.gravityDir === -1 ? b.y < 52 : b.y > H - 52;
            if ((driftingPastTarget || tooCloseToOwnEdge) && b.flapVisual <= 0.02) {
              b.vy = -b.gravityDir * FLAP_VEL;
              b.flapVisual = 0.24;
            }
          }

          b.vy += b.gravityDir * GRAVITY * dt;
          b.y += b.vy * dt;

          if (b.y - BIRD_R < 14 || b.y + BIRD_R > H - 14) {
            b.alive = false;
            changedAlive = true;
            soundEngine.play('lose');
            continue;
          }

          for (const pipe of pipesRef.current) {
            if (b.x + BIRD_R > pipe.x && b.x - BIRD_R < pipe.x + PIPE_W) {
              if (b.y - BIRD_R < pipe.gapY - pipe.gapHalf || b.y + BIRD_R > pipe.gapY + pipe.gapHalf) {
                b.alive = false;
                changedAlive = true;
                soundEngine.play('lose');
                break;
              }
            }
            if (!pipe.passedBy[b.seat] && pipe.x + PIPE_W < b.x) {
              pipe.passedBy[b.seat] = true;
              b.score += 1;
              soundEngine.play('pop');
              setScores([0, 1, 2, 3].map((i) => birdsRef.current[i]?.score ?? 0));
            }
          }
        }

        if (changedAlive) {
          setAliveMask([0, 1, 2, 3].map((i) => Boolean(birdsRef.current[i]?.alive)));
        }

        const aliveBirds = birdsRef.current.filter((b) => b.alive);
        if (totalBirds === 1 && aliveBirds.length === 0) {
          setWinnerSeat(0);
          setShellStatus('gameover');
        } else if (totalBirds >= 2 && aliveBirds.length <= 1) {
          if (aliveBirds.length === 1) {
            setWinnerSeat(aliveBirds[0].seat);
          } else {
            const best = [...birdsRef.current].sort((a, b) => b.score - a.score)[0];
            setWinnerSeat(best?.seat ?? 0);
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

  const seatForPointer = (clientX: number, clientY: number, rect: DOMRect): number => {
    if (totalBirds === 1) return 0;
    const topHalf = clientY - rect.top < rect.height / 2;
    if (totalBirds === 2) {
      return topHalf ? 1 : 0;
    }
    const rightHalf = clientX - rect.left >= rect.width / 2;
    if (!topHalf && !rightHalf) return 0; // Bottom-left Coral (gravity bottom)
    if (!topHalf && rightHalf) return 1; // Bottom-right Sky (gravity bottom)
    if (topHalf && !rightHalf) return 2; // Top-left Butter (gravity top)
    return Math.min(totalBirds - 1, 3); // Top-right Mint (gravity top)
  };

  const handleZonePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shellStatus !== 'playing' || isCountingDown) return;
    if ((e.target as HTMLElement).closest('button')) return;
    const seat = seatForPointer(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    flapBird(seat);
  };

  const themes = [0, 1, 2, 3].map((i) => getThemeForAvatar(seatAvatars[i], i));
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
      outcomeSubtitle={
        totalBirds >= 3
          ? 'Coral & Sky fall toward the bottom edge; Butter & Mint float toward the opposite edge!'
          : 'Gravity pulls toward your own edge while pipe gaps stay shared.'
      }
      stats={Array.from({ length: totalBirds }, (_, s) => ({
        label: seatAvatars[s].name,
        value: `${scores[s]} pipes`,
      }))}
    >
      <CountdownOverlay countLabel={countLabel} />

      {/* Outer Touch-Split Screen Wrapper: Colored Corner Zones for Mobile Multi-Finger Tapping */}
      <div
        onPointerDown={handleZonePointerDown}
        style={{ touchAction: 'none' }}
        className="relative w-full h-full flex flex-col items-center justify-center px-3 pt-12 pb-3 gap-2"
      >
        {/* Background Corner Quadrants covering the full outer playfield */}
        <div className="pointer-events-none absolute inset-0 z-0 grid grid-cols-2 grid-rows-2 opacity-65">
          <div style={{ backgroundColor: totalBirds >= 3 ? themes[2].soft : totalBirds === 2 ? themes[1].soft : '#E6F0FC' }} />
          <div style={{ backgroundColor: totalBirds === 4 ? themes[3].soft : totalBirds === 3 ? '#FAF7F2' : totalBirds === 2 ? themes[1].soft : '#E6F0FC' }} />
          <div style={{ backgroundColor: themes[0].soft }} />
          <div style={{ backgroundColor: totalBirds >= 2 && totalBirds >= 3 ? themes[1].soft : themes[0].soft }} />
        </div>

        {/* Corner Tap Hints + Live Scores */}
        {Array.from({ length: totalBirds }, (_, s) => {
          const isTop = totalBirds === 2 ? s === 1 : s >= 2;
          const isRight = totalBirds >= 3 && (s === 1 || s === 3);
          const cornerPos =
            totalBirds === 1
              ? 'bottom-3 left-3'
              : totalBirds === 2
                ? isTop
                  ? 'top-3 left-3'
                  : 'bottom-3 left-3'
                : `${isTop ? 'top-3' : 'bottom-3'} ${isRight ? 'right-3' : 'left-3'}`;

          return (
            <div
              key={s}
              style={{ backgroundColor: themes[s].soft, color: themes[s].ink }}
              className={`pointer-events-none absolute ${cornerPos} z-20 px-3 py-1.5 rounded-2xl border-2 border-[#2B2825] text-xs font-display font-bold shadow-xs flex items-center gap-1.5 ${
                aliveMask[s] ? '' : 'opacity-45'
              }`}
            >
              <span>{seatAvatars[s].name}</span>
              <span className="tabular-nums">· {scores[s]}</span>
              <span className="text-[10px] opacity-80 hidden sm:inline">
                ({s === 0 ? 'W/Q' : s === 1 ? (totalBirds === 2 ? 'I/U/Up' : 'T/R') : s === 2 ? 'I/U' : 'Up/R-Ctrl'})
              </span>
            </div>
          );
        })}

        <AspectBoard
          aspectRatio={W / H}
          stageClassName="relative z-10 px-4"
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md"
        >
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            data-testid="flappy-canvas"
            className="w-full h-full block cursor-pointer"
          />
        </AspectBoard>

        <p className="relative z-10 text-[11px] font-bold text-[#2B2825]/80 bg-[#FAF7F2]/85 px-3 py-1 rounded-xl border border-[#2B2825]/15 text-center">
          {totalBirds >= 3
            ? 'Tap your corner to flap! Coral & Sky fall Down · Butter & Mint float Up'
            : totalBirds === 2
              ? 'Tap Bottom (P1) or Top (P2) · Keys: W/Q vs I/Up'
              : 'Tap anywhere or press W / Space to flap'}
        </p>
      </div>
    </GameShell>
  );
};

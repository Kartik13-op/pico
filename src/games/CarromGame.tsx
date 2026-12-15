import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnOrderSidebar } from '@/src/components/TurnOrderSidebar';
import { AspectBoard } from '@/src/components/AspectBoard';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  BOARD_SIZE,
  CarromBody,
  createInitialCarromBodies,
  findSafeStrikerX,
  PLAY_MAX,
  PLAY_MIN,
  POCKETS,
  RIM_WIDTH,
  stepCarromPhysics,
  STRIKER_RADIUS,
} from '@/src/game/carromPhysics';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawCanvasAvatar } from '@/src/utils/canvasAvatar';

interface CarromProps {
  setup?: MatchSetupConfig;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onlineRole?: {
    enabled: boolean;
    mySeat: number;
    memberAvatars?: Record<number, AvatarProfile>;
    sendAction: (action: unknown) => void;
    incomingAction: { seq: number; action: unknown } | null;
  };
}

interface TurnSnapshot {
  turn: 0 | 1;
  whiteScore: number;
  blackScore: number;
  queenOwner: 0 | 1 | null;
  queenPendingCover: boolean;
  phase: 'aim' | 'moving' | 'gameover';
  statusText: string;
}

export const CarromGame: React.FC<CarromProps> = ({
  setup,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
  onlineRole,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);
  const mode: 'bot' | 'couch' = !isOnline && setup && setup.botCount > 0 ? 'bot' : 'couch';

  const seatAvatars = useMemo<[AvatarProfile, AvatarProfile]>(() => {
    const a0 = (isOnline && onlineRole?.memberAvatars?.[0]) || getSeatAvatar(setup, 0);
    const a1 = (isOnline && onlineRole?.memberAvatars?.[1]) || getSeatAvatar(setup, 1);
    return [a0, a1];
  }, [isOnline, onlineRole?.memberAvatars, setup]);

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [hud, setHud] = useState<TurnSnapshot>({
    turn: 0,
    whiteScore: 0,
    blackScore: 0,
    queenOwner: null,
    queenPendingCover: false,
    phase: 'aim',
    statusText: 'Slide striker & pull back to flick',
  });
  const [sliderX, setSliderX] = useState<number>(BOARD_SIZE / 2);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bodiesRef = useRef<CarromBody[]>(createInitialCarromBodies());
  const hudRef = useRef<TurnSnapshot>(hud);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const avatarsRef = useRef(seatAvatars);
  const aimRef = useRef<{ active: boolean; pullX: number; pullY: number }>({
    active: false,
    pullX: 0,
    pullY: 0,
  });
  const pocketedThisTurnRef = useRef<string[]>([]);

  useEffect(() => {
    hudRef.current = hud;
  }, [hud]);

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);

  useEffect(() => {
    avatarsRef.current = seatAvatars;
  }, [seatAvatars]);

  const baselineY = (turn: 0 | 1) => (turn === 0 ? BOARD_SIZE - 96 : 96);

  const resetGame = useCallback(() => {
    bodiesRef.current = createInitialCarromBodies();
    aimRef.current = { active: false, pullX: 0, pullY: 0 };
    pocketedThisTurnRef.current = [];
    const fresh: TurnSnapshot = {
      turn: 0,
      whiteScore: 0,
      blackScore: 0,
      queenOwner: null,
      queenPendingCover: false,
      phase: 'aim',
      statusText: 'Slide striker & pull back to flick',
    };
    hudRef.current = fresh;
    setHud(fresh);
    setSliderX(BOARD_SIZE / 2);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, []);

  const fireShot = useCallback(
    (strikerX: number, vx: number, vy: number, fromRemote = false) => {
      const striker = bodiesRef.current.find((b) => b.kind === 'striker');
      if (!striker) return;
      striker.pocketed = false;
      striker.x = strikerX;
      striker.y = baselineY(hudRef.current.turn);
      striker.vx = vx;
      striker.vy = vy;
      pocketedThisTurnRef.current = [];
      aimRef.current.active = false;
      soundEngine.play('carromClack');

      setHud((prev) => ({
        ...prev,
        phase: 'moving',
        statusText: 'Coins in motion...',
      }));

      if (!fromRemote && isOnline && onlineRole) {
        onlineRole.sendAction({ type: 'carrom:shot', strikerX, vx, vy });
      }
    },
    [isOnline, onlineRole],
  );

  const lastActionSeqRef = useRef<number>(-1);

  useEffect(() => {
    if (!onlineRole?.incomingAction) return;
    if (onlineRole.incomingAction.seq === lastActionSeqRef.current) return;
    lastActionSeqRef.current = onlineRole.incomingAction.seq;
    const act = onlineRole.incomingAction.action as {
      type?: string;
      strikerX?: number;
      vx?: number;
      vy?: number;
    };
    if (
      act.type === 'carrom:shot' &&
      typeof act.strikerX === 'number' &&
      typeof act.vx === 'number' &&
      typeof act.vy === 'number'
    ) {
      fireShot(act.strikerX, act.vx, act.vy, true);
    }
  }, [onlineRole?.incomingAction, fireShot]);

  useEffect(() => {
    if (isOnline || mode !== 'bot' || shellStatus !== 'playing' || isCountingDown) return;
    if (hud.turn !== 1 || hud.phase !== 'aim') return;

    const timer = window.setTimeout(() => {
      const bodies = bodiesRef.current;
      const targets = bodies.filter((b) => !b.pocketed && (b.kind === 'black' || b.kind === 'queen'));
      const chosen =
        targets.sort((a, b) => a.y - b.y)[0] ||
        bodies.find((b) => !b.pocketed && b.kind !== 'striker');
      const sx = findSafeStrikerX(
        bodies,
        chosen ? Math.max(125, Math.min(BOARD_SIZE - 125, chosen.x + (Math.random() - 0.5) * 30)) : BOARD_SIZE / 2,
        baselineY(1),
        115,
        BOARD_SIZE - 115,
      );
      const tx = chosen ? chosen.x : BOARD_SIZE / 2;
      const ty = chosen ? chosen.y : BOARD_SIZE / 2;
      const dx = tx - sx;
      const dy = ty - baselineY(1);
      const len = Math.max(1, Math.hypot(dx, dy));
      const power = 680 + Math.random() * 240;
      fireShot(sx, (dx / len) * power, (dy / len) * power);
    }, 760);

    return () => window.clearTimeout(timer);
  }, [fireShot, hud.phase, hud.turn, isCountingDown, isOnline, mode, shellStatus]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const drawBoard = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      const [av0, av1] = avatarsRef.current;
      const t0 = getThemeForAvatar(av0, 0);
      const t1 = getThemeForAvatar(av1, 1);

      ctx.fillStyle = '#B88B5E';
      ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);

      ctx.fillStyle = '#F7EBD5';
      ctx.fillRect(PLAY_MIN, PLAY_MIN, PLAY_MAX - PLAY_MIN, PLAY_MAX - PLAY_MIN);

      const cx = BOARD_SIZE / 2;
      const cy = BOARD_SIZE / 2;
      ctx.strokeStyle = '#C9645B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#F28482';
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      const lines = [
        { y: 96, color: t1.solid },
        { y: BOARD_SIZE - 96, color: t0.solid },
      ];
      for (const l of lines) {
        ctx.strokeStyle = '#6E5A47';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(115, l.y - 12);
        ctx.lineTo(BOARD_SIZE - 115, l.y - 12);
        ctx.moveTo(115, l.y + 12);
        ctx.lineTo(BOARD_SIZE - 115, l.y + 12);
        ctx.stroke();

        for (const endX of [115, BOARD_SIZE - 115]) {
          ctx.fillStyle = l.color;
          ctx.beginPath();
          ctx.arc(endX, l.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#2B2825';
          ctx.stroke();
        }
      }

      for (const p of POCKETS) {
        ctx.fillStyle = '#2B2825';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 23, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const b of bodiesRef.current) {
        if (b.pocketed) continue;
        if (b.kind === 'striker') {
          const turnSeat = hudRef.current.turn;
          const strikerAv = avatarsRef.current[turnSeat];
          drawCanvasAvatar(ctx, {
            x: b.x,
            y: b.y,
            radius: b.radius * 0.96,
            avatar: strikerAv,
            seat: turnSeat,
            happy: aimRef.current.active || Math.hypot(b.vx, b.vy) > 40,
            nowMs,
          });
          continue;
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);

        if (b.kind === 'white') {
          ctx.fillStyle = '#FFFDF8';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#2B2825';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius * 0.52, 0, Math.PI * 2);
          ctx.strokeStyle = '#C9B99F';
          ctx.stroke();
        } else if (b.kind === 'black') {
          ctx.fillStyle = '#3C3733';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#1E1B18';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius * 0.52, 0, Math.PI * 2);
          ctx.strokeStyle = '#6E685F';
          ctx.stroke();
        } else if (b.kind === 'queen') {
          ctx.fillStyle = '#F28482';
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = '#2B2825';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = '#FCE8E6';
          ctx.fill();
        }
        ctx.restore();
      }

      const striker = bodiesRef.current.find((b) => b.kind === 'striker');
      if (aimRef.current.active && striker && !striker.pocketed) {
        const dx = striker.x - aimRef.current.pullX;
        const dy = striker.y - aimRef.current.pullY;
        const pullDist = Math.min(130, Math.hypot(dx, dy));
        if (pullDist > 8) {
          const nx = dx / Math.hypot(dx, dy);
          const ny = dy / Math.hypot(dx, dy);
          ctx.save();
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(striker.x, striker.y);
          ctx.lineTo(striker.x + nx * pullDist * 2.2, striker.y + ny * pullDist * 2.2);
          ctx.stroke();

          ctx.setLineDash([]);
          ctx.strokeStyle = '#F28482';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(striker.x, striker.y);
          ctx.lineTo(aimRef.current.pullX, aimRef.current.pullY);
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const resolveTurnEnd = () => {
      const pocketed = pocketedThisTurnRef.current;
      const cur = hudRef.current;
      const ownKind = cur.turn === 0 ? 'white' : 'black';
      const pocketedOwn = pocketed.filter((k) => k === ownKind).length;
      const pocketedOpp = pocketed.filter((k) => k === (cur.turn === 0 ? 'black' : 'white')).length;
      const pocketedQueen = pocketed.includes('queen');
      const strikerFoul = pocketed.includes('striker');

      let queenOwner = cur.queenOwner;
      let queenPendingCover = cur.queenPendingCover;

      if (strikerFoul) {
        const toReturn = bodiesRef.current.find((b) => b.pocketed && b.kind === ownKind);
        if (toReturn) {
          toReturn.pocketed = false;
          toReturn.x = BOARD_SIZE / 2;
          toReturn.y = BOARD_SIZE / 2;
        }
        if (queenPendingCover) {
          const q = bodiesRef.current.find((b) => b.kind === 'queen');
          if (q) {
            q.pocketed = false;
            q.x = BOARD_SIZE / 2;
            q.y = BOARD_SIZE / 2;
          }
          queenPendingCover = false;
        }
      } else {
        if (queenPendingCover) {
          if (pocketedOwn > 0) {
            queenOwner = cur.turn;
            queenPendingCover = false;
          } else {
            const q = bodiesRef.current.find((b) => b.kind === 'queen');
            if (q) {
              q.pocketed = false;
              q.x = BOARD_SIZE / 2;
              q.y = BOARD_SIZE / 2;
            }
            queenPendingCover = false;
          }
        } else if (pocketedQueen) {
          if (pocketedOwn > 0) {
            queenOwner = cur.turn;
          } else {
            queenPendingCover = true;
          }
        }
      }

      const whiteLeft = bodiesRef.current.filter((b) => b.kind === 'white' && !b.pocketed).length;
      const blackLeft = bodiesRef.current.filter((b) => b.kind === 'black' && !b.pocketed).length;
      const whiteScore = 9 - whiteLeft + (queenOwner === 0 ? 3 : 0);
      const blackScore = 9 - blackLeft + (queenOwner === 1 ? 3 : 0);

      if (whiteLeft === 0 || blackLeft === 0) {
        soundEngine.play('win');
        const nextHud: TurnSnapshot = {
          turn: cur.turn,
          whiteScore,
          blackScore,
          queenOwner,
          queenPendingCover: false,
          phase: 'gameover',
          statusText: 'Match finished!',
        };
        hudRef.current = nextHud;
        setHud(nextHud);
        window.setTimeout(() => setShellStatus('gameover'), 380);
        return;
      }

      const keepTurn = !strikerFoul && (pocketedOwn > 0 || pocketedQueen);
      const nextTurn: 0 | 1 = keepTurn ? cur.turn : cur.turn === 0 ? 1 : 0;

      const striker = bodiesRef.current.find((b) => b.kind === 'striker');
      if (striker) {
        striker.pocketed = false;
        striker.vx = 0;
        striker.vy = 0;
        striker.y = baselineY(nextTurn);
        striker.x = findSafeStrikerX(
          bodiesRef.current,
          BOARD_SIZE / 2,
          striker.y,
          115,
          BOARD_SIZE - 115,
        );
        setSliderX(striker.x);
      }

      const nextHud: TurnSnapshot = {
        turn: nextTurn,
        whiteScore,
        blackScore,
        queenOwner,
        queenPendingCover,
        phase: 'aim',
        statusText: strikerFoul
          ? 'Foul! Striker pocketed'
          : queenPendingCover
            ? 'Pocket your coin to cover the Queen!'
            : pocketedOpp > 0 && pocketedOwn === 0
              ? 'Next turn'
              : keepTurn
                ? 'Nice shot! Go again'
                : 'Your turn — slide & flick',
      };
      hudRef.current = nextHud;
      setHud(nextHud);
    };

    const tick = (now: number) => {
      const rawDt = (now - last) / 1000;
      last = now;

      if (shellRef.current === 'playing' && hudRef.current.phase === 'moving') {
        const res = stepCarromPhysics(bodiesRef.current, rawDt);
        if (res.clacks > 0) soundEngine.play('carromClack');
        if (res.pocketedThisStep.length > 0) {
          soundEngine.play('carromPocket');
          pocketedThisTurnRef.current.push(...res.pocketedThisStep);
        }
        if (res.allStopped) {
          resolveTurnEnd();
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawBoard(ctx, now);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const toBoardCoord = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * BOARD_SIZE,
      y: ((clientY - rect.top) / rect.height) * BOARD_SIZE,
    };
  };

  const canHumanInteract =
    shellStatus === 'playing' &&
    !isCountingDown &&
    hud.phase === 'aim' &&
    (mode === 'couch' || hud.turn === 0) &&
    (!isOnline || onlineRole?.mySeat === hud.turn);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canHumanInteract) return;
    const pt = toBoardCoord(e.clientX, e.clientY);
    const striker = bodiesRef.current.find((b) => b.kind === 'striker');
    if (!striker) return;
    if (Math.hypot(pt.x - striker.x, pt.y - striker.y) < 52) {
      e.currentTarget.setPointerCapture(e.pointerId);
      aimRef.current = { active: true, pullX: pt.x, pullY: pt.y };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!aimRef.current.active) return;
    const pt = toBoardCoord(e.clientX, e.clientY);
    aimRef.current.pullX = pt.x;
    aimRef.current.pullY = pt.y;
  };

  const handlePointerUp = () => {
    if (!aimRef.current.active) return;
    const striker = bodiesRef.current.find((b) => b.kind === 'striker');
    if (!striker) return;
    const dx = striker.x - aimRef.current.pullX;
    const dy = striker.y - aimRef.current.pullY;
    const dist = Math.hypot(dx, dy);
    aimRef.current.active = false;
    if (dist > 12) {
      const clamped = Math.min(130, dist);
      const speed = (clamped / 130) * 1250;
      fireShot(striker.x, (dx / dist) * speed, (dy / dist) * speed);
    }
  };

  const handleSliderChange = (val: number) => {
    if (!canHumanInteract) return;
    const safeX = findSafeStrikerX(
      bodiesRef.current,
      val,
      baselineY(hud.turn),
      115,
      BOARD_SIZE - 115,
    );
    const striker = bodiesRef.current.find((b) => b.kind === 'striker');
    if (striker) {
      striker.x = safeX;
      striker.y = baselineY(hud.turn);
    }
    setSliderX(safeX);
  };

  const activeTheme = getThemeForAvatar(seatAvatars[hud.turn], hud.turn);
  const winnerIdx = hud.whiteScore >= hud.blackScore ? 0 : 1;

  return (
    <GameShell
      title="Carrom"
      status={shellStatus}
      stageBg={activeTheme.soft}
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
        hud.whiteScore === hud.blackScore
          ? 'Tie Match!'
          : `${seatAvatars[winnerIdx].name} Wins Carrom!`
      }
      outcomeSubtitle="Clean strikes and pocket shots."
      stats={[
        { label: `${seatAvatars[0].name} (White)`, value: hud.whiteScore },
        { label: `${seatAvatars[1].name} (Black)`, value: hud.blackScore },
      ]}
    >
      <CountdownOverlay countLabel={countLabel} />

      <div className="w-full h-full max-w-5xl mx-auto px-3 pt-14 pb-4 flex flex-col lg:flex-row items-center justify-center gap-5 overflow-hidden">
        <div className="flex-1 w-full h-full min-w-0 min-h-0 flex flex-col items-center justify-center gap-2">
          <span className="shrink-0 px-3 py-1 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/20 text-xs font-semibold text-[#2B2825] shadow-xs">
            {hud.statusText}
          </span>

          {/* 60FPS Canvas Carrom Board with Avatar Striker */}
          <AspectBoard
            aspectRatio={1}
            maxWidth={580}
            className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md"
          >
            <canvas
              ref={canvasRef}
              width={BOARD_SIZE}
              height={BOARD_SIZE}
              data-testid="carrom-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ touchAction: 'none' }}
              className="w-full h-full block cursor-crosshair"
            />
          </AspectBoard>

          {/* Tactile Baseline Striker Position Slider */}
          <div className="shrink-0 w-full max-w-[440px] bg-[#FFFDF8] border border-[#2B2825]/20 rounded-2xl px-4 py-2 flex items-center gap-3 shadow-xs">
            <span className="text-xs font-semibold text-[#6E685F] whitespace-nowrap">
              Slide Striker
            </span>
            <input
              type="range"
              min={115 + STRIKER_RADIUS - RIM_WIDTH / 2}
              max={BOARD_SIZE - 115 - STRIKER_RADIUS + RIM_WIDTH / 2}
              value={sliderX}
              disabled={!canHumanInteract}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
              aria-label="Striker horizontal position"
              className="flex-1 accent-[#2B2825] h-3 cursor-pointer"
            />
          </div>
        </div>

        <TurnOrderSidebar
          players={[
            { seat: 0, avatar: seatAvatars[0], detail: `White: ${hud.whiteScore} pts` },
            { seat: 1, avatar: seatAvatars[1], isBot: seatAvatars[1].isBot, detail: `Black: ${hud.blackScore} pts` },
          ]}
          activeSeat={hud.turn}
          mySeat={isOnline ? onlineRole?.mySeat : undefined}
        />
      </div>
    </GameShell>
  );
};

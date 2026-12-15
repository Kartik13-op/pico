import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnOrderSidebar } from '@/src/components/TurnOrderSidebar';
import { AspectBoard } from '@/src/components/AspectBoard';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  createInitialPoolBalls,
  findSafeCueSpot,
  POCKET_R,
  POOL_H,
  POOL_POCKETS,
  POOL_RAIL,
  POOL_W,
  PoolBall,
  stepPoolPhysics,
} from '@/src/game/poolPhysics';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';

interface PoolProps {
  setup: MatchSetupConfig;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface PoolHud {
  turn: 0 | 1;
  phase: 'aim' | 'moving' | 'ballInHand' | 'gameover';
  groups: [null | 'solid' | 'stripe', null | 'solid' | 'stripe'];
  solidsLeft: number;
  stripesLeft: number;
  winner: 0 | 1 | null;
  statusText: string;
}

export const PoolGame: React.FC<PoolProps> = ({
  setup,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const isBotMatch = setup.botCount > 0;
  const seatAvatars = useMemo<[AvatarProfile, AvatarProfile]>(
    () => [getSeatAvatar(setup, 0), getSeatAvatar(setup, 1)],
    [setup],
  );

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [hud, setHud] = useState<PoolHud>({
    turn: 0,
    phase: 'aim',
    groups: [null, null],
    solidsLeft: 7,
    stripesLeft: 7,
    winner: null,
    statusText: 'Pull back from the cue ball to break',
  });
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<PoolBall[]>(createInitialPoolBalls());
  const hudRef = useRef<PoolHud>(hud);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const aimRef = useRef<{ active: boolean; pullX: number; pullY: number }>({
    active: false,
    pullX: 0,
    pullY: 0,
  });
  const pocketedTurnRef = useRef<number[]>([]);
  const firstHitTurnRef = useRef<number | null>(null);

  useEffect(() => {
    hudRef.current = hud;
  }, [hud]);

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);

  const resetGame = useCallback(() => {
    ballsRef.current = createInitialPoolBalls();
    aimRef.current = { active: false, pullX: 0, pullY: 0 };
    pocketedTurnRef.current = [];
    firstHitTurnRef.current = null;
    const fresh: PoolHud = {
      turn: 0,
      phase: 'aim',
      groups: [null, null],
      solidsLeft: 7,
      stripesLeft: 7,
      winner: null,
      statusText: 'Pull back from the cue ball to break',
    };
    hudRef.current = fresh;
    setHud(fresh);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, []);

  const fireCue = useCallback((vx: number, vy: number) => {
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (!cue || cue.pocketed) return;
    cue.vx = vx;
    cue.vy = vy;
    pocketedTurnRef.current = [];
    firstHitTurnRef.current = null;
    aimRef.current.active = false;
    soundEngine.play('carromClack');
    setHud((prev) => ({
      ...prev,
      phase: 'moving',
      statusText: 'Balls rolling...',
    }));
  }, []);

  useEffect(() => {
    if (!isBotMatch || shellStatus !== 'playing' || isCountingDown) return;
    if (hud.turn !== 1) return;

    if (hud.phase === 'ballInHand') {
      const timer = window.setTimeout(() => {
        const cue = ballsRef.current.find((b) => b.id === 0);
        if (cue) {
          const spot = findSafeCueSpot(ballsRef.current, POOL_RAIL + 220, POOL_H / 2);
          cue.pocketed = false;
          cue.x = spot.x;
          cue.y = spot.y;
          cue.vx = 0;
          cue.vy = 0;
        }
        setHud((prev) => ({ ...prev, phase: 'aim', statusText: 'Bot lining up shot...' }));
      }, 450);
      return () => window.clearTimeout(timer);
    }

    if (hud.phase === 'aim') {
      const timer = window.setTimeout(() => {
        const cue = ballsRef.current.find((b) => b.id === 0);
        if (!cue || cue.pocketed) return;
        const botGroup = hud.groups[1];
        const candidates = ballsRef.current.filter((b) => {
          if (b.pocketed || b.id === 0) return false;
          if (!botGroup) return b.group !== 'eight';
          const ownRemaining = ballsRef.current.some((x) => !x.pocketed && x.group === botGroup);
          return ownRemaining ? b.group === botGroup : b.group === 'eight';
        });
        const target =
          candidates.sort(
            (a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y),
          )[0] || ballsRef.current.find((b) => !b.pocketed && b.id !== 0);
        if (!target) return;
        const dx = target.x - cue.x;
        const dy = target.y - cue.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const power = 620 + Math.random() * 240;
        fireCue((dx / len) * power, (dy / len) * power);
      }, 760);
      return () => window.clearTimeout(timer);
    }
  }, [fireCue, hud.groups, hud.phase, hud.turn, isBotMatch, isCountingDown, shellStatus]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const resolveTurn = () => {
      const cur = hudRef.current;
      const pocketedIds = pocketedTurnRef.current;
      const cueScratch = pocketedIds.includes(0);
      const eightSunk = pocketedIds.includes(8);
      const curGroup = cur.groups[cur.turn];
      const oppTurn: 0 | 1 = cur.turn === 0 ? 1 : 0;

      let nextGroups: [null | 'solid' | 'stripe', null | 'solid' | 'stripe'] = [...cur.groups] as [
        null | 'solid' | 'stripe',
        null | 'solid' | 'stripe',
      ];

      const pocketedSolids = pocketedIds.filter((id) => id >= 1 && id <= 7);
      const pocketedStripes = pocketedIds.filter((id) => id >= 9 && id <= 15);
      if (!curGroup && !cueScratch) {
        if (pocketedSolids.length > 0 && pocketedStripes.length === 0) {
          nextGroups = cur.turn === 0 ? ['solid', 'stripe'] : ['stripe', 'solid'];
        } else if (pocketedStripes.length > 0 && pocketedSolids.length === 0) {
          nextGroups = cur.turn === 0 ? ['stripe', 'solid'] : ['solid', 'stripe'];
        }
      }

      const solidsLeft = ballsRef.current.filter((b) => !b.pocketed && b.group === 'solid').length;
      const stripesLeft = ballsRef.current.filter((b) => !b.pocketed && b.group === 'stripe').length;

      if (eightSunk) {
        const myGroup = nextGroups[cur.turn];
        const clearedMine =
          myGroup === 'solid'
            ? solidsLeft === 0
            : myGroup === 'stripe'
              ? stripesLeft === 0
              : false;
        const winner: 0 | 1 = clearedMine && !cueScratch ? cur.turn : oppTurn;
        soundEngine.play('win');
        const next: PoolHud = {
          turn: cur.turn,
          phase: 'gameover',
          groups: nextGroups,
          solidsLeft,
          stripesLeft,
          winner,
          statusText: clearedMine && !cueScratch ? '8-Ball sunk cleanly!' : 'Early 8-Ball foul!',
        };
        hudRef.current = next;
        setHud(next);
        window.setTimeout(() => setShellStatus('gameover'), 420);
        return;
      }

      const assignedNow = nextGroups[cur.turn];
      const pocketedOwn =
        assignedNow === 'solid'
          ? pocketedSolids.length
          : assignedNow === 'stripe'
            ? pocketedStripes.length
            : pocketedSolids.length + pocketedStripes.length;

      const keepTurn = !cueScratch && pocketedOwn > 0;
      const nextTurn: 0 | 1 = keepTurn ? cur.turn : oppTurn;

      if (cueScratch) {
        const cue = ballsRef.current.find((b) => b.id === 0);
        if (cue) {
          const spot = findSafeCueSpot(ballsRef.current, POOL_RAIL + 190, POOL_H / 2);
          cue.pocketed = false;
          cue.x = spot.x;
          cue.y = spot.y;
          cue.vx = 0;
          cue.vy = 0;
        }
      }

      const nextHud: PoolHud = {
        turn: nextTurn,
        phase: cueScratch ? 'ballInHand' : 'aim',
        groups: nextGroups,
        solidsLeft,
        stripesLeft,
        winner: null,
        statusText: cueScratch
          ? 'Scratch! Tap table to place cue ball'
          : keepTurn
            ? 'Nice shot! Shoot again'
            : 'Pull cue ball back to shoot',
      };
      hudRef.current = nextHud;
      setHud(nextHud);
    };

    const drawTable = (ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = '#9C724A';
      ctx.fillRect(0, 0, POOL_W, POOL_H);

      ctx.fillStyle = '#6CC49E';
      ctx.fillRect(POOL_RAIL, POOL_RAIL, POOL_W - POOL_RAIL * 2, POOL_H - POOL_RAIL * 2);

      ctx.strokeStyle = '#4B9B79';
      ctx.lineWidth = 4;
      ctx.strokeRect(
        POOL_RAIL + 2,
        POOL_RAIL + 2,
        POOL_W - POOL_RAIL * 2 - 4,
        POOL_H - POOL_RAIL * 2 - 4,
      );

      ctx.strokeStyle = '#FFFDF8';
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(POOL_RAIL + 190, POOL_RAIL + 6);
      ctx.lineTo(POOL_RAIL + 190, POOL_H - POOL_RAIL - 6);
      ctx.stroke();
      ctx.globalAlpha = 1;

      for (const p of POOL_POCKETS) {
        ctx.fillStyle = '#2B2825';
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6E5134';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      for (const b of ballsRef.current) {
        if (b.pocketed) continue;
        ctx.save();
        ctx.fillStyle = '#2B2825';
        ctx.globalAlpha = 0.2;
        ctx.beginPath();
        ctx.arc(b.x + 2, b.y + 3, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        if (b.group === 'stripe') {
          ctx.fillStyle = '#FFFDF8';
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = b.color;
          ctx.save();
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius - 1, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillRect(b.x - b.radius, b.y - b.radius * 0.48, b.radius * 2, b.radius * 0.96);
          ctx.restore();
        } else {
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();

        if (b.id > 0) {
          ctx.fillStyle = '#FFFDF8';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 5.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2B2825';
          ctx.font = 'bold 8px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(b.id), b.x, b.y + 0.5);
        } else {
          ctx.fillStyle = '#E6F0FC';
          ctx.beginPath();
          ctx.arc(b.x - 4, b.y - 4, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      const cue = ballsRef.current.find((b) => b.id === 0);
      if (aimRef.current.active && cue && !cue.pocketed) {
        const dx = cue.x - aimRef.current.pullX;
        const dy = cue.y - aimRef.current.pullY;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) {
          const nx = dx / dist;
          const ny = dy / dist;
          const powerRatio = Math.min(1, dist / 150);

          ctx.save();
          ctx.strokeStyle = '#FFFDF8';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(cue.x, cue.y);
          ctx.lineTo(cue.x + nx * (140 + powerRatio * 200), cue.y + ny * (140 + powerRatio * 200));
          ctx.stroke();

          ctx.setLineDash([]);
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#F7EBD5';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(cue.x - nx * (18 + powerRatio * 44), cue.y - ny * (18 + powerRatio * 44));
          ctx.lineTo(cue.x - nx * (170 + powerRatio * 44), cue.y - ny * (170 + powerRatio * 44));
          ctx.stroke();

          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const tick = (now: number) => {
      const rawDt = (now - last) / 1000;
      last = now;

      if (shellRef.current === 'playing' && hudRef.current.phase === 'moving') {
        const res = stepPoolPhysics(ballsRef.current, rawDt);
        if (res.firstHitId !== null && firstHitTurnRef.current === null) {
          firstHitTurnRef.current = res.firstHitId;
        }
        if (res.clacks > 0) soundEngine.play('carromClack');
        if (res.pocketedIds.length > 0) {
          soundEngine.play('carromPocket');
          pocketedTurnRef.current.push(...res.pocketedIds);
        }
        if (res.allStopped) {
          resolveTurn();
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawTable(ctx);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const toTableCoord = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * POOL_W,
      y: ((clientY - rect.top) / rect.height) * POOL_H,
    };
  };

  const canHumanInteract =
    shellStatus === 'playing' &&
    !isCountingDown &&
    (!isBotMatch || hud.turn === 0) &&
    hud.phase !== 'moving';

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canHumanInteract) return;
    const pt = toTableCoord(e.clientX, e.clientY);
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (!cue) return;

    if (hud.phase === 'ballInHand') {
      const spot = findSafeCueSpot(ballsRef.current, pt.x, pt.y);
      cue.pocketed = false;
      cue.x = spot.x;
      cue.y = spot.y;
      setHud((prev) => ({
        ...prev,
        phase: 'aim',
        statusText: 'Pull back from the cue ball to shoot',
      }));
      return;
    }

    if (hud.phase === 'aim' && Math.hypot(pt.x - cue.x, pt.y - cue.y) < 120) {
      e.currentTarget.setPointerCapture(e.pointerId);
      aimRef.current = { active: true, pullX: pt.x, pullY: pt.y };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!aimRef.current.active) return;
    const pt = toTableCoord(e.clientX, e.clientY);
    aimRef.current.pullX = pt.x;
    aimRef.current.pullY = pt.y;
  };

  const handlePointerUp = () => {
    if (!aimRef.current.active) return;
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (!cue) return;
    const dx = cue.x - aimRef.current.pullX;
    const dy = cue.y - aimRef.current.pullY;
    const dist = Math.hypot(dx, dy);
    aimRef.current.active = false;
    if (dist > 10) {
      const clamped = Math.min(150, dist);
      const speed = (clamped / 150) * 1120;
      fireCue((dx / dist) * speed, (dy / dist) * speed);
    }
  };

  const activeTheme = getThemeForAvatar(seatAvatars[hud.turn], hud.turn);
  const p1Detail = hud.groups[0] ? `${hud.groups[0]}s` : 'Open';
  const p2Detail = hud.groups[1] ? `${hud.groups[1]}s` : 'Open';

  return (
    <GameShell
      title="Cozy Pool"
      status={shellStatus}
      stageBg={activeTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={resetGame}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={hud.winner ?? 0}
      winnerAvatar={seatAvatars[hud.winner ?? 0]}
      outcomeTitle={`${seatAvatars[hud.winner ?? 0].name} Wins Pool!`}
      outcomeSubtitle={hud.statusText}
      stats={[
        { label: 'Solids Left', value: hud.solidsLeft },
        { label: 'Stripes Left', value: hud.stripesLeft },
      ]}
    >
      <CountdownOverlay countLabel={countLabel} />

      <div className="w-full h-full max-w-6xl mx-auto px-3 pt-14 pb-4 flex flex-col lg:flex-row items-center justify-center gap-5 overflow-hidden">
        <div className="flex flex-col items-center gap-2 flex-1 w-full h-full min-w-0 min-h-0">
          <span className="shrink-0 px-3.5 py-1 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/20 text-xs font-semibold text-[#2B2825] shadow-xs">
            {hud.statusText}
          </span>

          <AspectBoard
            aspectRatio={POOL_W / POOL_H}
            maxWidth={860}
            className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md"
          >
            <canvas
              ref={canvasRef}
              width={POOL_W}
              height={POOL_H}
              data-testid="pool-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ touchAction: 'none' }}
              className="w-full h-full block cursor-crosshair"
            />
          </AspectBoard>
        </div>

        <TurnOrderSidebar
          players={[
            { seat: 0, avatar: seatAvatars[0], detail: p1Detail },
            { seat: 1, avatar: seatAvatars[1], isBot: seatAvatars[1].isBot, detail: p2Detail },
          ]}
          activeSeat={hud.turn}
        />
      </div>
    </GameShell>
  );
};

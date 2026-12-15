import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { AspectBoard } from '@/src/components/AspectBoard';
import { soundEngine } from '@/src/audio/soundEngine';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawCanvasAvatar } from '@/src/utils/canvasAvatar';

interface ArcheryProps {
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

interface Arrow {
  active: boolean;
  owner: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const W = 960;
const H = 540;
const GRAVITY = 420;

export const ArcheryGame: React.FC<ArcheryProps> = ({
  setup,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
  onlineRole,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);
  const vsBot = !isOnline && (setup ? setup.humanCount === 1 : false);
  const seatAvatars = useMemo<[AvatarProfile, AvatarProfile]>(() => {
    const a0 = (isOnline && onlineRole?.memberAvatars?.[0]) || getSeatAvatar(setup, 0);
    const a1 = (isOnline && onlineRole?.memberAvatars?.[1]) || getSeatAvatar(setup, 1);
    return [a0, a1];
  }, [isOnline, onlineRole?.memberAvatars, setup]);

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [hud, setHud] = useState({
    p1Score: 0,
    p2Score: 0,
    round: 1,
    wind: 18,
  });
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<ShellStatus>(shellStatus);
  const countdownRef = useRef(isCountingDown);
  const avatarsRef = useRef(seatAvatars);

  const simRef = useRef({
    round: 1,
    maxRounds: 5,
    wind: 18,
    targetY: H * 0.48,
    targetDir: 1,
    p1Score: 0,
    p2Score: 0,
    p1Angle: -0.45,
    p2Angle: -Math.PI + 0.45,
    p1Power: 0,
    p2Power: 0,
    p1Charging: false,
    p2Charging: false,
    p1ShotDone: false,
    p2ShotDone: false,
    roundPauseTimer: 0,
    botWaitTimer: 1.0,
    arrows: [] as Arrow[],
    particles: Array.from({ length: 48 }, (): Particle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      color: '#F2C14E',
    })),
    p1Drag: { active: false, pointerId: -1, startX: 0, startY: 0, curX: 0, curY: 0 },
    p2Drag: { active: false, pointerId: -1, startX: 0, startY: 0, curX: 0, curY: 0 },
    keys: new Set<string>(),
  });

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);

  useEffect(() => {
    countdownRef.current = isCountingDown;
  }, [isCountingDown]);

  useEffect(() => {
    avatarsRef.current = seatAvatars;
  }, [seatAvatars]);

  const spawnParticles = (x: number, y: number, color: string, count = 12) => {
    const pool = simRef.current.particles;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i++) {
      if (!pool[i].active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 140;
        pool[i].active = true;
        pool[i].x = x;
        pool[i].y = y;
        pool[i].vx = Math.cos(ang) * spd;
        pool[i].vy = Math.sin(ang) * spd - 40;
        pool[i].life = 0.55;
        pool[i].color = color;
        spawned++;
      }
    }
  };

  const resetMatch = useCallback(() => {
    const s = simRef.current;
    s.round = 1;
    s.wind = Math.round((Math.random() - 0.5) * 90);
    s.targetY = H * 0.48;
    s.p1Score = 0;
    s.p2Score = 0;
    s.p1Angle = -0.45;
    s.p2Angle = -Math.PI + 0.45;
    s.p1Power = 0;
    s.p2Power = 0;
    s.p1Charging = false;
    s.p2Charging = false;
    s.p1ShotDone = false;
    s.p2ShotDone = false;
    s.roundPauseTimer = 0;
    s.botWaitTimer = 1.0;
    s.arrows = [];
    s.particles.forEach((p) => (p.active = false));
    setHud({ p1Score: 0, p2Score: 0, round: 1, wind: s.wind });
    setShellStatus('playing');
    setRoundSeed((prev) => prev + 1);
  }, []);

  const fireArrow = useCallback(
    (owner: 0 | 1, angle: number, power01: number, fromRemote = false) => {
      const s = simRef.current;
      if (owner === 0 && s.p1ShotDone) return;
      if (owner === 1 && s.p2ShotDone) return;

      const speed = 380 + Math.max(0.15, Math.min(1, power01)) * 540;
      const startX = owner === 0 ? 115 : W - 115;
      const startY = H - 110;

      s.arrows.push({
        active: true,
        owner,
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        stuck: false,
      });

      if (owner === 0) {
        s.p1ShotDone = true;
        s.p1Charging = false;
        s.p1Power = 0;
      } else {
        s.p2ShotDone = true;
        s.p2Charging = false;
        s.p2Power = 0;
      }

      soundEngine.play('arrowShoot');
      if (!fromRemote && isOnline && onlineRole) {
        onlineRole.sendAction({ type: 'archery:fire', owner, angle, power01 });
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
      owner?: 0 | 1;
      angle?: number;
      power01?: number;
    };
    if (
      act.type === 'archery:fire' &&
      (act.owner === 0 || act.owner === 1) &&
      typeof act.angle === 'number' &&
      typeof act.power01 === 'number'
    ) {
      fireArrow(act.owner, act.angle, act.power01, true);
    }
  }, [onlineRole?.incomingAction, fireArrow]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shellRef.current !== 'playing' || countdownRef.current) return;
      const s = simRef.current;
      const k = e.key.toLowerCase();
      s.keys.add(k);

      if (
        (e.code === 'ShiftLeft' || e.code === 'Space' || k === 'q') &&
        !s.p1ShotDone &&
        !s.p1Charging &&
        (!isOnline || onlineRole?.mySeat === 0)
      ) {
        e.preventDefault();
        s.p1Charging = true;
        soundEngine.play('bowDraw');
      }
      if (
        (e.code === 'ShiftRight' || k === 'r') &&
        !vsBot &&
        !s.p2ShotDone &&
        !s.p2Charging &&
        (!isOnline || onlineRole?.mySeat === 1)
      ) {
        e.preventDefault();
        s.p2Charging = true;
        soundEngine.play('bowDraw');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const s = simRef.current;
      const k = e.key.toLowerCase();
      s.keys.delete(k);

      if ((e.code === 'ShiftLeft' || e.code === 'Space' || k === 'q') && s.p1Charging) {
        fireArrow(0, s.p1Angle, s.p1Power);
      }
      if ((e.code === 'ShiftRight' || k === 'r') && s.p2Charging) {
        fireArrow(1, s.p2Angle, s.p2Power);
      }
    };

    const clearKeys = () => {
      simRef.current.keys.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
    };
  }, [fireArrow, isOnline, onlineRole?.mySeat, vsBot]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const s = simRef.current;

      if (shellRef.current === 'playing' && !countdownRef.current) {
        const targetSpeed = 52 + s.round * 12;
        s.targetY += s.targetDir * targetSpeed * dt;
        if (s.targetY < 130) {
          s.targetY = 130;
          s.targetDir = 1;
        } else if (s.targetY > H - 150) {
          s.targetY = H - 150;
          s.targetDir = -1;
        }

        if (s.keys.has('w')) s.p1Angle = Math.max(-1.35, s.p1Angle - 1.3 * dt);
        if (s.keys.has('s')) s.p1Angle = Math.min(0.15, s.p1Angle + 1.3 * dt);
        if (s.p1Charging) s.p1Power = Math.min(1, s.p1Power + 0.9 * dt);

        if (!vsBot) {
          if (s.keys.has('i')) s.p2Angle = Math.min(-Math.PI + 1.35, s.p2Angle + 1.3 * dt);
          if (s.keys.has('k')) s.p2Angle = Math.max(-Math.PI - 0.15, s.p2Angle - 1.3 * dt);
          if (s.p2Charging) s.p2Power = Math.min(1, s.p2Power + 0.9 * dt);
        } else if (!isOnline && !s.p2ShotDone) {
          s.botWaitTimer -= dt;
          if (s.botWaitTimer <= 0) {
            const dx = W / 2 - (W - 115);
            const dy = s.targetY - (H - 110);
            const baseAng = Math.atan2(dy - 115, dx);
            const jitter = (Math.random() - 0.5) * 0.18;
            fireArrow(1, baseAng + jitter, 0.65 + Math.random() * 0.22);
          }
        }

        const targetX = W / 2;
        for (const a of s.arrows) {
          if (!a.active || a.stuck) continue;
          a.vx += s.wind * dt;
          a.vy += GRAVITY * dt;
          a.x += a.vx * dt;
          a.y += a.vy * dt;

          if (Math.abs(a.x - targetX) < 16 && Math.abs(a.y - s.targetY) < 48) {
            a.stuck = true;
            const dist = Math.abs(a.y - s.targetY);
            const pts = dist < 13 ? 10 : dist < 28 ? 6 : 3;
            if (a.owner === 0) s.p1Score += pts;
            else s.p2Score += pts;
            soundEngine.play('arrowHit');
            const ownerTheme = getThemeForAvatar(avatarsRef.current[a.owner], a.owner);
            spawnParticles(a.x, a.y, ownerTheme.solid, 14);
            setHud({
              p1Score: s.p1Score,
              p2Score: s.p2Score,
              round: s.round,
              wind: s.wind,
            });
          } else if (a.y > H - 44 || a.x < -20 || a.x > W + 20) {
            a.stuck = true;
            a.y = Math.min(a.y, H - 44);
            soundEngine.play('click');
          }
        }

        for (const p of s.particles) {
          if (!p.active) continue;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 260 * dt;
          p.life -= dt;
          if (p.life <= 0) p.active = false;
        }

        const allSettled = s.arrows.every((a) => a.stuck);
        if (s.p1ShotDone && s.p2ShotDone && allSettled) {
          s.roundPauseTimer += dt;
          if (s.roundPauseTimer > 1.0) {
            s.roundPauseTimer = 0;
            if (s.round >= s.maxRounds) {
              soundEngine.play('win');
              setShellStatus('gameover');
            } else {
              s.round += 1;
              s.wind = Math.round((Math.random() - 0.5) * 110);
              s.p1ShotDone = false;
              s.p2ShotDone = false;
              s.botWaitTimer = 1.0;
              s.arrows = [];
              setHud({ p1Score: s.p1Score, p2Score: s.p2Score, round: s.round, wind: s.wind });
              setRoundSeed((prev) => prev + 1);
            }
          }
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        const t0 = getThemeForAvatar(avatarsRef.current[0], 0);
        const t1 = getThemeForAvatar(avatarsRef.current[1], 1);

        ctx.fillStyle = '#FAF7F2';
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = t0.soft;
        ctx.fillRect(0, 0, W * 0.34, H - 44);
        ctx.fillStyle = t1.soft;
        ctx.fillRect(W * 0.66, 0, W * 0.34, H - 44);

        ctx.fillStyle = '#B8DEC9';
        ctx.fillRect(0, H - 44, W, 44);
        ctx.fillStyle = '#2B2825';
        ctx.fillRect(0, H - 44, W, 3);

        const tx = W / 2;
        ctx.fillStyle = '#B88B5E';
        ctx.fillRect(tx - 5, s.targetY, 10, H - 44 - s.targetY);

        const rings = [
          { r: 46, color: '#FFFDF8' },
          { r: 30, color: '#6BA4E8' },
          { r: 15, color: '#F28482' },
        ];
        for (const ring of rings) {
          ctx.fillStyle = ring.color;
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(tx, s.targetY, 14, ring.r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        const drawArcher = (
          owner: 0 | 1,
          x: number,
          y: number,
          angle: number,
          power: number,
          charging: boolean,
        ) => {
          const av = avatarsRef.current[owner];
          const theme = getThemeForAvatar(av, owner);

          drawCanvasAvatar(ctx, {
            x,
            y: y + 8,
            radius: 22,
            avatar: av,
            seat: owner,
            happy: charging,
            lookAngle: angle,
            nowMs: now,
          });

          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(angle);
          ctx.strokeStyle = '#8C6239';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(16, 0, 26, -Math.PI * 0.42, Math.PI * 0.42);
          ctx.stroke();

          const pullOffset = charging ? power * 18 : 0;
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(22, -24);
          ctx.lineTo(18 - pullOffset, 0);
          ctx.lineTo(22, 24);
          ctx.stroke();

          if (charging) {
            ctx.strokeStyle = '#2B2825';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(18 - pullOffset, 0);
            ctx.lineTo(48 - pullOffset, 0);
            ctx.stroke();
          }
          ctx.restore();

          if (charging) {
            const speed = 380 + Math.max(0.15, power) * 540;
            ctx.fillStyle = theme.ink;
            for (let t = 0.06; t <= 0.3; t += 0.06) {
              const px = x + Math.cos(angle) * speed * t + 0.5 * s.wind * t * t;
              const py = y + Math.sin(angle) * speed * t + 0.5 * GRAVITY * t * t;
              ctx.beginPath();
              ctx.arc(px, py, 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        };

        const p1Aim = s.p1Drag.active
          ? Math.atan2(s.p1Drag.startY - s.p1Drag.curY, s.p1Drag.startX - s.p1Drag.curX)
          : s.p1Angle;
        const p1Pow = s.p1Drag.active
          ? Math.min(1, Math.hypot(s.p1Drag.startX - s.p1Drag.curX, s.p1Drag.startY - s.p1Drag.curY) / 110)
          : s.p1Power;

        drawArcher(0, 115, H - 110, p1Aim, p1Pow, s.p1Charging || s.p1Drag.active);

        const p2Aim = s.p2Drag.active
          ? Math.atan2(s.p2Drag.startY - s.p2Drag.curY, s.p2Drag.startX - s.p2Drag.curX)
          : s.p2Angle;
        const p2Pow = s.p2Drag.active
          ? Math.min(1, Math.hypot(s.p2Drag.startX - s.p2Drag.curX, s.p2Drag.startY - s.p2Drag.curY) / 110)
          : s.p2Power;

        drawArcher(1, W - 115, H - 110, p2Aim, p2Pow, s.p2Charging || s.p2Drag.active);

        for (const a of s.arrows) {
          if (!a.active) continue;
          const ang = Math.atan2(a.vy, a.vx);
          ctx.save();
          ctx.translate(a.x, a.y);
          ctx.rotate(ang);
          ctx.strokeStyle = '#2B2825';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-26, 0);
          ctx.lineTo(8, 0);
          ctx.stroke();
          ctx.fillStyle = getThemeForAvatar(avatarsRef.current[a.owner], a.owner).solid;
          ctx.beginPath();
          ctx.moveTo(-26, 0);
          ctx.lineTo(-34, -5);
          ctx.lineTo(-20, 0);
          ctx.lineTo(-34, 5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        for (const p of s.particles) {
          if (!p.active) continue;
          ctx.globalAlpha = Math.max(0, p.life / 0.55);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [fireArrow, isOnline, vsBot]);

  const toCanvas = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (shellStatus !== 'playing' || isCountingDown) return;
    const pt = toCanvas(e.clientX, e.clientY);
    const s = simRef.current;

    if (pt.x < W * 0.45 && !s.p1ShotDone && (!isOnline || onlineRole?.mySeat === 0)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      s.p1Drag = { active: true, pointerId: e.pointerId, startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y };
      soundEngine.play('bowDraw');
    } else if (
      pt.x > W * 0.55 &&
      !vsBot &&
      !s.p2ShotDone &&
      (!isOnline || onlineRole?.mySeat === 1)
    ) {
      e.currentTarget.setPointerCapture(e.pointerId);
      s.p2Drag = { active: true, pointerId: e.pointerId, startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y };
      soundEngine.play('bowDraw');
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvas(e.clientX, e.clientY);
    const s = simRef.current;
    if (s.p1Drag.active && s.p1Drag.pointerId === e.pointerId) {
      s.p1Drag.curX = pt.x;
      s.p1Drag.curY = pt.y;
    } else if (s.p2Drag.active && s.p2Drag.pointerId === e.pointerId) {
      s.p2Drag.curX = pt.x;
      s.p2Drag.curY = pt.y;
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (s.p1Drag.active && s.p1Drag.pointerId === e.pointerId) {
      const dx = s.p1Drag.startX - s.p1Drag.curX;
      const dy = s.p1Drag.startY - s.p1Drag.curY;
      const dist = Math.hypot(dx, dy);
      s.p1Drag.active = false;
      if (dist > 14) {
        fireArrow(0, Math.atan2(dy, dx), Math.min(1, dist / 110));
      }
    }
    if (s.p2Drag.active && s.p2Drag.pointerId === e.pointerId) {
      const dx = s.p2Drag.startX - s.p2Drag.curX;
      const dy = s.p2Drag.startY - s.p2Drag.curY;
      const dist = Math.hypot(dx, dy);
      s.p2Drag.active = false;
      if (dist > 14) {
        fireArrow(1, Math.atan2(dy, dx), Math.min(1, dist / 110));
      }
    }
  };

  const t0 = getThemeForAvatar(seatAvatars[0], 0);
  const t1 = getThemeForAvatar(seatAvatars[1], 1);
  const winnerIdx = hud.p1Score >= hud.p2Score ? 0 : 1;

  return (
    <GameShell
      title="Archery Duel"
      status={shellStatus}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={resetMatch}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerIdx}
      winnerAvatar={seatAvatars[winnerIdx]}
      outcomeTitle={
        hud.p1Score === hud.p2Score
          ? 'Draw Match!'
          : `${seatAvatars[winnerIdx].name} Wins Archery!`
      }
      outcomeSubtitle="Five rounds of breezy target precision."
      stats={[
        { label: `${seatAvatars[0].name} Score`, value: hud.p1Score },
        { label: `${seatAvatars[1].name} Score`, value: hud.p2Score },
      ]}
    >
      <CountdownOverlay countLabel={countLabel} />

      <div className="w-full h-full flex flex-col items-center justify-center p-2 pt-11 pb-3 gap-1.5">
        <div className="shrink-0 w-full max-w-[94vw] flex items-center justify-center gap-4 text-xs sm:text-sm font-semibold">
          <div
            className="px-3 py-1 rounded-xl border border-[#2B2825]/15 tabular-nums"
            style={{ backgroundColor: t0.soft, color: t0.ink }}
          >
            {seatAvatars[0].name}: {hud.p1Score}
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#6E685F] tabular-nums">
            <span>Round {hud.round}/5</span>
            <span aria-hidden="true">·</span>
            <span>
              Breeze {hud.wind === 0 ? 'Calm' : hud.wind > 0 ? `→ ${hud.wind}` : `← ${Math.abs(hud.wind)}`}
            </span>
          </div>
          <div
            className="px-3 py-1 rounded-xl border border-[#2B2825]/15 tabular-nums"
            style={{ backgroundColor: t1.soft, color: t1.ink }}
          >
            {seatAvatars[1].name}: {hud.p2Score}
          </div>
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md"
        >
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            data-testid="archery-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{ touchAction: 'none' }}
            className="w-full h-full block cursor-crosshair"
          />
        </AspectBoard>
      </div>
    </GameShell>
  );
};

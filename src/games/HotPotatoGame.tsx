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

interface HotPotatoProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface BombRunner {
  seat: number;
  active: boolean;
  isBot: boolean;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dashTimer: number;
  dashCd: number;
}

const W = 820;
const H = 540;
const MAX_SEATS = 7;

const SPAWNS = [
  { x: 140, y: H - 120 },
  { x: W - 140, y: 120 },
  { x: 140, y: 120 },
  { x: W - 140, y: H - 120 },
  { x: W / 2, y: 100 },
  { x: W / 2, y: H - 100 },
  { x: 110, y: H / 2 },
];

export const HotPotatoGame: React.FC<HotPotatoProps> = ({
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
  const memberSeatsKey = (onlineRole?.memberSeats || []).join(',');
  const botSeatsKey = (onlineRole?.botSeats || []).join(',');

  const seatConfig = useMemo(() => {
    if (isOnline && onlineRole) {
      const mSeats = memberSeatsKey ? memberSeatsKey.split(',').map(Number) : [0];
      const bSeats = botSeatsKey ? botSeatsKey.split(',').map(Number) : [];
      const botSet = new Set(bSeats);
      const activeSet = new Set([...mSeats, ...bSeats]);
      const count = Math.min(MAX_SEATS, Math.max(2, ...Array.from(activeSet).map((s) => s + 1)));
      const avatars = Array.from(
        { length: MAX_SEATS },
        (_, seat) => onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
      );
      return { count, activeSet, botSet, avatars };
    }
    const count = Math.min(4, Math.max(2, setup.humanCount + setup.botCount));
    const activeSet = new Set(Array.from({ length: count }, (_, i) => i));
    const botSet = new Set<number>();
    for (let seat = 0; seat < count; seat++) {
      const cfg = setup.seats?.[seat];
      if (cfg ? cfg.isBot : seat >= setup.humanCount) botSet.add(seat);
    }
    const avatars = Array.from({ length: MAX_SEATS }, (_, seat) => getSeatAvatar(setup, seat));
    return { count, activeSet, botSet, avatars };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botSeatsKey, isOnline, memberSeatsKey, setup]);

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [winnerSeat, setWinnerSeat] = useState(0);
  const [bombSeat, setBombSeat] = useState(0);
  const [fuseLeft, setFuseLeft] = useState(11);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runnersRef = useRef<BombRunner[]>([]);
  const bombHolderRef = useRef(0);
  const fuseRef = useRef(11);
  const passCooldownRef = useRef(0);
  const shellRef = useRef(shellStatus);
  shellRef.current = shellStatus;
  const countdownRef = useRef(isCountingDown);
  countdownRef.current = isCountingDown;
  const avatarsRef = useRef(seatConfig.avatars);
  avatarsRef.current = seatConfig.avatars;

  const keyInputsRef = useRef<Record<number, StickVec>>({});
  const joyInputsRef = useRef<Record<number, StickVec>>({});
  const remoteInputsRef = useRef<Record<number, StickVec>>({});
  const dashPendingRef = useRef<Record<number, boolean>>({});
  const lastSeqRef = useRef(-1);
  const timelineRef = useRef(
    new SnapshotTimeline<{ runners: BombRunner[]; bombHolder: number; fuse: number }>(),
  );
  const inputGateRef = useRef(new InputRateGate(34, 16));
  const predMyRef = useRef<{ x: number; y: number } | null>(null);

  const onlineSend = onlineRole?.sendAction;
  const onlineSub = onlineRole?.subscribeActions;
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;

  const initMatch = useCallback(() => {
    const activeList = Array.from(seatConfig.activeSet).sort((a, b) => a - b);
    runnersRef.current = Array.from({ length: MAX_SEATS }, (_, seat) => {
      const sp = SPAWNS[seat];
      const active = seatConfig.activeSet.has(seat);
      return {
        seat,
        active,
        isBot: seatConfig.botSet.has(seat),
        alive: active,
        x: sp.x,
        y: sp.y,
        vx: 0,
        vy: 0,
        dashTimer: 0,
        dashCd: 0,
      };
    });
    const firstHolder = activeList[Math.floor(Math.random() * activeList.length)] ?? 0;
    bombHolderRef.current = firstHolder;
    fuseRef.current = 11;
    passCooldownRef.current = 0.6;
    timelineRef.current.reset();
    inputGateRef.current.reset();
    predMyRef.current = null;
    setBombSeat(firstHolder);
    setFuseLeft(11);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [seatConfig.activeSet, seatConfig.botSet]);

  useEffect(() => {
    initMatch();
  }, [initMatch]);

  const triggerDash = useCallback(
    (seat: number) => {
      if (isOnline && onlineRole && seat !== onlineRole.mySeat) return;
      if (isOnline && !isHostSim && onlineSend) {
        onlineSend({ type: 'hp:input', seat, vec: joyInputsRef.current[seat] || { x: 0, y: 0 }, dash: true });
        return;
      }
      dashPendingRef.current[seat] = true;
    },
    [isHostSim, isOnline, onlineRole, onlineSend],
  );

  useEffect(() => {
    const down = new Set<string>();
    const recompute = () => {
      const p1x = (down.has('KeyD') ? 1 : 0) - (down.has('KeyA') ? 1 : 0);
      const p1y = (down.has('KeyS') ? 1 : 0) - (down.has('KeyW') ? 1 : 0);
      const p2x = (down.has('KeyH') ? 1 : 0) - (down.has('KeyF') ? 1 : 0);
      const p2y = (down.has('KeyG') ? 1 : 0) - (down.has('KeyT') ? 1 : 0);
      const p3x = (down.has('KeyL') ? 1 : 0) - (down.has('KeyJ') ? 1 : 0);
      const p3y = (down.has('KeyK') ? 1 : 0) - (down.has('KeyI') ? 1 : 0);
      const p4x = (down.has('ArrowRight') ? 1 : 0) - (down.has('ArrowLeft') ? 1 : 0);
      const p4y = (down.has('ArrowDown') ? 1 : 0) - (down.has('ArrowUp') ? 1 : 0);
      if (isOnline && onlineRole) {
        keyInputsRef.current[onlineRole.mySeat] =
          p1x || p1y ? { x: p1x, y: p1y } : p4x || p4y ? { x: p4x, y: p4y } : { x: 0, y: 0 };
      } else {
        keyInputsRef.current[0] = { x: p1x, y: p1y };
        keyInputsRef.current[1] = { x: p2x, y: p2y };
        keyInputsRef.current[2] = { x: p3x, y: p3y };
        keyInputsRef.current[3] = { x: p4x, y: p4y };
      }
    };
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      const first = !down.has(e.code);
      down.add(e.code);
      recompute();
      if (!first) return;
      if (isOnline && onlineRole) {
        if (e.code === 'KeyQ' || e.code === 'ControlRight' || e.code === 'Space') triggerDash(onlineRole.mySeat);
      } else {
        if (e.code === 'KeyQ') triggerDash(0);
        if (e.code === 'KeyR') triggerDash(1);
        if (e.code === 'KeyU') triggerDash(2);
        if (e.code === 'ControlRight') triggerDash(3);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      down.delete(e.code);
      recompute();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [isOnline, onlineRole, triggerDash]);

  // Client input stream is event/rate-gated inside the RAF loop

  const handleNet = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastSeqRef.current) return;
      lastSeqRef.current = seq;
      const act = rawAct as {
        type?: string;
        ht?: number;
        seat?: number;
        vec?: StickVec;
        dash?: boolean;
        runners?: BombRunner[];
        bombHolder?: number;
        fuse?: number;
        winnerSeat?: number;
      };
      if (act?.type === 'hp:input' && typeof act.seat === 'number' && isHostSim) {
        if (act.vec) remoteInputsRef.current[act.seat] = act.vec;
        if (act.dash) dashPendingRef.current[act.seat] = true;
      } else if (act?.type === 'hp:state' && !isHostSim) {
        if (Array.isArray(act.runners)) {
          timelineRef.current.push(act.ht ?? performance.now(), {
            runners: act.runners.map((r) => ({ ...r })),
            bombHolder: typeof act.bombHolder === 'number' ? act.bombHolder : bombHolderRef.current,
            fuse: typeof act.fuse === 'number' ? act.fuse : fuseRef.current,
          });
        }
        if (typeof act.bombHolder === 'number') {
          bombHolderRef.current = act.bombHolder;
          setBombSeat(act.bombHolder);
        }
        if (typeof act.fuse === 'number') {
          fuseRef.current = act.fuse;
          setFuseLeft(Math.ceil(act.fuse));
        }
      } else if (act?.type === 'hp:win' && !isHostSim) {
        if (typeof act.winnerSeat === 'number') setWinnerSeat(act.winnerSeat);
        soundEngine.play('win');
        setShellStatus('gameover');
      }
    },
    [isHostSim],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((inc) => {
      if (inc.gameId !== 'hotpotato') return;
      handleNet(inc.seq, inc.action);
    });
  }, [handleNet, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleNet(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleNet, isOnline, onlineRole?.incomingAction, onlineSub]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let syncAccum = 0;
    let hudAccum = 0;
    let specAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;

      if (isOnline && !isHostSim && onlineRole) {
        const mySeat = onlineRole.mySeat;
        const k = keyInputsRef.current[mySeat] || { x: 0, y: 0 };
        const j = joyInputsRef.current[mySeat] || { x: 0, y: 0 };
        const vec = Math.hypot(j.x, j.y) > 0.1 ? j : k;
        if (onlineSend && shellRef.current === 'playing' && inputGateRef.current.shouldSend(vec.x, vec.y, now)) {
          onlineSend({ type: 'hp:input', seat: mySeat, vec });
        }

        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha, extrapSec } = sampled;
          const prevMap = new Map(prev.runners.map((r) => [r.seat, r]));
          bombHolderRef.current = next.bombHolder;
          fuseRef.current = lerp(prev.fuse, next.fuse, alpha);

          runnersRef.current = next.runners.map((nr) => {
            const pr = prevMap.get(nr.seat) || nr;
            const authX = Math.max(36, Math.min(W - 36, lerp(pr.x, nr.x, alpha) + nr.vx * extrapSec * 0.65));
            const authY = Math.max(36, Math.min(H - 36, lerp(pr.y, nr.y, alpha) + nr.vy * extrapSec * 0.65));

            if (nr.seat === mySeat && nr.alive && shellRef.current === 'playing') {
              const pred = predMyRef.current;
              if (!pred) {
                predMyRef.current = { x: authX, y: authY };
                return { ...nr, x: authX, y: authY };
              }
              const mag = Math.hypot(vec.x, vec.y);
              if (mag > 0.05) {
                const isHolder = nr.seat === next.bombHolder;
                const speed = nr.dashTimer > 0 ? 440 : isHolder ? 258 : 228;
                pred.x = Math.max(36, Math.min(W - 36, pred.x + (vec.x / mag) * speed * dt));
                pred.y = Math.max(36, Math.min(H - 36, pred.y + (vec.y / mag) * speed * dt));
              }
              const rec = reconcilePredictedPos(pred.x, pred.y, authX, authY, dt, {
                teleportDist: 140,
                hardPullDist: 30,
                gentleRate: 5,
                firmRate: 14,
              });
              pred.x = rec.x;
              pred.y = rec.y;
              return { ...nr, x: pred.x, y: pred.y };
            }
            if (nr.seat === mySeat && !nr.alive) predMyRef.current = null;
            return { ...nr, x: authX, y: authY };
          });
        }
      }

      const runners = runnersRef.current;

      if (isHostSim && shellRef.current === 'playing' && !countdownRef.current) {
        passCooldownRef.current = Math.max(0, passCooldownRef.current - dt);
        fuseRef.current -= dt;
        hudAccum += dt;
        if (hudAccum >= 0.25) {
          hudAccum = 0;
          setFuseLeft(Math.max(0, Math.ceil(fuseRef.current)));
        }

        const holder = runners.find((r) => r.seat === bombHolderRef.current && r.alive);
        for (const r of runners) {
          if (!r.active || !r.alive) continue;
          if (r.dashCd > 0) r.dashCd = Math.max(0, r.dashCd - dt);
          if (r.dashTimer > 0) r.dashTimer = Math.max(0, r.dashTimer - dt);

          if (dashPendingRef.current[r.seat]) {
            dashPendingRef.current[r.seat] = false;
            if (r.dashCd <= 0) {
              r.dashTimer = 0.25;
              r.dashCd = 1.25;
              soundEngine.play('hop');
            }
          }

          let ix = 0;
          let iy = 0;
          if (r.isBot) {
            if (r.seat === bombHolderRef.current) {
              // Chase nearest survivor
              const targets = runners.filter((o) => o.active && o.alive && o.seat !== r.seat);
              if (targets.length > 0) {
                const nearest = targets.reduce((b, t) =>
                  Math.hypot(t.x - r.x, t.y - r.y) < Math.hypot(b.x - r.x, b.y - r.y) ? t : b,
                );
                const d = Math.max(1, Math.hypot(nearest.x - r.x, nearest.y - r.y));
                ix = (nearest.x - r.x) / d;
                iy = (nearest.y - r.y) / d;
                if (d < 130 && r.dashCd <= 0) dashPendingRef.current[r.seat] = true;
              }
            } else if (holder) {
              // Run away from holder + steer gently toward center
              const dx = r.x - holder.x;
              const dy = r.y - holder.y;
              const d = Math.max(1, Math.hypot(dx, dy));
              ix = dx / d + (W / 2 - r.x) * 0.0025;
              iy = dy / d + (H / 2 - r.y) * 0.0025;
            }
          } else {
            const k = keyInputsRef.current[r.seat] || { x: 0, y: 0 };
            const j = joyInputsRef.current[r.seat] || { x: 0, y: 0 };
            const rem = remoteInputsRef.current[r.seat] || { x: 0, y: 0 };
            const v = Math.hypot(j.x, j.y) > 0.1 ? j : Math.hypot(k.x, k.y) > 0.1 ? k : rem;
            ix = v.x;
            iy = v.y;
          }

          const mag = Math.hypot(ix, iy);
          if (mag > 0.05) {
            const isHolder = r.seat === bombHolderRef.current;
            const speed = (r.dashTimer > 0 ? 440 : isHolder ? 258 : 228);
            r.vx = (ix / mag) * speed;
            r.vy = (iy / mag) * speed;
          } else {
            r.vx *= 0.82;
            r.vy *= 0.82;
          }

          r.x = Math.max(36, Math.min(W - 36, r.x + r.vx * dt));
          r.y = Math.max(36, Math.min(H - 36, r.y + r.vy * dt));
        }

        // Bomb Pass collision
        if (holder && passCooldownRef.current <= 0) {
          for (const other of runners) {
            if (!other.active || !other.alive || other.seat === holder.seat) continue;
            if (Math.hypot(holder.x - other.x, holder.y - other.y) < 42) {
              bombHolderRef.current = other.seat;
              setBombSeat(other.seat);
              passCooldownRef.current = 0.55;
              soundEngine.play('bump');
              break;
            }
          }
        }

        // Bomb Explodes
        if (fuseRef.current <= 0) {
          const doomed = runners.find((r) => r.seat === bombHolderRef.current && r.alive);
          if (doomed) doomed.alive = false;
          soundEngine.play('capture');

          const survivors = runners.filter((r) => r.active && r.alive);
          if (survivors.length <= 1) {
            const champ = survivors[0]?.seat ?? 0;
            setWinnerSeat(champ);
            soundEngine.play('win');
            if (isOnline && onlineSend) onlineSend({ type: 'hp:win', winnerSeat: champ });
            window.setTimeout(() => setShellStatus('gameover'), 420);
          } else {
            const nextHolder = survivors[Math.floor(Math.random() * survivors.length)].seat;
            bombHolderRef.current = nextHolder;
            setBombSeat(nextHolder);
            fuseRef.current = 9.5;
            setFuseLeft(10);
            passCooldownRef.current = 0.7;
          }
        }

        if (isOnline && onlineSend) {
          syncAccum += dt;
          if (syncAccum >= 0.036) {
            syncAccum = 0;
            onlineSend({
              type: 'hp:state',
              ht: Math.round(now),
              runners: runners.filter((r) => r.active),
              bombHolder: bombHolderRef.current,
              fuse: fuseRef.current,
            });
          }
          specAccum += dt;
          if (onlineSendSnap && specAccum >= 0.45) {
            specAccum = 0;
            onlineSendSnap({
              title: 'Bomb Pass',
              summary: `${avatarsRef.current[bombHolderRef.current]?.name || 'Someone'} holds the bomb (${Math.ceil(fuseRef.current)}s)`,
              entries: runners
                .filter((r) => r.active)
                .map((r) => ({
                  seat: r.seat,
                  name: avatarsRef.current[r.seat]?.name || `P${r.seat + 1}`,
                  scoreLabel: r.seat === bombHolderRef.current ? 'Has Bomb!' : r.alive ? 'Safe' : 'Boom',
                  eliminated: !r.alive,
                })),
            });
          }
        }
      }

      // Render Canvas
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FEF0E6';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, W - 8, H - 8);

        // Center rug circle
        ctx.fillStyle = '#FFFDF8';
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 165, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F5A278';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 8]);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const r of runners) {
          if (!r.active || !r.alive) continue;
          const isHolder = r.seat === bombHolderRef.current;
          if (isHolder) {
            const pulse = 32 + Math.sin(now * 0.02) * 5;
            ctx.fillStyle = fuseRef.current < 3.5 ? 'rgba(242, 132, 130, 0.48)' : 'rgba(242, 193, 78, 0.42)';
            ctx.beginPath();
            ctx.arc(r.x, r.y, pulse, 0, Math.PI * 2);
            ctx.fill();
          }

          drawCanvasAvatar(ctx, {
            x: r.x,
            y: r.y,
            radius: 21,
            avatar: avatarsRef.current[r.seat],
            seat: r.seat,
            happy: !isHolder,
            nowMs: now,
          });

          if (isHolder) {
            // Sizzling Bomb above holder
            ctx.fillStyle = '#3C3733';
            ctx.strokeStyle = '#2B2825';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(r.x + 15, r.y - 18, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#F2C14E';
            ctx.beginPath();
            ctx.arc(r.x + 21, r.y - 27, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isHostSim, isOnline, onlineRole, onlineSend, onlineSendSnap]);

  const cornerPositions: Array<'bottom-left' | 'top-right' | 'top-left' | 'bottom-right'> = [
    'bottom-left',
    'top-right',
    'top-left',
    'bottom-right',
  ];
  const activeIndices = useMemo(() => Array.from(seatConfig.activeSet).sort((a, b) => a - b), [seatConfig.activeSet]);
  const holderTheme = getThemeForAvatar(seatConfig.avatars[bombSeat], bombSeat);

  return (
    <GameShell
      title="Bomb Pass"
      status={shellStatus}
      stageBg="#FAF7F2"
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline && !isHostSim ? onExit() : initMatch())}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat}
      winnerAvatar={seatConfig.avatars[winnerSeat]}
      outcomeTitle={`${seatConfig.avatars[winnerSeat]?.name || 'Buddy'} Survived the Fuse!`}
      outcomeSubtitle="Quick passes and clean dashes won the arena."
      stats={activeIndices.map((seat) => ({
        label: seatConfig.avatars[seat].name,
        value: seat === winnerSeat ? 'Winner!' : 'Boom',
      }))}
    >
      <SplitscreenBackdrop activeCount={seatConfig.count} avatars={seatConfig.avatars} />
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      {(isOnline || setup.inputMode === 'touch') &&
        (isOnline && onlineRole
          ? [onlineRole.mySeat]
          : activeIndices.filter((s) => !seatConfig.botSet.has(s))
        ).map((seat) => (
          <CornerTouchPad
            key={seat}
            seat={seat}
            avatar={seatConfig.avatars[seat]}
            position={isOnline ? 'bottom-left' : cornerPositions[seat % 4]}
            label={seatConfig.avatars[seat].name}
            actionLabel="Dash"
            onVectorChange={(v) => {
              joyInputsRef.current[seat] = v;
            }}
            onActionPress={() => triggerDash(seat)}
            hideKeysHint={setup.inputMode === 'touch'}
          />
        ))}

      <div className="relative z-10 w-full h-full min-h-0 flex flex-col items-center justify-center px-3 pt-14 pb-6 gap-2">
        <div
          style={{ backgroundColor: holderTheme.soft }}
          className="shrink-0 px-4 py-1.5 rounded-xl border-2 border-[#2B2825] text-xs font-bold flex items-center gap-3"
        >
          <span>Bomb Holder: {seatConfig.avatars[bombSeat]?.name}</span>
          <span className="font-mono text-sm">{fuseLeft}s</span>
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md bg-[#FEF0E6]"
        >
          <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block" />
        </AspectBoard>
      </div>
    </GameShell>
  );
};

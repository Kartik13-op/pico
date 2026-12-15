import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { AspectBoard } from '@/src/components/AspectBoard';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import { MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { drawCanvasAvatar } from '@/src/utils/canvasAvatar';
import {
  SnapshotTimeline,
  lerp,
  reconcilePredictedPos,
} from '@/src/utils/netSmoothing';
import { PartyOnlineRole } from '@/src/games/TankMazeGame';

interface RedLightProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface LaneRunner {
  seat: number;
  active: boolean;
  isBot: boolean;
  x: number;
  caughtFlash: number;
}

type LightState = 'green' | 'yellow' | 'red';

const W = 840;
const H = 500;
const START_X = 76;
const FINISH_X = 774;
const MAX_SEATS = 7;

export const RedLightGame: React.FC<RedLightProps> = ({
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
    const count = Math.min(4, Math.max(1, setup.humanCount + setup.botCount));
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
  const [light, setLight] = useState<LightState>('green');
  const [winnerSeat, setWinnerSeat] = useState(0);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runnersRef = useRef<LaneRunner[]>([]);
  const lightRef = useRef<LightState>('green');
  const lightTimerRef = useRef(2.2);
  const holdingRef = useRef<Record<number, boolean>>({});
  const botHoldingRef = useRef<Record<number, boolean>>({});
  const shellRef = useRef(shellStatus);
  shellRef.current = shellStatus;
  const countdownRef = useRef(isCountingDown);
  countdownRef.current = isCountingDown;
  const avatarsRef = useRef(seatConfig.avatars);
  avatarsRef.current = seatConfig.avatars;
  const lastSeqRef = useRef(-1);
  const timelineRef = useRef(
    new SnapshotTimeline<{ runners: LaneRunner[]; light: LightState }>(),
  );
  const predMyXRef = useRef<number | null>(null);

  const onlineSend = onlineRole?.sendAction;
  const onlineSub = onlineRole?.subscribeActions;
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;

  const initMatch = useCallback(() => {
    runnersRef.current = Array.from({ length: MAX_SEATS }, (_, seat) => ({
      seat,
      active: seatConfig.activeSet.has(seat),
      isBot: seatConfig.botSet.has(seat),
      x: START_X,
      caughtFlash: 0,
    }));
    lightRef.current = 'green';
    lightTimerRef.current = 2.0 + Math.random() * 1.4;
    holdingRef.current = {};
    timelineRef.current.reset();
    predMyXRef.current = null;
    setLight('green');
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [seatConfig.activeSet, seatConfig.botSet]);

  useEffect(() => {
    initMatch();
  }, [initMatch]);

  const setHold = useCallback(
    (seat: number, held: boolean) => {
      if (holdingRef.current[seat] === held) return;
      holdingRef.current[seat] = held;
      if (isOnline && !isHostSim && onlineSend && onlineRole && seat === onlineRole.mySeat) {
        onlineSend({ type: 'rl:hold', seat, held });
      }
    },
    [isHostSim, isOnline, onlineRole, onlineSend],
  );

  useEffect(() => {
    const mapKeyToSeat = (code: string): number | null => {
      if (isOnline && onlineRole) {
        if (['KeyQ', 'KeyW', 'KeyD', 'Space', 'ArrowUp', 'ArrowRight', 'ControlRight'].includes(code)) {
          return onlineRole.mySeat;
        }
        return null;
      }
      if (code === 'KeyQ' || code === 'KeyW' || code === 'KeyD') return 0;
      if (code === 'KeyR' || code === 'KeyT' || code === 'KeyH') return 1;
      if (code === 'KeyU' || code === 'KeyI' || code === 'KeyL') return 2;
      if (code === 'ControlRight' || code === 'ArrowUp' || code === 'ArrowRight') return 3;
      return null;
    };

    const downKeys = new Set<string>();
    const recomputeSeats = () => {
      const counts: Record<number, boolean> = {};
      for (const code of downKeys) {
        const s = mapKeyToSeat(code);
        if (s !== null) counts[s] = true;
      }
      for (let s = 0; s < MAX_SEATS; s++) {
        if (seatConfig.activeSet.has(s) && !seatConfig.botSet.has(s)) {
          setHold(s, Boolean(counts[s]));
        }
      }
    };

    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      downKeys.add(e.code);
      recomputeSeats();
    };
    const onUp = (e: KeyboardEvent) => {
      downKeys.delete(e.code);
      recomputeSeats();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [isOnline, onlineRole, seatConfig.activeSet, seatConfig.botSet, setHold]);

  const handleNet = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastSeqRef.current) return;
      lastSeqRef.current = seq;
      const act = rawAct as {
        type?: string;
        ht?: number;
        seat?: number;
        held?: boolean;
        runners?: LaneRunner[];
        light?: LightState;
        winnerSeat?: number;
      };
      if (act?.type === 'rl:hold' && typeof act.seat === 'number' && isHostSim) {
        holdingRef.current[act.seat] = Boolean(act.held);
      } else if (act?.type === 'rl:state' && !isHostSim) {
        if (Array.isArray(act.runners)) {
          timelineRef.current.push(act.ht ?? performance.now(), {
            runners: act.runners.map((r) => ({ ...r })),
            light: act.light || lightRef.current,
          });
        }
        if (act.light) {
          lightRef.current = act.light;
          setLight(act.light);
        }
      } else if (act?.type === 'rl:win' && !isHostSim) {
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
      if (inc.gameId !== 'redlight') return;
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
    let specAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;

      if (isOnline && !isHostSim && onlineRole) {
        const mySeat = onlineRole.mySeat;
        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha } = sampled;
          const prevMap = new Map(prev.runners.map((r) => [r.seat, r]));
          runnersRef.current = next.runners.map((nr) => {
            const pr = prevMap.get(nr.seat) || nr;
            const authX = Math.max(START_X, Math.min(FINISH_X, lerp(pr.x, nr.x, alpha)));
            if (nr.seat === mySeat && shellRef.current === 'playing') {
              if (predMyXRef.current === null || (nr.caughtFlash > 0 && pr.caughtFlash <= 0)) {
                predMyXRef.current = authX;
                return { ...nr, x: authX };
              }
              const sprinting = Boolean(holdingRef.current[mySeat]) && next.light !== 'red';
              const nextPred = Math.min(FINISH_X, predMyXRef.current + (sprinting ? 185 * dt : 0));
              const rec = reconcilePredictedPos(nextPred, 0, authX, 0, dt, {
                teleportDist: 75,
                hardPullDist: 22,
                gentleRate: 5.5,
                firmRate: 16,
              });
              predMyXRef.current = rec.x;
              return { ...nr, x: rec.x };
            }
            return { ...nr, x: authX };
          });
        }
      }

      const runners = runnersRef.current;

      if (isHostSim && shellRef.current === 'playing' && !countdownRef.current) {
        lightTimerRef.current -= dt;
        if (lightTimerRef.current <= 0) {
          if (lightRef.current === 'green') {
            lightRef.current = 'yellow';
            lightTimerRef.current = 0.55;
            soundEngine.play('click');
          } else if (lightRef.current === 'yellow') {
            lightRef.current = 'red';
            lightTimerRef.current = 1.2 + Math.random() * 1.1;
            soundEngine.play('bump');
          } else {
            lightRef.current = 'green';
            lightTimerRef.current = 1.4 + Math.random() * 1.6;
            soundEngine.play('pop');
          }
          setLight(lightRef.current);
        }

        for (const r of runners) {
          if (!r.active) continue;
          if (r.caughtFlash > 0) r.caughtFlash = Math.max(0, r.caughtFlash - dt);

          if (r.isBot) {
            if (lightRef.current === 'green') botHoldingRef.current[r.seat] = true;
            else if (lightRef.current === 'yellow') {
              if (Math.random() < 0.08) botHoldingRef.current[r.seat] = false;
            } else {
              if (Math.random() < 0.25) botHoldingRef.current[r.seat] = false;
            }
          }

          const sprinting = r.isBot ? Boolean(botHoldingRef.current[r.seat]) : Boolean(holdingRef.current[r.seat]);
          if (sprinting) {
            if (lightRef.current === 'red') {
              if (r.caughtFlash <= 0) {
                r.x = Math.max(START_X, r.x - 90);
                r.caughtFlash = 0.65;
                soundEngine.play('splash');
              }
            } else {
              r.x += 185 * dt;
            }
          }

          if (r.x >= FINISH_X) {
            r.x = FINISH_X;
            setWinnerSeat(r.seat);
            soundEngine.play('win');
            if (isOnline && onlineSend) onlineSend({ type: 'rl:win', winnerSeat: r.seat });
            setShellStatus('gameover');
            break;
          }
        }

        if (isOnline && onlineSend) {
          syncAccum += dt;
          if (syncAccum >= 0.036) {
            syncAccum = 0;
            onlineSend({
              type: 'rl:state',
              ht: Math.round(now),
              runners: runners.filter((r) => r.active),
              light: lightRef.current,
            });
          }
          specAccum += dt;
          if (onlineSendSnap && specAccum >= 0.45) {
            specAccum = 0;
            onlineSendSnap({
              title: 'Cozy Freeze',
              summary: `Light: ${lightRef.current.toUpperCase()}`,
              entries: runners
                .filter((r) => r.active)
                .map((r) => ({
                  seat: r.seat,
                  name: avatarsRef.current[r.seat]?.name || `P${r.seat + 1}`,
                  scoreLabel: `${Math.round(((r.x - START_X) / (FINISH_X - START_X)) * 100)}%`,
                })),
            });
          }
        }
      }

      // Draw Canvas Track
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = lightRef.current === 'red' ? '#FCE8E6' : lightRef.current === 'yellow' ? '#FDF5DC' : '#E5F7EE';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, W - 8, H - 8);

        // Finish Ribbon
        for (let row = 0; row < 20; row++) {
          ctx.fillStyle = row % 2 === 0 ? '#2B2825' : '#FFFDF8';
          ctx.fillRect(FINISH_X, 12 + row * 24, 14, 24);
        }

        const activeRunners = runners.filter((r) => r.active);
        const laneH = (H - 40) / Math.max(1, activeRunners.length);

        activeRunners.forEach((r, idx) => {
          const ly = 24 + idx * laneH + laneH / 2;
          const theme = getThemeForAvatar(avatarsRef.current[r.seat], r.seat);
          ctx.strokeStyle = theme.solid;
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(START_X, ly);
          ctx.lineTo(FINISH_X, ly);
          ctx.stroke();
          ctx.globalAlpha = 1;

          drawCanvasAvatar(ctx, {
            x: r.x,
            y: ly,
            radius: Math.min(20, laneH * 0.36),
            avatar: avatarsRef.current[r.seat],
            seat: r.seat,
            happy: r.caughtFlash <= 0,
            nowMs: now,
          });
        });
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isHostSim, isOnline, onlineRole, onlineSend, onlineSendSnap]);

  const activeHumanSeats = useMemo(() => {
    if (isOnline && onlineRole) return [onlineRole.mySeat];
    return Array.from(seatConfig.activeSet).filter((s) => !seatConfig.botSet.has(s)).sort((a, b) => a - b);
  }, [isOnline, onlineRole, seatConfig.activeSet, seatConfig.botSet]);

  return (
    <GameShell
      title="Cozy Freeze"
      status={shellStatus}
      stageBg={light === 'red' ? '#FCE8E6' : light === 'yellow' ? '#FDF5DC' : '#E5F7EE'}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline && !isHostSim ? onExit() : initMatch())}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat}
      winnerAvatar={seatConfig.avatars[winnerSeat]}
      outcomeTitle={`${seatConfig.avatars[winnerSeat]?.name || 'Buddy'} Crossed the Finish!`}
      outcomeSubtitle="Sharp stops and fearless dashes!"
      stats={Array.from(seatConfig.activeSet).map((seat) => ({
        label: seatConfig.avatars[seat].name,
        value: seat === winnerSeat ? '1st!' : 'Raced',
      }))}
    >
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="w-full h-full min-h-0 max-w-5xl mx-auto px-3 pt-14 pb-6 flex flex-col items-center justify-center gap-3">
        {/* Lantern Indicator */}
        <div
          className={`shrink-0 px-6 py-2 rounded-2xl border-2 border-[#2B2825] font-display font-bold text-lg shadow-xs ${
            light === 'green'
              ? 'bg-[#6CC49E] text-[#2B2825]'
              : light === 'yellow'
                ? 'bg-[#F2C14E] text-[#2B2825]'
                : 'bg-[#F28482] text-[#2B2825]'
          }`}
        >
          {light === 'green' ? 'GREEN LIGHT — SPRINT!' : light === 'yellow' ? 'WATCH OUT...' : 'RED LIGHT — FREEZE!'}
        </div>

        <AspectBoard
          aspectRatio={W / H}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md"
        >
          <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block" />
        </AspectBoard>

        {/* Hold-to-Sprint Tap Pads for Touch & Mouse */}
        <div className="shrink-0 flex flex-wrap justify-center gap-2.5">
          {activeHumanSeats.map((seat) => {
            const av = seatConfig.avatars[seat];
            const theme = getThemeForAvatar(av, seat);
            return (
              <button
                key={seat}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setHold(seat, true);
                }}
                onPointerUp={() => setHold(seat, false)}
                onPointerLeave={() => setHold(seat, false)}
                onPointerCancel={() => setHold(seat, false)}
                style={{ backgroundColor: theme.solid, touchAction: 'none' }}
                className="min-h-[52px] px-5 py-2.5 rounded-2xl border-2 border-[#2B2825] font-display font-bold text-sm flex items-center gap-2 shadow-sm active:scale-95 cursor-pointer select-none"
              >
                <PicoBuddySvg seat={seat} avatar={av} size={28} happy />
                <span>Hold to Run ({av.name})</span>
              </button>
            );
          })}
        </div>
      </div>
    </GameShell>
  );
};

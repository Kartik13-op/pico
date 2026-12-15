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

interface SumoProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface SumoPlayer {
  seat: number;
  team: number;
  active: boolean;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  dashCd: number;
  dashTimer: number;
  botThinkTimer: number;
  botWanderAngle: number;
  scaleX: number;
  scaleY: number;
  wins: number;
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

const SIZE = 640;
const CX = SIZE / 2;
const CY = SIZE / 2;
const TARGET_WINS = 3;

export const SumoBumpGame: React.FC<SumoProps> = ({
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
  const [scores, setScores] = useState<number[]>([0, 0, 0, 0]);
  const [roundNum, setRoundNum] = useState<number>(1);
  const [roundSeed, setRoundSeed] = useState<number>(0);
  const [winnerSeat, setWinnerSeat] = useState<number>(0);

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
    ringRadius: 265,
    hitstop: 0,
    roundResetTimer: 0,
    round: 1,
    players: [] as SumoPlayer[],
    particles: Array.from({ length: 64 }, (): Particle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      color: '#FFFFFF',
    })),
  });
  const timelineRef = useRef(
    new SnapshotTimeline<{ players: SumoPlayer[]; ringRadius: number; round: number }>(),
  );
  const inputGateRef = useRef(new InputRateGate(34, 16));
  const predMyRef = useRef<{ x: number; y: number; vx: number; vy: number; round: number } | null>(null);

  useEffect(() => {
    shellRef.current = shellStatus;
  }, [shellStatus]);

  useEffect(() => {
    countdownRef.current = isCountingDown;
  }, [isCountingDown]);

  useEffect(() => {
    avatarsRef.current = seatConfig.avatars;
  }, [seatConfig.avatars]);

  const spawnRound = useCallback(
    (resetWins: boolean) => {
      const s = simRef.current;
      s.ringRadius = 265;
      s.hitstop = 0;
      s.roundResetTimer = 0;
      if (resetWins) {
        s.round = 1;
        setRoundNum(1);
      }
      timelineRef.current.reset();
      inputGateRef.current.reset();
      predMyRef.current = null;
      setRoundSeed((prev) => prev + 1);

      const spawnOffsets = [
        { x: -125, y: 125 },
        { x: 125, y: -125 },
        { x: -125, y: -125 },
        { x: 125, y: 125 },
      ];

      const prevWins = s.players.map((p) => p.wins);
      s.players = [0, 1, 2, 3].map((seat) => ({
        seat,
        team: !isOnline && setup.teamMode === 'teams' ? seat % 2 : seat,
        active: seat < seatConfig.totalActive,
        isBot: seatConfig.botSet.has(seat),
        x: CX + spawnOffsets[seat].x,
        y: CY + spawnOffsets[seat].y,
        vx: 0,
        vy: 0,
        alive: seat < seatConfig.totalActive,
        dashCd: 0,
        dashTimer: 0,
        botThinkTimer: 0.4 + seat * 0.25,
        botWanderAngle: seat * 1.6,
        scaleX: 1,
        scaleY: 1,
        wins: resetWins ? 0 : prevWins[seat] || 0,
      }));

      setScores(s.players.map((p) => p.wins));
    },
    [isOnline, seatConfig.botSet, seatConfig.totalActive, setup.teamMode],
  );

  useEffect(() => {
    spawnRound(true);
  }, [spawnRound]);

  const triggerDash = useCallback((seat: number) => {
    if (shellRef.current !== 'playing' || countdownRef.current) return;
    if (onlineRef.current?.enabled && !onlineRef.current.isHost) {
      onlineRef.current.sendAction({ type: 'sumo:dash', seat });
      soundEngine.play('hop');
      return;
    }

    const p = simRef.current.players[seat];
    if (!p || !p.alive || p.dashCd > 0) return;

    let dx = sticksRef.current[seat]?.x || remoteSticksRef.current[seat]?.x || 0;
    let dy = sticksRef.current[seat]?.y || remoteSticksRef.current[seat]?.y || 0;
    if (Math.hypot(dx, dy) < 0.15) {
      if (Math.hypot(p.vx, p.vy) > 25) {
        dx = p.vx;
        dy = p.vy;
      } else {
        dx = CX - p.x;
        dy = CY - p.y;
      }
    }
    const norm = Math.max(0.001, Math.hypot(dx, dy));
    p.vx += (dx / norm) * 330;
    p.vy += (dy / norm) * 330;
    p.dashCd = 1.15;
    p.dashTimer = 0.16;
    p.scaleX = 1.24;
    p.scaleY = 0.78;
    soundEngine.play('hop');
  }, []);

  const lastActionSeqRef = useRef<number>(-1);

  const handleIncomingSumoAction = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastActionSeqRef.current) return;
      lastActionSeqRef.current = seq;
      const act = rawAct as {
        type?: string;
        ht?: number;
        seat?: number;
        x?: number;
        y?: number;
        players?: SumoPlayer[];
        ringRadius?: number;
        round?: number;
        winnerSeat?: number;
        status?: ShellStatus;
      };

      if (onlineRef.current?.isHost) {
        if (act?.type === 'sumo:input' && typeof act.seat === 'number' && act.seat < 4) {
          remoteSticksRef.current[act.seat] = { x: Number(act.x) || 0, y: Number(act.y) || 0 };
        } else if (act?.type === 'sumo:dash' && typeof act.seat === 'number') {
          triggerDash(act.seat);
        }
      } else if (act?.type === 'sumo:sync' && Array.isArray(act.players)) {
        const nextRound = typeof act.round === 'number' ? act.round : simRef.current.round;
        if (nextRound !== simRef.current.round) {
          timelineRef.current.reset();
          predMyRef.current = null;
          simRef.current.round = nextRound;
          setRoundNum(nextRound);
        }
        const clonedPlayers = act.players.map((p) => ({ ...p }));
        const nextRadius =
          typeof act.ringRadius === 'number' ? act.ringRadius : simRef.current.ringRadius;
        timelineRef.current.push(act.ht ?? performance.now(), {
          players: clonedPlayers,
          ringRadius: nextRadius,
          round: nextRound,
        });
        if (simRef.current.players.length === 0 || act.status === 'gameover') {
          simRef.current.players = clonedPlayers.map((p) => ({ ...p }));
          simRef.current.ringRadius = nextRadius;
        }
        setScores(act.players.map((p) => p.wins));
        if (typeof act.winnerSeat === 'number') setWinnerSeat(act.winnerSeat);
        if (act.status && act.status !== shellRef.current) setShellStatus(act.status);
      }
    },
    [triggerDash],
  );

  useEffect(() => {
    if (!isOnline || !onlineRole?.subscribeActions) return;
    return onlineRole.subscribeActions((item) => {
      if (item.gameId === 'sumo') {
        handleIncomingSumoAction(item.seq, item.action);
      }
    });
  }, [handleIncomingSumoAction, isOnline, onlineRole?.subscribeActions]);

  useEffect(() => {
    if (!isOnline || !onlineRole?.incomingAction) return;
    handleIncomingSumoAction(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncomingSumoAction, isOnline, onlineRole?.incomingAction]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (shellRef.current !== 'playing' || countdownRef.current) return;
      const k = e.key.toLowerCase();
      keysRef.current.add(k);

      if (isOnline && onlineRef.current) {
        if (
          e.code === 'ShiftLeft' ||
          e.code === 'Space' ||
          k === 'q' ||
          k === 'r' ||
          k === 'u' ||
          e.code === 'ControlRight'
        ) {
          e.preventDefault();
          triggerDash(onlineRef.current.mySeat);
        }
        return;
      }

      if (k === 'q' || e.code === 'ShiftLeft' || e.code === 'Space') {
        e.preventDefault();
        triggerDash(0);
      } else if (k === 'r' || e.code === 'ShiftRight') {
        e.preventDefault();
        triggerDash(1);
      } else if (k === 'u' || e.key === 'Enter') {
        e.preventDefault();
        triggerDash(2);
      } else if (e.code === 'ControlRight') {
        e.preventDefault();
        triggerDash(3);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const clear = () => keysRef.current.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clear);
    };
  }, [isOnline, triggerDash]);

  const spawnSplash = (x: number, y: number, color: string) => {
    const pool = simRef.current.particles;
    let count = 0;
    for (let i = 0; i < pool.length && count < 14; i++) {
      if (!pool[i].active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 140;
        pool[i].active = true;
        pool[i].x = x;
        pool[i].y = y;
        pool[i].vx = Math.cos(ang) * spd;
        pool[i].vy = Math.sin(ang) * spd;
        pool[i].life = 0.5;
        pool[i].color = color;
        count++;
      }
    }
  };

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastSyncSent = 0;
    let lastSpecSent = 0;

    const getKeyboardVec = (seat: number): StickVec => {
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
          const kv = getKeyboardVec(mySeat);
          lx = kv.x;
          ly = kv.y;
        }
        if (inputGateRef.current.shouldSend(lx, ly, now)) {
          role.sendAction({ type: 'sumo:input', seat: mySeat, x: lx, y: ly });
        }

        const sampled = timelineRef.current.sample(now);
        if (sampled) {
          const { prev, next, alpha, extrapSec } = sampled;
          s.ringRadius = lerp(prev.ringRadius, next.ringRadius, alpha);
          const prevBySeat = new Map(prev.players.map((p) => [p.seat, p]));

          s.players = next.players.map((np) => {
            const pp = prevBySeat.get(np.seat) || np;
            const authX = lerp(pp.x, np.x, alpha) + np.vx * extrapSec * 0.65;
            const authY = lerp(pp.y, np.y, alpha) + np.vy * extrapSec * 0.65;
            const vx = lerp(pp.vx, np.vx, alpha);
            const vy = lerp(pp.vy, np.vy, alpha);
            const scaleX = lerp(pp.scaleX, np.scaleX, alpha);
            const scaleY = lerp(pp.scaleY, np.scaleY, alpha);

            if (np.seat === mySeat && np.alive && shellRef.current === 'playing') {
              const pred = predMyRef.current;
              if (!pred || pred.round !== next.round || !pp.alive) {
                predMyRef.current = { x: authX, y: authY, vx, vy, round: next.round };
                return { ...np, x: authX, y: authY, vx, vy, scaleX, scaleY };
              }
              const accel = 720;
              pred.vx += lx * accel * dt;
              pred.vy += ly * accel * dt;
              const damp = Math.pow(0.08, dt);
              pred.vx *= damp;
              pred.vy *= damp;
              pred.x += pred.vx * dt;
              pred.y += pred.vy * dt;
              const rec = reconcilePredictedPos(pred.x, pred.y, authX, authY, dt, {
                teleportDist: 145,
                hardPullDist: 34,
                gentleRate: 4.8,
                firmRate: 13,
              });
              pred.x = rec.x;
              pred.y = rec.y;
              return { ...np, x: pred.x, y: pred.y, vx: pred.vx, vy: pred.vy, scaleX, scaleY };
            }

            if (np.seat === mySeat && !np.alive) {
              predMyRef.current = null;
            }
            return { ...np, x: authX, y: authY, vx, vy, scaleX, scaleY };
          });
        }
      }

      if (isHostSim && shellRef.current === 'playing' && !countdownRef.current) {
        if (s.hitstop > 0) {
          s.hitstop = Math.max(0, s.hitstop - dt);
        } else if (s.roundResetTimer > 0) {
          s.roundResetTimer -= dt;
          if (s.roundResetTimer <= 0) {
            s.round += 1;
            setRoundNum(s.round);
            spawnRound(false);
          }
        } else {
          s.ringRadius = Math.max(125, s.ringRadius - 5 * dt);

          for (const p of s.players) {
            if (!p.active || !p.alive) continue;
            p.dashCd = Math.max(0, p.dashCd - dt);
            p.dashTimer = Math.max(0, p.dashTimer - dt);
            p.scaleX += (1 - p.scaleX) * Math.min(1, 10 * dt);
            p.scaleY += (1 - p.scaleY) * Math.min(1, 10 * dt);

            let ix = sticksRef.current[p.seat]?.x || 0;
            let iy = sticksRef.current[p.seat]?.y || 0;
            if (role?.enabled && p.seat !== role.mySeat && !p.isBot) {
              ix = remoteSticksRef.current[p.seat]?.x || 0;
              iy = remoteSticksRef.current[p.seat]?.y || 0;
            } else if (Math.hypot(ix, iy) < 0.05) {
              const kv = getKeyboardVec(p.seat);
              ix = kv.x;
              iy = kv.y;
            }

            if (p.isBot) {
              p.botThinkTimer -= dt;
              if (p.botThinkTimer <= 0) {
                p.botThinkTimer = 0.55 + Math.random() * 0.45;
                p.botWanderAngle += (Math.random() - 0.5) * 1.4;
              }
              const distFromCenter = Math.hypot(p.x - CX, p.y - CY);
              if (distFromCenter > s.ringRadius * 0.55) {
                const toCenter = Math.atan2(CY - p.y, CX - p.x);
                ix = Math.cos(toCenter) * 0.85;
                iy = Math.sin(toCenter) * 0.85;
              } else {
                const enemies = s.players.filter((o) => o.active && o.alive && o.team !== p.team);
                let chosen: SumoPlayer | null = null;
                let bestWeight = -Infinity;
                for (const e of enemies) {
                  const eEdge = Math.hypot(e.x - CX, e.y - CY);
                  const eDist = Math.hypot(e.x - p.x, e.y - p.y);
                  const w = eEdge * 1.2 - eDist * 0.4;
                  if (w > bestWeight) {
                    bestWeight = w;
                    chosen = e;
                  }
                }
                if (chosen && Math.hypot(chosen.x - p.x, chosen.y - p.y) < 165) {
                  const ang = Math.atan2(chosen.y - p.y, chosen.x - p.x);
                  ix = Math.cos(ang) * 0.65 + Math.cos(p.botWanderAngle) * 0.2;
                  iy = Math.sin(ang) * 0.65 + Math.sin(p.botWanderAngle) * 0.2;
                  if (
                    Math.hypot(chosen.x - CX, chosen.y - CY) > s.ringRadius * 0.5 &&
                    Math.hypot(chosen.x - p.x, chosen.y - p.y) < 88 &&
                    p.dashCd <= 0 &&
                    Math.random() < 0.025
                  ) {
                    p.vx += Math.cos(ang) * 265;
                    p.vy += Math.sin(ang) * 265;
                    p.dashCd = 2.0;
                    p.dashTimer = 0.16;
                  }
                } else {
                  ix = Math.cos(p.botWanderAngle) * 0.5;
                  iy = Math.sin(p.botWanderAngle) * 0.5;
                }
              }
            }

            const accel = 720;
            p.vx += ix * accel * dt;
            p.vy += iy * accel * dt;

            const damp = Math.pow(0.08, dt);
            p.vx *= damp;
            p.vy *= damp;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
          }

          const radius = 26;
          for (let i = 0; i < s.players.length; i++) {
            const a = s.players[i];
            if (!a.active || !a.alive) continue;
            for (let j = i + 1; j < s.players.length; j++) {
              const b = s.players[j];
              if (!b.active || !b.alive) continue;

              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dist = Math.hypot(dx, dy);
              if (dist < radius * 2 && dist > 0.001) {
                const nx = dx / dist;
                const ny = dy / dist;
                const overlap = radius * 2 - dist;
                a.x -= nx * overlap * 0.5;
                a.y -= ny * overlap * 0.5;
                b.x += nx * overlap * 0.5;
                b.y += ny * overlap * 0.5;

                const rvx = b.vx - a.vx;
                const rvy = b.vy - a.vy;
                const velAlongNormal = rvx * nx + rvy * ny;
                if (velAlongNormal < 0) {
                  const dashBoost = a.dashTimer > 0 || b.dashTimer > 0 ? 1.55 : 1.15;
                  const impulse = -(1 + dashBoost) * velAlongNormal * 0.55;
                  a.vx -= impulse * nx;
                  a.vy -= impulse * ny;
                  b.vx += impulse * nx;
                  b.vy += impulse * ny;
                  a.scaleX = 0.82;
                  a.scaleY = 1.18;
                  b.scaleX = 0.82;
                  b.scaleY = 1.18;
                  soundEngine.play('bump');
                  if (dashBoost > 1.3) s.hitstop = 0.04;
                }
              }
            }
          }

          for (const p of s.players) {
            if (!p.active || !p.alive) continue;
            if (Math.hypot(p.x - CX, p.y - CY) > s.ringRadius + 10) {
              p.alive = false;
              soundEngine.play('splash');
              spawnSplash(p.x, p.y, '#FFFFFF');
            }
          }

          const aliveList = s.players.filter((p) => p.active && p.alive);
          const aliveTeams = new Set(aliveList.map((p) => p.team));
          if (aliveTeams.size <= 1 && s.roundResetTimer === 0) {
            if (aliveList.length >= 1) {
              const winningTeam = aliveList[0].team;
              const teamWinners = s.players.filter((p) => p.active && p.team === winningTeam);
              teamWinners.forEach((w) => {
                w.wins += 1;
              });
              setScores(s.players.map((p) => p.wins));
              if (teamWinners[0].wins >= TARGET_WINS) {
                setWinnerSeat(teamWinners[0].seat);
                soundEngine.play('win');
                setShellStatus('gameover');
                if (role?.enabled && role.isHost) {
                  role.sendAction({
                    type: 'sumo:sync',
                    ht: Math.round(now),
                    players: s.players,
                    ringRadius: s.ringRadius,
                    round: s.round,
                    winnerSeat: teamWinners[0].seat,
                    status: 'gameover',
                  });
                }
              } else {
                s.roundResetTimer = 1.05;
              }
            } else {
              s.roundResetTimer = 0.95;
            }
          }
        }

        for (const pt of s.particles) {
          if (!pt.active) continue;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.life -= dt;
          if (pt.life <= 0) pt.active = false;
        }

        if (role?.enabled && role.isHost && now - lastSyncSent > 36) {
          lastSyncSent = now;
          role.sendAction({
            type: 'sumo:sync',
            ht: Math.round(now),
            players: s.players,
            ringRadius: s.ringRadius,
            round: s.round,
            status: shellRef.current,
          });
        }

        if (role?.enabled && role.isHost && role.sendSpectatorSnapshot && now - lastSpecSent > 320) {
          lastSpecSent = now;
          role.sendSpectatorSnapshot({
            title: `Sumo Bump · Round ${s.round}`,
            summary: `First to ${TARGET_WINS} ring-outs`,
            entries: s.players
              .filter((p) => p.active)
              .map((p) => ({
                seat: p.seat,
                name: avatarsRef.current[p.seat]?.name || `Player ${p.seat + 1}`,
                scoreLabel: `${p.wins}/${TARGET_WINS} wins`,
                eliminated: !p.alive,
              })),
          });
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#D7EBF7';
        ctx.fillRect(0, 0, SIZE, SIZE);

        ctx.strokeStyle = '#FFFFFF';
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(CX, CY, s.ringRadius + 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.fillStyle = '#F7EBD5';
        ctx.strokeStyle = '#2B2825';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(CX, CY, s.ringRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#F28482';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(CX, CY, Math.max(20, s.ringRadius - 14), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const p of s.players) {
          if (!p.active || !p.alive) continue;
          const av = avatarsRef.current[p.seat];
          const velAngle = Math.hypot(p.vx, p.vy) > 15 ? Math.atan2(p.vy, p.vx) : undefined;
          drawCanvasAvatar(ctx, {
            x: p.x,
            y: p.y,
            radius: 26,
            avatar: av,
            seat: p.seat,
            scaleX: p.scaleX,
            scaleY: p.scaleY,
            happy: p.dashTimer > 0,
            lookAngle: velAngle,
            nowMs: now,
            teamRingColor:
              !isOnline && setup.teamMode === 'teams' ? (p.team === 0 ? '#9E3331' : '#214E84') : undefined,
          });
        }

        for (const pt of s.particles) {
          if (!pt.active) continue;
          ctx.globalAlpha = Math.max(0, pt.life / 0.5);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      raf = requestAnimationFrame(step);
    };

    function step(now: number) {
      tick(now);
    }

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isHostSim, isOnline, setup.teamMode, spawnRound]);

  const padPositions: ('bottom-left' | 'top-right' | 'top-left' | 'bottom-right')[] = [
    'bottom-left',
    'top-right',
    'top-left',
    'bottom-right',
  ];

  return (
    <GameShell
      title="Sumo Bump"
      status={shellStatus}
      stageBg={
        isOnline && onlineRole
          ? getThemeForAvatar(seatConfig.avatars[onlineRole.mySeat], onlineRole.mySeat).soft
          : undefined
      }
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => {
        if (isOnline) {
          onExit();
        } else {
          spawnRound(true);
          setShellStatus('playing');
        }
      }}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat}
      winnerAvatar={seatConfig.avatars[winnerSeat]}
      outcomeTitle={
        !isOnline && setup.teamMode === 'teams'
          ? `Team ${winnerSeat % 2 === 0 ? `${seatConfig.avatars[0].name} & ${seatConfig.avatars[2].name}` : `${seatConfig.avatars[1].name} & ${seatConfig.avatars[3].name}`} Wins!`
          : `${seatConfig.avatars[winnerSeat].name} is Sumo Champion!`
      }
      outcomeSubtitle={`First to ${TARGET_WINS} ring-out wins.`}
      stats={[0, 1, 2, 3]
        .filter((s) => s < seatConfig.totalActive)
        .map((s) => ({
          label: seatConfig.avatars[s].name,
          value: `${scores[s]} / ${TARGET_WINS}`,
        }))}
    >
      {!isOnline && <SplitscreenBackdrop activeCount={seatConfig.totalActive} avatars={seatConfig.avatars} />}
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="relative z-10 w-full h-full min-h-0 flex flex-col items-center justify-center p-2 pt-11 pb-12">
        <div className="shrink-0 flex items-center gap-2 mb-1.5 text-xs sm:text-sm font-bold tabular-nums flex-wrap justify-center">
          <span className="px-2.5 py-0.5 rounded-lg bg-[#FFFDF8] border border-[#2B2825]/15 text-[#2B2825]">
            Round {roundNum}
          </span>
          {simRef.current.players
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
                  {av.name}: {scores[p.seat]}
                </span>
              );
            })}
        </div>

        <AspectBoard
          aspectRatio={1}
          maxWidth={640}
          className="rounded-3xl border-[3px] border-[#2B2825] overflow-hidden shadow-md"
        >
          <canvas
            ref={canvasRef}
            width={SIZE}
            height={SIZE}
            data-testid="sumo-canvas"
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
          actionLabel="Dash"
          onVectorChange={(v) => {
            sticksRef.current[onlineRole.mySeat] = v;
          }}
          onActionPress={() => triggerDash(onlineRole.mySeat)}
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
            actionLabel="Dash"
            onVectorChange={(v) => {
              sticksRef.current[seat] = v;
            }}
            onActionPress={() => triggerDash(seat)}
          />
        ))
      )}
    </GameShell>
  );
};

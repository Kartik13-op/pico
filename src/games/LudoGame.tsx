import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnCornerOverlay } from '@/src/components/TurnCornerOverlay';
import { LudoDiceSvg } from '@/src/components/svg/LudoDiceSvg';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  createInitialLudoState,
  getMovableTokenIndices,
  getTokenBoardCoord,
  HOME_STRETCH,
  LUDO_TRACK,
  LudoPlayerConfig,
  LudoState,
  moveLudoToken,
  pickLudoBotToken,
  rollLudoDice,
  SAFE_TRACK_INDICES,
  START_TRACK_INDEX,
} from '@/src/game/ludoLogic';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar, loadSavedAvatars } from '@/src/utils/avatarStore';

interface LudoProps {
  setup?: MatchSetupConfig;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onlineRole?: {
    enabled: boolean;
    mySeat: number;
    memberSeats: number[];
    memberAvatars?: Record<number, AvatarProfile>;
    sendAction: (action: unknown) => void;
    incomingAction: { seq: number; action: unknown } | null;
  };
}

function buildConfigsFromSetup(setup?: MatchSetupConfig): LudoPlayerConfig[] {
  const humans = setup?.humanCount ?? 2;
  const bots = setup?.botCount ?? 0;
  const total = Math.max(2, Math.min(4, humans + bots));

  if (setup?.seats && setup.seats.length > 0) {
    if (total === 2) {
      const botSeat = setup.seats[1]?.isBot ?? false;
      return [
        { seat: 0, active: true, isBot: false },
        { seat: 1, active: false, isBot: false },
        { seat: 2, active: true, isBot: botSeat },
        { seat: 3, active: false, isBot: false },
      ];
    }
    return [0, 1, 2, 3].map((seat) => {
      const match = setup.seats!.find((s) => s.seat === seat);
      return {
        seat,
        active: Boolean(match?.active),
        isBot: Boolean(match?.isBot),
      };
    });
  }

  if (total === 2) {
    return [
      { seat: 0, active: true, isBot: false },
      { seat: 1, active: false, isBot: false },
      { seat: 2, active: true, isBot: bots > 0 },
      { seat: 3, active: false, isBot: false },
    ];
  }
  return [0, 1, 2, 3].map((seat) => ({
    seat,
    active: seat < total,
    isBot: seat >= humans && seat < total,
  }));
}

export const LudoGame: React.FC<LudoProps> = ({
  setup,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
  onlineRole,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);

  const [configs, setConfigs] = useState<LudoPlayerConfig[]>(() => {
    if (onlineRole?.enabled) {
      return [0, 1, 2, 3].map((seat) => ({
        seat,
        active: onlineRole.memberSeats.includes(seat),
        isBot: false,
      }));
    }
    return buildConfigsFromSetup(setup);
  });

  const [state, setState] = useState<LudoState>(() => createInitialLudoState(configs));
  const [rollingAnim, setRollingAnim] = useState(false);
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(roundSeed);

  const seatAvatars = useMemo(() => {
    const map: Record<number, AvatarProfile> = {};
    const saved = loadSavedAvatars();
    // Keep 2-player local match opposing corners (seat 0 bottom-left, seat 2 top-right) distinct from inactive seats
    const wasTwoPlayerOpposing =
      !isOnline &&
      (setup?.humanCount ?? 2) + (setup?.botCount ?? 0) === 2 &&
      Boolean(setup?.seats?.[1]);

    [0, 1, 2, 3].forEach((seat) => {
      if (isOnline && onlineRole?.memberAvatars?.[seat]) {
        map[seat] = onlineRole.memberAvatars[seat];
        return;
      }
      const cfg = configs.find((c) => c.seat === seat);
      let base: AvatarProfile;
      if (wasTwoPlayerOpposing && seat === 2 && setup?.seats?.[1]) {
        base = setup.seats[1].avatar;
      } else if (wasTwoPlayerOpposing && seat === 1) {
        base = saved[2];
      } else {
        base = getSeatAvatar(setup, seat, saved);
      }

      if (cfg?.isBot) {
        const t = getThemeForAvatar(base, seat);
        map[seat] = { name: `${t.name} Bot`, colorIndex: base.colorIndex, shape: 'star', isBot: true };
      } else {
        map[seat] = { ...base, isBot: false };
      }
    });
    return map;
  }, [configs, isOnline, onlineRole?.memberAvatars, setup]);

  const resetGame = useCallback(
    (nextConfigs = configs) => {
      setState(createInitialLudoState(nextConfigs));
      setShellStatus('playing');
      setRoundSeed((s) => s + 1);
    },
    [configs],
  );

  const handleRoll = useCallback(
    (fixedRoll?: number, fromRemote = false) => {
      if (shellStatus !== 'playing' || isCountingDown || state.phase !== 'roll') return;
      if (isOnline && !fromRemote && onlineRole && state.turnSeat !== onlineRole.mySeat) return;

      const roll = fixedRoll ?? Math.floor(Math.random() * 6) + 1;
      soundEngine.play('dice');
      setRollingAnim(true);
      window.setTimeout(() => setRollingAnim(false), 380);

      setState((prev) => rollLudoDice(prev, roll));
      if (!fromRemote && isOnline && onlineRole) {
        onlineRole.sendAction({ type: 'ludo:roll', roll });
      }
    },
    [isCountingDown, isOnline, onlineRole, shellStatus, state.phase, state.turnSeat],
  );

  const handleMoveToken = useCallback(
    (tokenIndex: number, fromRemote = false) => {
      if (shellStatus !== 'playing' || isCountingDown || state.phase !== 'move') return;
      if (isOnline && !fromRemote && onlineRole && state.turnSeat !== onlineRole.mySeat) return;

      setState((prev) => {
        const { nextState, captured, finishedToken } = moveLudoToken(prev, tokenIndex);
        if (nextState.phase === 'gameover') {
          soundEngine.play('win');
          window.setTimeout(() => setShellStatus('gameover'), 420);
        } else if (captured || finishedToken) {
          soundEngine.play('capture');
        } else {
          soundEngine.play('hop');
        }
        return nextState;
      });

      if (!fromRemote && isOnline && onlineRole) {
        onlineRole.sendAction({ type: 'ludo:move', tokenIndex });
      }
    },
    [isCountingDown, isOnline, onlineRole, shellStatus, state.phase, state.turnSeat],
  );

  const lastActionSeqRef = useRef<number>(-1);

  useEffect(() => {
    if (!onlineRole?.incomingAction) return;
    if (onlineRole.incomingAction.seq === lastActionSeqRef.current) return;
    lastActionSeqRef.current = onlineRole.incomingAction.seq;
    const act = onlineRole.incomingAction.action as {
      type?: string;
      roll?: number;
      tokenIndex?: number;
    };
    if (act.type === 'ludo:roll' && typeof act.roll === 'number') {
      handleRoll(act.roll, true);
    } else if (act.type === 'ludo:move' && typeof act.tokenIndex === 'number') {
      handleMoveToken(act.tokenIndex, true);
    }
  }, [onlineRole?.incomingAction, handleRoll, handleMoveToken]);

  useEffect(() => {
    if (isOnline || shellStatus !== 'playing' || isCountingDown || state.phase === 'gameover') return;
    const activePlayer = state.players.find((p) => p.seat === state.turnSeat);
    if (!activePlayer?.isBot) return;

    const timer = window.setTimeout(() => {
      if (state.phase === 'roll') {
        handleRoll();
      } else if (state.phase === 'move') {
        const chosen = pickLudoBotToken(state);
        if (chosen !== null) handleMoveToken(chosen);
      }
    }, 550);

    return () => window.clearTimeout(timer);
  }, [handleMoveToken, handleRoll, isCountingDown, isOnline, shellStatus, state]);

  const movableIndices = useMemo(() => getMovableTokenIndices(state), [state]);
  const activeAvatar = seatAvatars[state.turnSeat];
  const activePlayerTheme = getThemeForAvatar(activeAvatar, state.turnSeat);
  const currentIsHuman =
    !state.players.find((p) => p.seat === state.turnSeat)?.isBot &&
    (!isOnline || onlineRole?.mySeat === state.turnSeat);

  const toggleSeatType = (seat: number) => {
    if (isOnline) return;
    const next = configs.map((c) => {
      if (c.seat !== seat) return c;
      if (!c.active) return { ...c, active: true, isBot: false };
      if (!c.isBot) return { ...c, isBot: true };
      const activeCount = configs.filter((x) => x.active).length;
      if (activeCount <= 2) return { ...c, isBot: false };
      return { ...c, active: false };
    });
    setConfigs(next);
    resetGame(next);
  };

  const tokenRenderCoords = useMemo(() => {
    const groups = new Map<string, number[]>();
    state.tokens.forEach((t, idx) => {
      const pos = getTokenBoardCoord(t);
      const key = `${pos.r.toFixed(1)},${pos.c.toFixed(1)}`;
      const list = groups.get(key) || [];
      list.push(idx);
      groups.set(key, list);
    });

    return state.tokens.map((t, idx) => {
      const pos = getTokenBoardCoord(t);
      const key = `${pos.r.toFixed(1)},${pos.c.toFixed(1)}`;
      const group = groups.get(key) || [idx];
      const posInGroup = group.indexOf(idx);
      const offset =
        group.length === 1
          ? { dx: 0, dy: 0 }
          : {
              dx: ((posInGroup % 2) - 0.5) * 0.28,
              dy: (Math.floor(posInGroup / 2) - 0.5) * 0.28,
            };
      return {
        token: t,
        cx: (pos.c + 0.5 + offset.dx) * 40,
        cy: (pos.r + 0.5 + offset.dy) * 40,
      };
    });
  }, [state.tokens]);

  const cornerPlayers = useMemo(() => {
    // Ludo board yards: seat 0 = bottom-left (0), seat 1 = top-left (2), seat 2 = top-right (1), seat 3 = bottom-right (3)
    const ludoCornerSlot: Record<number, number> = { 0: 0, 1: 2, 2: 1, 3: 3 };
    return state.players
      .filter((p) => p.active)
      .map((p) => {
        const homeCount = state.tokens.filter(
          (t) => t.seat === p.seat && t.progress === 56,
        ).length;
        return {
          seat: p.seat,
          cornerSlot: ludoCornerSlot[p.seat] ?? p.seat,
          avatar: seatAvatars[p.seat],
          isBot: p.isBot,
          detail: `${homeCount}/4 Home`,
        };
      });
  }, [seatAvatars, state.players, state.tokens]);

  const winnerAvatar =
    state.winnerSeat !== null ? seatAvatars[state.winnerSeat] : undefined;

  return (
    <GameShell
      title="Ludo"
      status={shellStatus}
      stageBg={activePlayerTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => resetGame(configs)}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={state.winnerSeat ?? undefined}
      winnerAvatar={winnerAvatar}
      outcomeTitle={
        state.winnerSeat !== null
          ? `${seatAvatars[state.winnerSeat].name} Wins Ludo!`
          : 'Match Finished'
      }
      outcomeSubtitle="All four tokens reached the cozy center."
      stats={state.players
        .filter((p) => p.active)
        .map((p) => ({
          label: seatAvatars[p.seat].name,
          value: `${state.tokens.filter((t) => t.seat === p.seat && t.progress === 56).length}/4 Home`,
        }))}
    >
      <TurnCornerOverlay players={cornerPlayers} activeSeat={state.turnSeat} />
      <CountdownOverlay countLabel={countLabel} />

      <div className="w-full h-full max-w-5xl mx-auto px-4 sm:px-14 pt-12 pb-14 sm:pb-4 flex flex-col lg:flex-row items-center justify-center gap-3 lg:gap-6">
        {/* Authentic 15x15 SVG Ludo Board */}
        <div className="w-[min(84vw,58dvh)] lg:w-[min(54vw,80dvh)] aspect-square rounded-3xl border-[3px] border-[#2B2825] bg-[#FFFDF8] p-1.5 shadow-md shrink-0">
          <svg viewBox="0 0 600 600" className="w-full h-full rounded-2xl overflow-hidden">
            {LUDO_TRACK.map((cell, idx) => {
              let fill = '#FAF7F2';
              if (idx === START_TRACK_INDEX[0]) fill = getThemeForAvatar(seatAvatars[0], 0).solid;
              if (idx === START_TRACK_INDEX[1]) fill = getThemeForAvatar(seatAvatars[1], 1).solid;
              if (idx === START_TRACK_INDEX[2]) fill = getThemeForAvatar(seatAvatars[2], 2).solid;
              if (idx === START_TRACK_INDEX[3]) fill = getThemeForAvatar(seatAvatars[3], 3).solid;
              const isSafe = SAFE_TRACK_INDICES.has(idx);

              return (
                <g key={idx}>
                  <rect
                    x={cell.c * 40}
                    y={cell.r * 40}
                    width="40"
                    height="40"
                    fill={fill}
                    stroke="#2B2825"
                    strokeWidth="1.2"
                    strokeOpacity="0.25"
                  />
                  {isSafe && (
                    <path
                      d={`M${cell.c * 40 + 20} ${cell.r * 40 + 9} L${cell.c * 40 + 23.2} ${
                        cell.r * 40 + 16
                      } L${cell.c * 40 + 30.8} ${cell.r * 40 + 16.8} L${cell.c * 40 + 25} ${
                        cell.r * 40 + 22
                      } L${cell.c * 40 + 26.8} ${cell.r * 40 + 29.5} L${cell.c * 40 + 20} ${
                        cell.r * 40 + 25.5
                      } L${cell.c * 40 + 13.2} ${cell.r * 40 + 29.5} L${cell.c * 40 + 15} ${
                        cell.r * 40 + 22
                      } L${cell.c * 40 + 9.2} ${cell.r * 40 + 16.8} L${cell.c * 40 + 16.8} ${
                        cell.r * 40 + 16
                      } Z`}
                      fill="#2B2825"
                      fillOpacity="0.25"
                    />
                  )}
                </g>
              );
            })}

            {HOME_STRETCH.map((lane, seat) =>
              lane.slice(0, 5).map((cell, i) => (
                <rect
                  key={`${seat}-${i}`}
                  x={cell.c * 40}
                  y={cell.r * 40}
                  width="40"
                  height="40"
                  fill={getThemeForAvatar(seatAvatars[seat], seat).soft}
                  stroke="#2B2825"
                  strokeWidth="1.2"
                  strokeOpacity="0.25"
                />
              )),
            )}

            {[
              { seat: 1, x: 0, y: 0 },
              { seat: 2, x: 360, y: 0 },
              { seat: 0, x: 0, y: 360 },
              { seat: 3, x: 360, y: 360 },
            ].map((yard) => {
              const t = getThemeForAvatar(seatAvatars[yard.seat], yard.seat);
              return (
                <g key={yard.seat}>
                  <rect
                    x={yard.x}
                    y={yard.y}
                    width="240"
                    height="240"
                    fill={t.solid}
                    stroke="#2B2825"
                    strokeWidth="2"
                  />
                  <rect
                    x={yard.x + 34}
                    y={yard.y + 34}
                    width="172"
                    height="172"
                    rx="24"
                    fill="#FFFDF8"
                    stroke="#2B2825"
                    strokeWidth="2"
                  />
                  {[
                    [yard.x + 76, yard.y + 76],
                    [yard.x + 164, yard.y + 76],
                    [yard.x + 76, yard.y + 164],
                    [yard.x + 164, yard.y + 164],
                  ].map(([cx, cy], idx) => (
                    <circle
                      key={idx}
                      cx={cx}
                      cy={cy}
                      r="21"
                      fill={t.soft}
                      stroke={t.solid}
                      strokeWidth="3"
                    />
                  ))}
                </g>
              );
            })}

            <g>
              <polygon
                points="240,240 360,240 300,300"
                fill={getThemeForAvatar(seatAvatars[2], 2).solid}
                stroke="#2B2825"
                strokeWidth="1.5"
              />
              <polygon
                points="240,240 240,360 300,300"
                fill={getThemeForAvatar(seatAvatars[1], 1).solid}
                stroke="#2B2825"
                strokeWidth="1.5"
              />
              <polygon
                points="240,360 360,360 300,300"
                fill={getThemeForAvatar(seatAvatars[0], 0).solid}
                stroke="#2B2825"
                strokeWidth="1.5"
              />
              <polygon
                points="360,240 360,360 300,300"
                fill={getThemeForAvatar(seatAvatars[3], 3).solid}
                stroke="#2B2825"
                strokeWidth="1.5"
              />
              <circle cx="300" cy="300" r="14" fill="#FFFDF8" stroke="#2B2825" strokeWidth="2" />
            </g>

            {tokenRenderCoords.map(({ token, cx, cy }) => {
              const isTurnToken = token.seat === state.turnSeat;
              const isMovable =
                !isCountingDown && currentIsHuman && isTurnToken && movableIndices.includes(token.index);
              const theme = getThemeForAvatar(seatAvatars[token.seat], token.seat);

              return (
                <g
                  key={`${token.seat}-${token.index}`}
                  transform={`translate(${cx}, ${cy})`}
                  onClick={() => isMovable && handleMoveToken(token.index)}
                  style={{
                    cursor: isMovable ? 'pointer' : 'default',
                    transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  {isMovable && (
                    <circle
                      cx="0"
                      cy="0"
                      r="18"
                      fill="none"
                      stroke="#2B2825"
                      strokeWidth="2.5"
                      strokeDasharray="4 3"
                    />
                  )}
                  <circle cx="0" cy="2" r="13.5" fill="#2B2825" fillOpacity="0.18" />
                  <circle
                    cx="0"
                    cy="0"
                    r="13.5"
                    fill={theme.solid}
                    stroke="#2B2825"
                    strokeWidth="2.4"
                  />
                  <circle cx="0" cy="-2" r="5" fill="#FFFDF8" fillOpacity="0.7" />
                </g>
              );
            })}
          </svg>
        </div>

        {/* 3D Dice Tray & Lobby Seat Switcher */}
        <div className="w-full max-w-[440px] lg:w-72 flex flex-col gap-3">
          <div className="rounded-3xl border-2 border-[#2B2825] bg-[#FFFDF8] p-4 flex items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <PicoBuddySvg
                seat={state.turnSeat}
                avatar={activeAvatar}
                isBot={activeAvatar.isBot}
                size={48}
                happy={state.dice === 6}
              />
              <div className="min-w-0">
                <div
                  className="font-display font-bold text-lg leading-tight truncate"
                  style={{ color: activePlayerTheme.ink }}
                >
                  {activeAvatar.name} Turn
                </div>
                <div className="text-xs font-medium text-[#6E685F] mt-0.5 truncate">
                  {state.lastEvent}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleRoll()}
              disabled={isCountingDown || !currentIsHuman || state.phase !== 'roll'}
              aria-label="Roll Ludo die"
              className={`rounded-2xl p-2 transition-transform shrink-0 ${
                !isCountingDown && currentIsHuman && state.phase === 'roll'
                  ? 'hover:scale-105 active:scale-95 cursor-pointer'
                  : 'opacity-70 cursor-default'
              }`}
            >
              <LudoDiceSvg
                value={state.dice}
                accentColor={activePlayerTheme.solid}
                rolling={rollingAnim}
                size={54}
              />
            </button>
          </div>

          <div className="bg-[#FFFDF8]/90 border border-[#2B2825]/20 rounded-2xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#6E685F] px-1">
              <span>Players</span>
              {!isOnline && <span>Tap seat to cycle</span>}
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
              {configs.map((cfg) => {
                const av = seatAvatars[cfg.seat];
                const theme = getThemeForAvatar(av, cfg.seat);
                const homeCount = state.tokens.filter(
                  (t) => t.seat === cfg.seat && t.progress === 56,
                ).length;
                return (
                  <button
                    key={cfg.seat}
                    type="button"
                    disabled={isOnline}
                    onClick={() => toggleSeatType(cfg.seat)}
                    className={`flex items-center justify-between px-3 py-1.5 rounded-xl border text-left transition cursor-pointer ${
                      cfg.active
                        ? 'bg-[#FAF7F2] border-[#2B2825]/20'
                        : 'bg-[#F1ECE3]/55 border-transparent opacity-55'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PicoBuddySvg
                        seat={cfg.seat}
                        avatar={av}
                        isBot={cfg.isBot}
                        size={24}
                      />
                      <span className="text-xs font-bold truncate">{av.name}</span>
                    </div>
                    <span className="text-xs font-medium text-[#6E685F] tabular-nums shrink-0">
                      {!cfg.active ? 'Off' : cfg.isBot ? `Bot · ${homeCount}/4` : `${homeCount}/4`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </GameShell>
  );
};

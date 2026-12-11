import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, RotateCw, Shuffle, Target } from 'lucide-react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnCornerOverlay } from '@/src/components/TurnCornerOverlay';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  canPlaceShip,
  countAfloatShips,
  createEmptyShotsGrid,
  FLEET_TEMPLATES,
  generateRandomFleet,
  getShipCells,
  GRID_SIZE,
  isFleetEliminated,
  Orientation,
  pickBotCannonTarget,
  resolveCannonShot,
  SubShip,
} from '@/src/game/subHuntLogic';
import { AvatarProfile, MatchSetupConfig, SpectatorSnapshot } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';

export interface SubHuntOnlineRole {
  enabled: boolean;
  isHost: boolean;
  mySeat: number;
  memberSeats: number[];
  botSeats?: number[];
  memberAvatars?: Record<number, AvatarProfile>;
  sendAction: (action: unknown) => void;
  incomingAction: { seq: number; action: unknown } | null;
  sendSpectatorSnapshot?: (snap: Omit<SpectatorSnapshot, 'updatedAt'>) => void;
}

interface SubHuntProps {
  setup: MatchSetupConfig;
  onlineRole?: SubHuntOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface CaptainWater {
  seat: number;
  isBot: boolean;
  avatar: AvatarProfile;
  ships: SubShip[];
  shots: Array<Array<'unknown' | 'miss' | 'hit'>>;
  placed: boolean;
  eliminated: boolean;
}

type Phase = 'privacy' | 'place' | 'waiting-online' | 'battle' | 'gameover';

export const SubHuntGame: React.FC<SubHuntProps> = ({
  setup,
  onlineRole,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);

  // Determine active seats: 2..4 in Co-op, up to 7 in Online
  const seatMeta = useMemo(() => {
    if (isOnline && onlineRole) {
      const allSeats = Array.from(
        new Set([...onlineRole.memberSeats, ...(onlineRole.botSeats || [])]),
      )
        .sort((a, b) => a - b)
        .slice(0, 7);
      const botSet = new Set(onlineRole.botSeats || []);
      return allSeats.map((seat) => ({
        seat,
        isBot: botSet.has(seat),
        avatar:
          onlineRole.memberAvatars?.[seat] ||
          getSeatAvatar(setup, seat),
      }));
    }

    const totalCoop = Math.min(4, Math.max(2, setup.humanCount + setup.botCount));
    return Array.from({ length: totalCoop }, (_, seat) => {
      const cfg = setup.seats?.[seat];
      const isBot = cfg ? cfg.isBot : seat >= setup.humanCount;
      return {
        seat,
        isBot,
        avatar: getSeatAvatar(setup, seat),
      };
    });
  }, [isOnline, onlineRole, setup]);

  const humanSeatOrder = useMemo(
    () => seatMeta.filter((m) => !m.isBot).map((m) => m.seat),
    [seatMeta],
  );

  const buildInitialWaters = useCallback((): Record<number, CaptainWater> => {
    const map: Record<number, CaptainWater> = {};
    for (const m of seatMeta) {
      const autoShips = m.isBot ? generateRandomFleet() : [];
      map[m.seat] = {
        seat: m.seat,
        isBot: m.isBot,
        avatar: m.avatar,
        ships: autoShips,
        shots: createEmptyShotsGrid(),
        placed: m.isBot,
        eliminated: false,
      };
    }
    return map;
  }, [seatMeta]);

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [waters, setWaters] = useState<Record<number, CaptainWater>>(buildInitialWaters);
  const [placingHumanIdx, setPlacingHumanIdx] = useState<number>(0);
  const [phase, setPhase] = useState<Phase>(() => {
    if (isOnline) return 'place';
    // Skip privacy screen if only 1 human is playing vs bots
    return humanSeatOrder.length <= 1 ? 'place' : 'privacy';
  });

  const [selectedTplId, setSelectedTplId] = useState<number>(0);
  const [orientation, setOrientation] = useState<Orientation>('H');
  const [hoverCell, setHoverCell] = useState<{ r: number; c: number } | null>(null);
  const [draftShips, setDraftShips] = useState<SubShip[]>([]);

  const [battleTurnSeat, setBattleTurnSeat] = useState<number>(() => seatMeta[0]?.seat ?? 0);
  const [selectedTargetSeat, setSelectedTargetSeat] = useState<number>(() => seatMeta[1]?.seat ?? 0);
  const [battleMsg, setBattleMsg] = useState<string>('Choose any rival water and fire your cannon!');
  const [winnerSeat, setWinnerSeat] = useState<number | null>(null);
  const [peekOwnFleet, setPeekOwnFleet] = useState<boolean>(false);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const myPlaceSeat = isOnline
    ? onlineRole?.mySeat ?? 0
    : humanSeatOrder[placingHumanIdx] ?? 0;

  const resetGame = useCallback(() => {
    const fresh = buildInitialWaters();
    setWaters(fresh);
    setPlacingHumanIdx(0);
    setDraftShips([]);
    setSelectedTplId(0);
    setOrientation('H');
    setHoverCell(null);
    setBattleTurnSeat(seatMeta[0]?.seat ?? 0);
    setSelectedTargetSeat(seatMeta[1]?.seat ?? 0);
    setBattleMsg('Choose any rival water and fire your cannon!');
    setWinnerSeat(null);
    setPeekOwnFleet(false);
    setPhase(isOnline ? 'place' : humanSeatOrder.length <= 1 ? 'place' : 'privacy');
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [buildInitialWaters, humanSeatOrder.length, isOnline, seatMeta]);

  const lastActionSeqRef = useRef<number>(-1);
  const lastSpecJsonRef = useRef<string>('');
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;
  const onlineIsHost = Boolean(onlineRole?.isHost);

  // Spectator live status sync in Online mode
  useEffect(() => {
    if (!isOnline || !onlineIsHost || !onlineSendSnap) return;
    const entries = seatMeta.map((m) => {
      const w = waters[m.seat];
      const afloat = w ? countAfloatShips(w.ships) : 4;
      return {
        seat: m.seat,
        name: m.avatar.name,
        scoreLabel: w?.placed ? `${afloat}/4 afloat` : 'Placing',
        eliminated: Boolean(w?.eliminated),
      };
    });
    const payload = {
      title: 'Sub Hunt',
      summary: phase === 'battle' ? battleMsg : 'Hiding fleets',
      entries,
    };
    const serialized = JSON.stringify(payload);
    if (serialized === lastSpecJsonRef.current) return;
    lastSpecJsonRef.current = serialized;
    onlineSendSnap(payload);
  }, [battleMsg, isOnline, onlineIsHost, onlineSendSnap, phase, seatMeta, waters]);

  useEffect(() => {
    if (phase !== 'place') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'r') {
        setOrientation((o) => (o === 'H' ? 'V' : 'H'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  // Ensure selectedTargetSeat always points to a valid living rival of the current viewer/shooter
  const viewerSeat = isOnline ? onlineRole?.mySeat ?? 0 : battleTurnSeat;
  const rivalWaters = useMemo(
    () => seatMeta.filter((m) => m.seat !== viewerSeat).map((m) => waters[m.seat]).filter(Boolean),
    [seatMeta, viewerSeat, waters],
  );

  useEffect(() => {
    if (phase !== 'battle') return;
    const current = waters[selectedTargetSeat];
    if (!current || current.seat === viewerSeat || current.eliminated) {
      const firstAlive = rivalWaters.find((w) => !w.eliminated) || rivalWaters[0];
      if (firstAlive) setSelectedTargetSeat(firstAlive.seat);
    }
  }, [phase, rivalWaters, selectedTargetSeat, viewerSeat, waters]);

  const handlePlaceCellClick = (r: number, c: number) => {
    if (!isOnline && isCountingDown) return;
    const tpl = FLEET_TEMPLATES.find((t) => t.id === selectedTplId);
    if (!tpl) return;
    const withoutSame = draftShips.filter((s) => s.id !== tpl.id);
    if (!canPlaceShip(withoutSame, r, c, tpl.length, orientation)) {
      soundEngine.play('click');
      return;
    }
    soundEngine.play('pop');
    const nextShips: SubShip[] = [
      ...withoutSame,
      {
        id: tpl.id,
        name: tpl.name,
        length: tpl.length,
        r,
        c,
        orientation,
        hits: 0,
      },
    ];
    setDraftShips(nextShips);
    const nextUnplaced = FLEET_TEMPLATES.find((t) => !nextShips.some((s) => s.id === t.id));
    if (nextUnplaced) setSelectedTplId(nextUnplaced.id);
  };

  const getNextLivingSeat = useCallback(
    (afterSeat: number, stateMap: Record<number, CaptainWater>): number => {
      const seatsOrdered = seatMeta.map((m) => m.seat);
      const startIdx = seatsOrdered.indexOf(afterSeat);
      for (let offset = 1; offset <= seatsOrdered.length; offset++) {
        const candidate = seatsOrdered[(startIdx + offset) % seatsOrdered.length];
        if (!stateMap[candidate]?.eliminated) return candidate;
      }
      return afterSeat;
    },
    [seatMeta],
  );

  // Automatically enter battle in online mode once all captains lock their fleet
  useEffect(() => {
    if (!isOnline) return;
    if (phase !== 'place' && phase !== 'waiting-online') return;
    if (seatMeta.length === 0) return;
    if (seatMeta.every((m) => waters[m.seat]?.placed)) {
      setPhase('battle');
      setBattleTurnSeat(seatMeta[0].seat);
      setBattleMsg(`${seatMeta[0].avatar.name} fires first!`);
    }
  }, [isOnline, phase, seatMeta, waters]);

  const handleLockFleet = () => {
    if (draftShips.length < FLEET_TEMPLATES.length) return;
    soundEngine.play('click');
    const lockedShips = draftShips.map((s) => ({ ...s, hits: 0 }));

    setWaters((prev) => ({
      ...prev,
      [myPlaceSeat]: {
        ...prev[myPlaceSeat],
        ships: lockedShips,
        placed: true,
      },
    }));

    if (isOnline && onlineRole) {
      onlineRole.sendAction({
        type: 'subhunt:fleet',
        seat: myPlaceSeat,
        ships: lockedShips,
      });
      setPhase('waiting-online');
    } else {
      const nextIdx = placingHumanIdx + 1;
      if (nextIdx < humanSeatOrder.length) {
        setPlacingHumanIdx(nextIdx);
        setDraftShips([]);
        setSelectedTplId(0);
        setOrientation('H');
        setHoverCell(null);
        setPhase('privacy');
      } else {
        setPhase('battle');
        setBattleTurnSeat(seatMeta[0].seat);
        setBattleMsg(`${seatMeta[0].avatar.name} — pick any rival ocean & fire!`);
      }
    }
  };

  const applyShotEvent = useCallback(
    (attackerSeat: number, targetSeat: number, r: number, c: number, fromRemote = false) => {
      if (shellStatus !== 'playing' || phase !== 'battle') return;
      if (attackerSeat === targetSeat) return;

      const targetWater = waters[targetSeat];
      if (!targetWater || targetWater.eliminated) return;

      const targetShips = targetWater.ships.map((s) => ({ ...s }));
      const targetGrid = targetWater.shots.map((row) => [...row]);
      const result = resolveCannonShot(targetShips, targetGrid, r, c);
      if (result.kind === 'already') return;

      const attackerName = waters[attackerSeat]?.avatar.name || 'Captain';
      const targetName = targetWater.avatar.name || 'Rival';

      const nextWaters: Record<number, CaptainWater> = {
        ...waters,
        [targetSeat]: {
          ...targetWater,
          ships: targetShips,
          shots: targetGrid,
          eliminated: result.allSunk,
        },
      };
      setWaters(nextWaters);

      if (result.kind === 'miss') {
        soundEngine.play('splash');
        const nextTurn = getNextLivingSeat(attackerSeat, nextWaters);
        const nextName = nextWaters[nextTurn]?.avatar.name || 'Next';
        setBattleMsg(`${attackerName} splashed in ${targetName}'s water — ${nextName}'s turn!`);
        setPeekOwnFleet(false);
        setBattleTurnSeat(nextTurn);
      } else if (result.kind === 'hit') {
        soundEngine.play('bump');
        setBattleMsg(`${attackerName} hit ${targetName}'s sub! Fire again!`);
      } else if (result.kind === 'sunk') {
        soundEngine.play('capture');
        setBattleMsg(
          result.allSunk
            ? `${attackerName} eliminated ${targetName}'s whole fleet!`
            : `${attackerName} sunk ${targetName}'s ${result.sunkShip?.name}!`,
        );
      }

      const survivors = seatMeta.filter((m) => !nextWaters[m.seat]?.eliminated);
      if (survivors.length <= 1) {
        soundEngine.play('win');
        setWinnerSeat(survivors[0]?.seat ?? attackerSeat);
        setPhase('gameover');
        window.setTimeout(() => setShellStatus('gameover'), 460);
      }

      if (!fromRemote && isOnline && onlineRole) {
        onlineRole.sendAction({
          type: 'subhunt:shot',
          attackerSeat,
          targetSeat,
          r,
          c,
        });
      }
    },
    [getNextLivingSeat, isOnline, onlineRole, phase, seatMeta, shellStatus, waters],
  );

  // Listen for Online actions (strictly deduplicated by monotonic seq)
  useEffect(() => {
    if (!isOnline || !onlineRole?.incomingAction) return;
    if (onlineRole.incomingAction.seq === lastActionSeqRef.current) return;
    lastActionSeqRef.current = onlineRole.incomingAction.seq;

    const act = onlineRole.incomingAction.action as {
      type?: string;
      seat?: number;
      ships?: SubShip[];
      attackerSeat?: number;
      targetSeat?: number;
      r?: number;
      c?: number;
    };

    if (act?.type === 'subhunt:fleet' && typeof act.seat === 'number' && Array.isArray(act.ships)) {
      setWaters((prev) => ({
        ...prev,
        [act.seat!]: {
          ...prev[act.seat!],
          ships: act.ships!,
          placed: true,
        },
      }));
    } else if (
      act?.type === 'subhunt:shot' &&
      typeof act.attackerSeat === 'number' &&
      typeof act.targetSeat === 'number' &&
      typeof act.r === 'number' &&
      typeof act.c === 'number'
    ) {
      applyShotEvent(act.attackerSeat, act.targetSeat, act.r, act.c, true);
    }
  }, [applyShotEvent, isOnline, onlineRole?.incomingAction]);

  // Bot turn logic (handles multi-player co-op & online bots hosted by host)
  const currentShooter = waters[battleTurnSeat];
  useEffect(() => {
    if (shellStatus !== 'playing' || phase !== 'battle') return;
    if (!isOnline && isCountingDown) return;
    if (!currentShooter?.isBot || currentShooter.eliminated) return;
    if (isOnline && !onlineRole?.isHost) return;

    const timer = window.setTimeout(() => {
      const livingTargets = seatMeta
        .map((m) => waters[m.seat])
        .filter((w) => w && w.seat !== currentShooter.seat && !w.eliminated);
      if (livingTargets.length === 0) return;

      // Pick rival with fewest remaining afloat ships (smart focus) or random
      const chosenTarget = livingTargets.sort(
        (a, b) => countAfloatShips(a.ships) - countAfloatShips(b.ships),
      )[0];
      const cell = pickBotCannonTarget(chosenTarget.shots);
      applyShotEvent(currentShooter.seat, chosenTarget.seat, cell.r, cell.c);
    }, 640);

    return () => window.clearTimeout(timer);
  }, [
    applyShotEvent,
    currentShooter,
    isCountingDown,
    isOnline,
    onlineRole?.isHost,
    phase,
    seatMeta,
    shellStatus,
    waters,
  ]);

  const activeTpl = FLEET_TEMPLATES.find((t) => t.id === selectedTplId);
  const previewCells =
    hoverCell && activeTpl
      ? getShipCells({
          r: hoverCell.r,
          c: hoverCell.c,
          length: activeTpl.length,
          orientation,
        })
      : [];
  const previewValid =
    hoverCell && activeTpl
      ? canPlaceShip(
          draftShips.filter((s) => s.id !== activeTpl.id),
          hoverCell.r,
          hoverCell.c,
          activeTpl.length,
          orientation,
        )
      : false;

  const isMyTurnToShoot =
    phase === 'battle' &&
    !currentShooter?.isBot &&
    (!isOnline || battleTurnSeat === onlineRole?.mySeat);

  const inspectedWater = waters[selectedTargetSeat] || rivalWaters[0];
  const ownWater = waters[viewerSeat];

  const activeSeatForBg =
    phase === 'privacy' || phase === 'place' || phase === 'waiting-online'
      ? myPlaceSeat
      : battleTurnSeat;
  const activeBg = getThemeForAvatar(waters[activeSeatForBg]?.avatar, activeSeatForBg).soft;

  return (
    <GameShell
      title="Sub Hunt"
      status={shellStatus}
      stageBg={activeBg}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={resetGame}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat ?? 0}
      winnerAvatar={waters[winnerSeat ?? 0]?.avatar}
      outcomeTitle={`${waters[winnerSeat ?? 0]?.avatar.name || 'Captain'} Rules the Seas!`}
      outcomeSubtitle="Last fleet floating wins the ocean!"
      stats={seatMeta.map((m) => ({
        label: m.avatar.name,
        value: waters[m.seat]?.eliminated
          ? 'Sunk'
          : `${countAfloatShips(waters[m.seat]?.ships || [])}/4 afloat`,
      }))}
    >
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      {(phase === 'battle' || phase === 'gameover') && seatMeta.length <= 4 && (
        <TurnCornerOverlay
          players={seatMeta.map((m) => ({
            seat: m.seat,
            avatar: m.avatar,
            isBot: m.isBot,
            detail: waters[m.seat]?.eliminated
              ? 'Sunk'
              : `${countAfloatShips(waters[m.seat]?.ships || [])}/4 afloat`,
          }))}
          activeSeat={battleTurnSeat}
        />
      )}

      <div className="w-full h-full max-w-5xl mx-auto px-3 pt-12 pb-14 flex flex-col items-center justify-center gap-3 overflow-y-auto">
        {phase === 'privacy' && (
          <div className="w-full max-w-md bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-6 text-center flex flex-col items-center gap-4 shadow-md animate-pico-pop">
            <PicoBuddySvg
              seat={myPlaceSeat}
              avatar={waters[myPlaceSeat]?.avatar}
              size={72}
              happy
            />
            <div>
              <h2 className="font-display font-bold text-2xl">
                Hide Screen for {waters[myPlaceSeat]?.avatar.name}
              </h2>
              <p className="text-sm text-[#6E685F] mt-1">
                Pass the device privately so other captains cannot peek at your submarine cells ({placingHumanIdx + 1} of {humanSeatOrder.length}).
              </p>
            </div>
            <button
              type="button"
              disabled={!isOnline && isCountingDown}
              onClick={() => {
                soundEngine.play('click');
                setPhase('place');
              }}
              className="w-full py-3.5 px-5 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base cursor-pointer hover:brightness-95"
            >
              Ready — Place My Submarines
            </button>
          </div>
        )}

        {phase === 'waiting-online' && (
          <div className="w-full max-w-md bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-6 text-center flex flex-col items-center gap-3 shadow-md">
            <PicoBuddySvg
              seat={myPlaceSeat}
              avatar={waters[myPlaceSeat]?.avatar}
              size={64}
              happy
            />
            <h2 className="font-display font-bold text-2xl">Your Fleet is Hidden!</h2>
            <p className="text-xs text-[#6E685F]">
              Waiting for remaining captains ({seatMeta.filter((m) => waters[m.seat]?.placed).length}/{seatMeta.length} ready)...
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {seatMeta.map((m) => {
                const ready = waters[m.seat]?.placed;
                return (
                  <span
                    key={m.seat}
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold border ${
                      ready ? 'bg-[#E5F7EE] border-[#6CC49E]' : 'bg-[#F1ECE3] border-transparent text-[#6E685F]'
                    }`}
                  >
                    {m.avatar.name}: {ready ? 'Ready' : 'Placing'}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {phase === 'place' && (
          <div className="w-full flex flex-col lg:flex-row items-center justify-center gap-4">
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 text-sm font-display font-bold">
                <PicoBuddySvg
                  seat={myPlaceSeat}
                  avatar={waters[myPlaceSeat]?.avatar}
                  size={34}
                  happy
                />
                <span className="px-3 py-1 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/20">
                  {waters[myPlaceSeat]?.avatar.name}&apos;s Private Water ({draftShips.length}/4)
                </span>
              </div>

              <div
                className="w-[min(86vw,54dvh)] lg:w-[min(48vw,68dvh)] aspect-square rounded-3xl border-[3px] border-[#2B2825] bg-[#B7D7F5] p-2 grid grid-cols-8 grid-rows-8 gap-1 shadow-md"
                onMouseLeave={() => setHoverCell(null)}
              >
                {Array.from({ length: GRID_SIZE }).map((_, r) =>
                  Array.from({ length: GRID_SIZE }).map((__, c) => {
                    const placedShip = draftShips.find((s) =>
                      getShipCells(s).some((cell) => cell.r === r && cell.c === c),
                    );
                    const isPreview = previewCells.some((cell) => cell.r === r && cell.c === c);
                    const pTheme = getThemeForAvatar(waters[myPlaceSeat]?.avatar, myPlaceSeat);

                    let bg = (r + c) % 2 === 0 ? '#CBE3F9' : '#BBD8F4';
                    if (placedShip) bg = pTheme.solid;
                    if (isPreview) bg = previewValid ? '#6CC49E' : '#F28482';

                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onMouseEnter={() => setHoverCell({ r, c })}
                        onClick={() => handlePlaceCellClick(r, c)}
                        aria-label={`Water cell row ${r + 1} col ${c + 1}`}
                        style={{ backgroundColor: bg }}
                        className={`rounded-lg border transition cursor-pointer flex items-center justify-center ${
                          placedShip
                            ? 'border-[#2B2825] shadow-xs'
                            : 'border-[#2B2825]/15 hover:border-[#2B2825]/50'
                        }`}
                      >
                        {placedShip && (
                          <span className="w-2.5 h-2.5 rounded-full bg-[#FFFDF8]/80 border border-[#2B2825]/40" />
                        )}
                      </button>
                    );
                  }),
                )}
              </div>
            </div>

            <div className="w-full max-w-[360px] lg:w-72 bg-[#FFFDF8] rounded-3xl border-2 border-[#2B2825]/25 p-3.5 flex flex-col gap-2.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    setOrientation((o) => (o === 'H' ? 'V' : 'H'));
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#FAF7F2] border border-[#2B2825]/25 hover:border-[#2B2825] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rotate ({orientation === 'H' ? 'Horiz' : 'Vert'})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    setDraftShips(generateRandomFleet());
                  }}
                  aria-label="Randomize fleet placement"
                  className="py-2 px-3 rounded-xl bg-[#FAF7F2] border border-[#2B2825]/25 hover:border-[#2B2825] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Auto</span>
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                {FLEET_TEMPLATES.map((tpl) => {
                  const isPlaced = draftShips.some((s) => s.id === tpl.id);
                  const isSelected = selectedTplId === tpl.id;
                  const pTheme = getThemeForAvatar(waters[myPlaceSeat]?.avatar, myPlaceSeat);
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTplId(tpl.id)}
                      className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#FFFDF8] border-[#2B2825]'
                          : isPlaced
                            ? 'bg-[#E5F7EE] border-[#6CC49E]'
                            : 'bg-[#FAF7F2] border-[#2B2825]/15'
                      }`}
                    >
                      <span className="text-xs font-bold">{tpl.name}</span>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: tpl.length }).map((_, i) => (
                          <span
                            key={i}
                            className="w-3 h-3 rounded-xs border border-[#2B2825]"
                            style={{ backgroundColor: isPlaced ? pTheme.solid : '#D6CFC3' }}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={draftShips.length < FLEET_TEMPLATES.length}
                onClick={handleLockFleet}
                className={`w-full py-3 rounded-2xl border-2 border-[#2B2825] font-display font-bold text-sm transition ${
                  draftShips.length === FLEET_TEMPLATES.length
                    ? 'bg-[#6CC49E] text-[#2B2825] hover:brightness-95 cursor-pointer'
                    : 'bg-[#D6CFC3] text-[#6E685F] opacity-60 cursor-not-allowed'
                }`}
              >
                {draftShips.length < FLEET_TEMPLATES.length
                  ? `Place ${FLEET_TEMPLATES.length - draftShips.length} More Sub(s)`
                  : 'Lock Fleet & Continue'}
              </button>
            </div>
          </div>
        )}

        {(phase === 'battle' || phase === 'gameover') && inspectedWater && (
          <div className="w-full flex flex-col items-center gap-2.5">
            {/* Multi-Water Selector Bar: Pick ANY Rival's Ocean to Shoot */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-3xl">
              {rivalWaters.map((rw) => {
                const selected = inspectedWater.seat === rw.seat;
                const t = getThemeForAvatar(rw.avatar, rw.seat);
                const afloat = countAfloatShips(rw.ships);
                return (
                  <button
                    key={rw.seat}
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setSelectedTargetSeat(rw.seat);
                    }}
                    style={{ backgroundColor: selected ? t.soft : '#FFFDF8' }}
                    className={`px-3 py-1.5 rounded-2xl border-2 flex items-center gap-2 text-xs font-bold transition cursor-pointer ${
                      selected ? 'border-[#2B2825] shadow-sm scale-[1.03]' : 'border-[#2B2825]/20'
                    } ${rw.eliminated ? 'opacity-50' : ''}`}
                  >
                    <PicoBuddySvg seat={rw.seat} avatar={rw.avatar} size={22} happy={!rw.eliminated} />
                    <span>{rw.avatar.name}</span>
                    <span className="tabular-nums" style={{ color: t.ink }}>
                      {rw.eliminated ? 'Sunk' : `${afloat}/4`}
                    </span>
                    {selected && <Target className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>

            <div className="w-full flex flex-col lg:flex-row items-center justify-center gap-4">
              <div className="flex flex-col items-center gap-2">
                <span className="px-3.5 py-1 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/20 text-xs font-bold text-[#2B2825] shadow-xs text-center">
                  {battleMsg} · Targeting {inspectedWater.avatar.name}&apos;s Water
                </span>

                <div className="w-[min(86vw,52dvh)] lg:w-[min(46vw,66dvh)] aspect-square rounded-3xl border-[3px] border-[#2B2825] bg-[#B7D7F5] p-2 grid grid-cols-8 grid-rows-8 gap-1 shadow-md">
                  {Array.from({ length: GRID_SIZE }).map((_, r) =>
                    Array.from({ length: GRID_SIZE }).map((__, c) => {
                      const shot = inspectedWater.shots[r][c];
                      const sunkShipHere = inspectedWater.ships.find(
                        (s) =>
                          s.hits >= s.length &&
                          getShipCells(s).some((cell) => cell.r === r && cell.c === c),
                      );
                      let bg = (r + c) % 2 === 0 ? '#CBE3F9' : '#BBD8F4';
                      if (shot === 'miss') bg = '#FAF7F2';
                      if (shot === 'hit') bg = sunkShipHere ? '#9E3331' : '#F28482';

                      const canFire =
                        isMyTurnToShoot &&
                        shot === 'unknown' &&
                        !inspectedWater.eliminated &&
                        (!isOnline || !isCountingDown);

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          disabled={!canFire}
                          onClick={() => applyShotEvent(battleTurnSeat, inspectedWater.seat, r, c)}
                          aria-label={`Fire at ${inspectedWater.avatar.name} row ${r + 1} col ${c + 1} (${shot})`}
                          style={{ backgroundColor: bg }}
                          className={`rounded-lg border transition flex items-center justify-center ${
                            canFire
                              ? 'border-[#2B2825]/20 hover:bg-[#99C8F2] hover:border-[#2B2825] cursor-crosshair'
                              : 'border-[#2B2825]/25'
                          }`}
                        >
                          {shot === 'miss' && (
                            <span className="w-2.5 h-2.5 rounded-full bg-[#6BA4E8]/60" />
                          )}
                          {shot === 'hit' && (
                            <span className="w-3.5 h-3.5 rounded-full bg-[#FFFDF8] border-2 border-[#2B2825]" />
                          )}
                        </button>
                      );
                    }),
                  )}
                </div>
              </div>

              <div className="w-full max-w-[340px] lg:w-64 bg-[#FFFDF8] rounded-3xl border-2 border-[#2B2825]/20 p-3.5 flex flex-col gap-3 shadow-sm">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{inspectedWater.avatar.name}&apos;s Subs</span>
                  <span className="tabular-nums">
                    {inspectedWater.ships.filter((s) => s.hits >= s.length).length}/4 Sunk
                  </span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                  {inspectedWater.ships.map((s) => {
                    const sunk = s.hits >= s.length;
                    return (
                      <div
                        key={s.id}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                          sunk
                            ? 'bg-[#FCE8E6] border-[#F28482] text-[#9E3331] line-through'
                            : 'bg-[#FAF7F2] border-[#2B2825]/15'
                        }`}
                      >
                        <span>{s.name}</span>
                        <span>{s.length} cells</span>
                      </div>
                    );
                  })}
                </div>

                {ownWater && (
                  <>
                    {!isOnline && humanSeatOrder.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPeekOwnFleet((v) => !v)}
                        className="py-2 px-3 rounded-xl bg-[#FAF7F2] border border-[#2B2825]/20 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {peekOwnFleet ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{peekOwnFleet ? 'Hide My Fleet' : 'Peek My Fleet'}</span>
                      </button>
                    )}

                    {(isOnline || humanSeatOrder.length <= 1 || peekOwnFleet) && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-[#6E685F]">
                          {ownWater.avatar.name} Own Water Radar
                        </span>
                        <div className="w-full aspect-square rounded-xl border border-[#2B2825]/30 bg-[#CBE3F9] p-1 grid grid-cols-8 grid-rows-8 gap-0.5">
                          {Array.from({ length: GRID_SIZE }).map((_, r) =>
                            Array.from({ length: GRID_SIZE }).map((__, c) => {
                              const hasSub = ownWater.ships.some((s) =>
                                getShipCells(s).some((cell) => cell.r === r && cell.c === c),
                              );
                              const shot = ownWater.shots[r][c];
                              const pTheme = getThemeForAvatar(ownWater.avatar, ownWater.seat);
                              let bg = hasSub ? pTheme.solid : '#E6F0FC';
                              if (shot === 'hit') bg = '#9E3331';
                              else if (shot === 'miss') bg = '#FFFDF8';
                              return <div key={`${r}-${c}`} style={{ backgroundColor: bg }} className="rounded-[3px]" />;
                            }),
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
};

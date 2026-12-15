import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, RotateCw, Shuffle } from 'lucide-react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { AspectBoard } from '@/src/components/AspectBoard';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { SubmarineSvg } from '@/src/components/svg/SubmarineSvg';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  canPlaceShip,
  countAfloatShips,
  createEmptyShotsGrid,
  generateRandomFleet,
  getFleetTemplates,
  getShipCells,
  Orientation,
  pickBotCannonTarget,
  resolveCannonShot,
  SubShip,
} from '@/src/game/subHuntLogic';
import {
  AvatarProfile,
  GameMatchConfig,
  MatchSetupConfig,
  SpectatorSnapshot,
  SubHuntGridSize,
} from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';

export interface SubHuntOnlineRole {
  enabled: boolean;
  isHost: boolean;
  mySeat: number;
  memberSeats: number[];
  botSeats?: number[];
  memberAvatars?: Record<number, AvatarProfile>;
  gameConfig?: GameMatchConfig;
  sendAction: (action: unknown) => void;
  incomingAction: { seq: number; action: unknown } | null;
  subscribeActions?: (cb: (act: { seq: number; gameId: string; action: unknown }) => void) => () => void;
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

interface CannonballAnim {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  isHit: boolean;
  progress: number;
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
  const onlineMySeat = onlineRole?.mySeat ?? 0;
  const onlineIsHost = Boolean(onlineRole?.isHost);
  const memberSeatsKey = onlineRole?.memberSeats?.join(',') || '';
  const botSeatsKey = onlineRole?.botSeats?.join(',') || '';
  const onlineSend = onlineRole?.sendAction;
  const onlineSub = onlineRole?.subscribeActions;
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;

  const gridSize: SubHuntGridSize =
    onlineRole?.gameConfig?.subHuntGridSize || setup.gameConfig?.subHuntGridSize || 8;
  const fleetTemplates = useMemo(() => getFleetTemplates(gridSize), [gridSize]);

  const seatMeta = useMemo(() => {
    if (isOnline && onlineRole) {
      const mSeats = memberSeatsKey
        ? memberSeatsKey.split(',').map((s) => Number(s))
        : [0];
      const bSeats = botSeatsKey
        ? botSeatsKey.split(',').map((s) => Number(s))
        : [];
      const allSeats = Array.from(new Set([...mSeats, ...bSeats]))
        .sort((a, b) => a - b)
        .slice(0, 7);
      const botSet = new Set(bSeats);
      return allSeats.map((seat) => ({
        seat,
        isBot: botSet.has(seat),
        avatar: onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botSeatsKey, isOnline, memberSeatsKey, setup]);

  const humanSeatOrder = useMemo(
    () => seatMeta.filter((m) => !m.isBot).map((m) => m.seat),
    [seatMeta],
  );

  const buildInitialWaters = useCallback((): Record<number, CaptainWater> => {
    const map: Record<number, CaptainWater> = {};
    for (const m of seatMeta) {
      const autoShips = m.isBot ? generateRandomFleet(Math.random, gridSize) : [];
      map[m.seat] = {
        seat: m.seat,
        isBot: m.isBot,
        avatar: m.avatar,
        ships: autoShips,
        shots: createEmptyShotsGrid(gridSize),
        placed: m.isBot,
        eliminated: false,
      };
    }
    return map;
  }, [gridSize, seatMeta]);

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [waters, setWaters] = useState<Record<number, CaptainWater>>(buildInitialWaters);
  const [placingHumanIdx, setPlacingHumanIdx] = useState<number>(0);
  const [phase, setPhase] = useState<Phase>(() => {
    if (isOnline) return 'place';
    return humanSeatOrder.length <= 1 ? 'place' : 'privacy';
  });

  const [selectedTplId, setSelectedTplId] = useState<number>(0);
  const [orientation, setOrientation] = useState<Orientation>('H');
  const [hoverCell, setHoverCell] = useState<{ r: number; c: number } | null>(null);
  const [draftShips, setDraftShips] = useState<SubShip[]>([]);
  const [dragState, setDragState] = useState<{
    tplId: number;
    length: number;
    orientation: Orientation;
    clientX: number;
    clientY: number;
  } | null>(null);

  const [battleTurnSeat, setBattleTurnSeat] = useState<number>(() => seatMeta[0]?.seat ?? 0);
  const [winnerSeat, setWinnerSeat] = useState<number | null>(null);
  const [peekOwnFleet, setPeekOwnFleet] = useState<boolean>(false);
  const [cannonballs, setCannonballs] = useState<CannonballAnim[]>([]);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const placeGridRef = useRef<HTMLDivElement | null>(null);
  const cannonIdRef = useRef(0);
  const watersRef = useRef(waters);
  watersRef.current = waters;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const shellRef = useRef(shellStatus);
  shellRef.current = shellStatus;

  const myPlaceSeat = isOnline
    ? onlineMySeat
    : humanSeatOrder[placingHumanIdx] ?? 0;

  const resetGame = useCallback(() => {
    const fresh = buildInitialWaters();
    setWaters(fresh);
    setPlacingHumanIdx(0);
    setDraftShips([]);
    setSelectedTplId(0);
    setOrientation('H');
    setHoverCell(null);
    setDragState(null);
    setCannonballs([]);
    setBattleTurnSeat(seatMeta[0]?.seat ?? 0);
    setWinnerSeat(null);
    setPeekOwnFleet(false);
    setPhase(isOnline ? 'place' : humanSeatOrder.length <= 1 ? 'place' : 'privacy');
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [buildInitialWaters, humanSeatOrder.length, isOnline, seatMeta]);

  const lastActionSeqRef = useRef<number>(-1);
  const lastSpecJsonRef = useRef<string>('');

  useEffect(() => {
    if (!isOnline || !onlineIsHost || !onlineSendSnap) return;
    const entries = seatMeta.map((m) => {
      const w = waters[m.seat];
      const afloat = w ? countAfloatShips(w.ships) : fleetTemplates.length;
      return {
        seat: m.seat,
        name: m.avatar.name,
        scoreLabel: w?.placed ? `${afloat}/${fleetTemplates.length} afloat` : 'Placing',
        eliminated: Boolean(w?.eliminated),
      };
    });
    const payload = {
      title: 'Sub Hunt',
      summary: phase === 'battle' ? `${waters[battleTurnSeat]?.avatar.name || 'Captain'}'s turn` : 'Hiding fleets',
      entries,
    };
    const serialized = JSON.stringify(payload);
    if (serialized === lastSpecJsonRef.current) return;
    lastSpecJsonRef.current = serialized;
    onlineSendSnap(payload);
  }, [battleTurnSeat, fleetTemplates.length, isOnline, onlineIsHost, onlineSendSnap, phase, seatMeta, waters]);

  useEffect(() => {
    if (phase !== 'place') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'r') {
        setOrientation((o) => (o === 'H' ? 'V' : 'H'));
        setDragState((d) => (d ? { ...d, orientation: d.orientation === 'H' ? 'V' : 'H' } : d));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  // Unified pointer-based drag-and-drop over placement grid
  const clientPointToCell = useCallback(
    (clientX: number, clientY: number): { r: number; c: number } | null => {
      const el = placeGridRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const c = Math.max(0, Math.min(gridSize - 1, Math.floor(((clientX - rect.left) / rect.width) * gridSize)));
      const r = Math.max(0, Math.min(gridSize - 1, Math.floor(((clientY - rect.top) / rect.height) * gridSize)));
      return { r, c };
    },
    [gridSize],
  );

  const tryPlaceShip = useCallback(
    (tplId: number, r: number, c: number, orient: Orientation) => {
      const tpl = fleetTemplates.find((t) => t.id === tplId);
      if (!tpl) return false;
      const withoutSame = draftShips.filter((s) => s.id !== tpl.id);
      if (!canPlaceShip(withoutSame, r, c, tpl.length, orient, gridSize)) {
        return false;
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
          orientation: orient,
          hits: 0,
        },
      ];
      setDraftShips(nextShips);
      const nextUnplaced = fleetTemplates.find((t) => !nextShips.some((s) => s.id === t.id));
      if (nextUnplaced) setSelectedTplId(nextUnplaced.id);
      return true;
    },
    [draftShips, fleetTemplates, gridSize],
  );

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      setDragState((prev) =>
        prev ? { ...prev, clientX: e.clientX, clientY: e.clientY } : null,
      );
      setHoverCell(clientPointToCell(e.clientX, e.clientY));
    };

    const handleUp = (e: PointerEvent) => {
      const dropCell = clientPointToCell(e.clientX, e.clientY);
      if (dropCell) {
        tryPlaceShip(dragState.tplId, dropCell.r, dropCell.c, dragState.orientation);
      }
      setDragState(null);
      setHoverCell(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [clientPointToCell, dragState, tryPlaceShip]);

  const handlePlaceCellClick = (r: number, c: number) => {
    if (!isOnline && isCountingDown) return;
    // If clicking an existing placed ship and not placing a different one, select & rotate/pick up
    const existing = draftShips.find((s) =>
      getShipCells(s).some((cell) => cell.r === r && cell.c === c),
    );
    if (existing && selectedTplId !== existing.id) {
      setSelectedTplId(existing.id);
      setOrientation(existing.orientation);
      soundEngine.play('click');
      return;
    }
    if (!tryPlaceShip(selectedTplId, r, c, orientation)) {
      soundEngine.play('click');
    }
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

  useEffect(() => {
    if (!isOnline) return;
    if (phase !== 'place' && phase !== 'waiting-online') return;
    if (seatMeta.length === 0) return;
    if (seatMeta.every((m) => waters[m.seat]?.placed)) {
      setPhase('battle');
      setBattleTurnSeat(seatMeta[0].seat);
    }
  }, [isOnline, phase, seatMeta, waters]);

  const handleLockFleet = () => {
    if (draftShips.length < fleetTemplates.length) return;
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

    if (isOnline && onlineSend) {
      onlineSend({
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
      }
    }
  };

  // Cannonball animation loop
  useEffect(() => {
    if (cannonballs.length === 0) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setCannonballs((prev) =>
        prev
          .map((b) => ({ ...b, progress: b.progress + dt * 2.5 }))
          .filter((b) => b.progress < 1.15),
      );
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [cannonballs.length]);

  const launchCannonball = useCallback(
    (attackerSeat: number, targetSeat: number, r: number, c: number, isHit: boolean, color: string) => {
      const avatarEl = document.querySelector(`[data-subhunt-avatar="${attackerSeat}"]`);
      const cellEl = document.querySelector(`[data-subhunt-cell="${targetSeat}-${r}-${c}"]`);
      if (!avatarEl || !cellEl) return;
      const aRect = avatarEl.getBoundingClientRect();
      const cRect = cellEl.getBoundingClientRect();
      cannonIdRef.current += 1;
      setCannonballs((prev) => [
        ...prev,
        {
          id: cannonIdRef.current,
          fromX: aRect.left + aRect.width / 2,
          fromY: aRect.top + aRect.height / 2,
          toX: cRect.left + cRect.width / 2,
          toY: cRect.top + cRect.height / 2,
          color,
          isHit,
          progress: 0,
        },
      ]);
    },
    [],
  );

  const applyShotEvent = useCallback(
    (attackerSeat: number, targetSeat: number, r: number, c: number, fromRemote = false) => {
      if (shellRef.current !== 'playing' || phaseRef.current !== 'battle') return;
      if (attackerSeat === targetSeat) return;

      const curWaters = watersRef.current;
      const targetWater = curWaters[targetSeat];
      if (!targetWater || targetWater.eliminated) return;

      const targetShips = targetWater.ships.map((s) => ({ ...s }));
      const targetGrid = targetWater.shots.map((row) => [...row]);
      const result = resolveCannonShot(targetShips, targetGrid, r, c, gridSize);
      if (result.kind === 'already') return;

      const shooterTheme = getThemeForAvatar(curWaters[attackerSeat]?.avatar, attackerSeat);
      launchCannonball(
        attackerSeat,
        targetSeat,
        r,
        c,
        result.kind === 'hit' || result.kind === 'sunk',
        shooterTheme.solid,
      );

      const nextWaters: Record<number, CaptainWater> = {
        ...curWaters,
        [targetSeat]: {
          ...targetWater,
          ships: targetShips,
          shots: targetGrid,
          eliminated: result.allSunk,
        },
      };
      watersRef.current = nextWaters;
      setWaters(nextWaters);

      if (result.kind === 'miss') {
        soundEngine.play('splash');
        const nextTurn = getNextLivingSeat(attackerSeat, nextWaters);
        setPeekOwnFleet(false);
        setBattleTurnSeat(nextTurn);
      } else if (result.kind === 'hit') {
        soundEngine.play('bump');
      } else if (result.kind === 'sunk') {
        soundEngine.play('capture');
      }

      const survivors = seatMeta.filter((m) => !nextWaters[m.seat]?.eliminated);
      if (survivors.length <= 1) {
        soundEngine.play('win');
        setWinnerSeat(survivors[0]?.seat ?? attackerSeat);
        setPhase('gameover');
        window.setTimeout(() => setShellStatus('gameover'), 460);
      }

      if (!fromRemote && isOnline && onlineSend) {
        onlineSend({
          type: 'subhunt:shot',
          attackerSeat,
          targetSeat,
          r,
          c,
        });
      }
    },
    [getNextLivingSeat, gridSize, isOnline, launchCannonball, onlineSend, seatMeta],
  );

  const handleIncomingAction = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastActionSeqRef.current) return;
      lastActionSeqRef.current = seq;

      const act = rawAct as {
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
    },
    [applyShotEvent],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((incoming) => {
      if (incoming.gameId !== 'subhunt') return;
      handleIncomingAction(incoming.seq, incoming.action);
    });
  }, [handleIncomingAction, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleIncomingAction(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncomingAction, isOnline, onlineRole?.incomingAction, onlineSub]);

  const currentShooter = waters[battleTurnSeat];
  useEffect(() => {
    if (shellStatus !== 'playing' || phase !== 'battle') return;
    if (!isOnline && isCountingDown) return;
    if (!currentShooter?.isBot || currentShooter.eliminated) return;
    if (isOnline && !onlineIsHost) return;

    const timer = window.setTimeout(() => {
      const livingTargets = seatMeta
        .map((m) => waters[m.seat])
        .filter((w) => w && w.seat !== currentShooter.seat && !w.eliminated);
      if (livingTargets.length === 0) return;

      const chosenTarget = livingTargets.sort(
        (a, b) => countAfloatShips(a.ships) - countAfloatShips(b.ships),
      )[0];
      const cell = pickBotCannonTarget(chosenTarget.shots, Math.random, gridSize);
      applyShotEvent(currentShooter.seat, chosenTarget.seat, cell.r, cell.c);
    }, 680);

    return () => window.clearTimeout(timer);
  }, [
    applyShotEvent,
    currentShooter,
    gridSize,
    isCountingDown,
    isOnline,
    onlineIsHost,
    phase,
    seatMeta,
    shellStatus,
    waters,
  ]);

  const activeTplId = dragState?.tplId ?? selectedTplId;
  const activeOrient = dragState?.orientation ?? orientation;
  const activeTpl = fleetTemplates.find((t) => t.id === activeTplId);
  const previewValid =
    hoverCell && activeTpl
      ? canPlaceShip(
          draftShips.filter((s) => s.id !== activeTpl.id),
          hoverCell.r,
          hoverCell.c,
          activeTpl.length,
          activeOrient,
          gridSize,
        )
      : false;

  const isMyTurnToShoot =
    phase === 'battle' &&
    !currentShooter?.isBot &&
    (!isOnline || battleTurnSeat === onlineMySeat);

  const activeSeatForBg =
    phase === 'privacy' || phase === 'place' || phase === 'waiting-online'
      ? myPlaceSeat
      : battleTurnSeat;
  const activeCaptain = waters[activeSeatForBg];
  const activeTheme = getThemeForAvatar(activeCaptain?.avatar, activeSeatForBg);

  const gridTemplateStyle = useMemo(
    () => ({
      gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`,
      gridTemplateRows: `repeat(${gridSize}, minmax(0, 1fr))`,
    }),
    [gridSize],
  );

  const renderShipSpanStyle = (
    r: number,
    c: number,
    length: number,
    orient: Orientation,
  ): React.CSSProperties => {
    const pct = (val: number) => `${(val / gridSize) * 100}%`;
    return {
      left: pct(c),
      top: pct(r),
      width: pct(orient === 'H' ? length : 1),
      height: pct(orient === 'V' ? length : 1),
    };
  };

  // Minimal clean water panel — painted with avatar color + name + avatar next to it, zero extra cards!
  const renderWaterPanel = (captain: CaptainWater) => {
    const theme = getThemeForAvatar(captain.avatar, captain.seat);
    const isShooterOwnBoard = captain.seat === battleTurnSeat;
    const isOnlineViewerOwnBoard = isOnline && captain.seat === onlineMySeat;
    const canShootBoard =
      isMyTurnToShoot && !isShooterOwnBoard && !captain.eliminated && (!isOnline || !isCountingDown);
    const showSecretSubs =
      (isOnline && isOnlineViewerOwnBoard) ||
      (!isOnline && humanSeatOrder.length <= 1 && !captain.isBot) ||
      (!isOnline && peekOwnFleet && isShooterOwnBoard);

    const visibleShips = captain.ships.filter((s) => showSecretSubs || s.hits >= s.length);

    const boardWidthClass =
      seatMeta.length <= 2
        ? 'w-[min(86vw,54dvh)] md:w-[min(42vw,54dvh)] md:max-w-[460px]'
        : 'w-[min(86vw,44dvh)] md:w-[min(36vw,38dvh)] md:max-w-[380px]';

    return (
      <div
        key={captain.seat}
        className={`${boardWidthClass} flex flex-col items-center gap-2 transition-all duration-200 ${
          isShooterOwnBoard ? 'opacity-55 scale-[0.97]' : captain.eliminated ? 'opacity-50' : 'opacity-100'
        }`}
      >
        {/* Simple Name + Avatar Header next to their water */}
        <div className="w-full flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <div data-subhunt-avatar={captain.seat} className="shrink-0">
              <PicoBuddySvg
                seat={captain.seat}
                avatar={captain.avatar}
                isBot={captain.isBot}
                size={34}
                happy={!captain.eliminated}
              />
            </div>
            <span className="font-display font-bold text-base sm:text-lg text-[#2B2825] truncate">
              {captain.avatar.name}
            </span>
          </div>

          {!isOnline && humanSeatOrder.length > 1 && isShooterOwnBoard && (
            <button
              type="button"
              onClick={() => setPeekOwnFleet((v) => !v)}
              className="px-2 py-1 rounded-lg bg-[#FFFDF8]/80 border border-[#2B2825]/25 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {peekOwnFleet ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>{peekOwnFleet ? 'Hide' : 'Peek'}</span>
            </button>
          )}
        </div>

        {/* Avatar-Colored Water Grid */}
        <div
          style={{
            backgroundColor: theme.soft,
            borderColor: isShooterOwnBoard ? theme.border : '#2B2825',
          }}
          className="relative w-full aspect-square shrink-0 rounded-2xl border-[3px] p-1.5 shadow-sm"
        >
          <div
            style={gridTemplateStyle}
            className="relative w-full h-full grid gap-[2px]"
          >
            {Array.from({ length: gridSize }).map((_, r) =>
              Array.from({ length: gridSize }).map((__, c) => {
                const shot = captain.shots[r][c];
                const shipHere = captain.ships.find((s) =>
                  getShipCells(s).some((cell) => cell.r === r && cell.c === c),
                );
                const sunkShipHere = shipHere && shipHere.hits >= shipHere.length ? shipHere : null;

                const checkerBg =
                  (r + c) % 2 === 0
                    ? `${theme.solid}38`
                    : `${theme.solid}22`;
                let bg = checkerBg;
                if (shot === 'miss') bg = '#FFFDF8CC';
                if (shot === 'hit') bg = sunkShipHere ? '#9E3331D9' : '#F28482D9';

                const cellClickable = canShootBoard && shot === 'unknown';

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    data-subhunt-cell={`${captain.seat}-${r}-${c}`}
                    disabled={!cellClickable}
                    onClick={() => applyShotEvent(battleTurnSeat, captain.seat, r, c)}
                    aria-label={`Fire at ${captain.avatar.name} row ${r + 1} col ${c + 1} (${shot})`}
                    style={{ backgroundColor: bg }}
                    className={`relative z-10 rounded-md border transition flex items-center justify-center ${
                      cellClickable
                        ? 'border-[#2B2825]/20 hover:ring-2 hover:ring-[#2B2825] cursor-crosshair active:scale-95'
                        : 'border-[#2B2825]/10 cursor-default'
                    }`}
                  >
                    {shot === 'miss' && (
                      <span
                        style={{ backgroundColor: theme.ink }}
                        className="w-2 h-2 rounded-full opacity-55"
                      />
                    )}
                    {shot === 'hit' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FFFDF8] border border-[#2B2825]" />
                    )}
                  </button>
                );
              }),
            )}

            {/* Submarine SVGs drawn directly over water cells */}
            {visibleShips.length > 0 && (
              <div className="absolute inset-0 pointer-events-none z-20">
                {visibleShips.map((s) => (
                  <div
                    key={s.id}
                    style={renderShipSpanStyle(s.r, s.c, s.length, s.orientation)}
                    className="absolute p-[2px]"
                  >
                    <SubmarineSvg
                      length={s.length}
                      orientation={s.orientation}
                      theme={theme}
                      sunk={s.hits >= s.length}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const placeTheme = getThemeForAvatar(waters[myPlaceSeat]?.avatar, myPlaceSeat);

  return (
    <GameShell
      title="Sub Hunt"
      status={shellStatus}
      stageBg={activeTheme.soft}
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
          : `${countAfloatShips(waters[m.seat]?.ships || [])}/${fleetTemplates.length} afloat`,
      }))}
    >
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      {/* Flying Cannonball Overlay */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {cannonballs.map((cb) => {
          const t = Math.min(1, cb.progress);
          const curX = cb.fromX + (cb.toX - cb.fromX) * t;
          const arcLift = Math.sin(t * Math.PI) * -58;
          const curY = cb.fromY + (cb.toY - cb.fromY) * t + arcLift;
          const impacted = cb.progress >= 0.96;

          return impacted ? (
            <div
              key={cb.id}
              style={{
                left: cb.toX,
                top: cb.toY,
                borderColor: cb.isHit ? '#F28482' : '#FFFDF8',
                backgroundColor: cb.isHit ? '#F2848266' : '#FFFDF866',
              }}
              className="fixed w-10 h-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 scale-125 transition-transform"
            />
          ) : (
            <div
              key={cb.id}
              style={{
                left: curX,
                top: curY,
                boxShadow: `0 0 0 3px ${cb.color}`,
              }}
              className="fixed w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2B2825] border border-[#FFFDF8]"
            />
          );
        })}
      </div>

      {/* Floating Dragged Submarine Ghost */}
      {dragState && activeTpl && !hoverCell && (
        <div
          style={{
            left: dragState.clientX,
            top: dragState.clientY,
            width: dragState.orientation === 'H' ? dragState.length * 36 : 36,
            height: dragState.orientation === 'V' ? dragState.length * 36 : 36,
          }}
          className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none z-50 opacity-85"
        >
          <SubmarineSvg
            length={dragState.length}
            orientation={dragState.orientation}
            theme={placeTheme}
          />
        </div>
      )}

      <div className="w-full h-full max-w-6xl mx-auto px-3 pt-13 pb-6 flex flex-col items-center gap-4 overflow-y-auto">
        {phase === 'privacy' && (
          <div className="my-auto w-full max-w-md bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-6 text-center flex flex-col items-center gap-4 shadow-md animate-pico-pop">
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
                Pass the device privately so rivals cannot peek at your submarines ({placingHumanIdx + 1} of {humanSeatOrder.length}).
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
              Ready — Place Submarines
            </button>
          </div>
        )}

        {phase === 'waiting-online' && (
          <div className="my-auto w-full max-w-md bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-6 text-center flex flex-col items-center gap-3 shadow-md">
            <PicoBuddySvg
              seat={myPlaceSeat}
              avatar={waters[myPlaceSeat]?.avatar}
              size={64}
              happy
            />
            <h2 className="font-display font-bold text-2xl">Your Fleet is Hidden!</h2>
            <p className="text-xs text-[#6E685F]">
              Waiting for captains ({seatMeta.filter((m) => waters[m.seat]?.placed).length}/{seatMeta.length} ready)...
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
          <div className="my-auto w-full h-full min-h-0 flex flex-col lg:flex-row items-center justify-center gap-5">
            <div className="flex-1 w-full h-full min-w-0 min-h-0 flex flex-col items-center justify-center gap-2">
              <div className="shrink-0 flex items-center gap-2.5 text-sm font-display font-bold">
                <PicoBuddySvg
                  seat={myPlaceSeat}
                  avatar={waters[myPlaceSeat]?.avatar}
                  size={36}
                  happy
                />
                <span>
                  {waters[myPlaceSeat]?.avatar.name}&apos;s {gridSize}×{gridSize} Water ({draftShips.length}/{fleetTemplates.length})
                </span>
              </div>

              <AspectBoard
                aspectRatio={1}
                maxWidth={540}
                style={{ backgroundColor: placeTheme.soft }}
                className="rounded-3xl border-[3px] border-[#2B2825] p-2 shadow-md"
              >
                <div
                  ref={placeGridRef}
                  style={gridTemplateStyle}
                  onMouseLeave={() => !dragState && setHoverCell(null)}
                  className="relative w-full h-full grid gap-[2px]"
                >
                  {Array.from({ length: gridSize }).map((_, r) =>
                    Array.from({ length: gridSize }).map((__, c) => {
                      const bg =
                        (r + c) % 2 === 0
                          ? `${placeTheme.solid}38`
                          : `${placeTheme.solid}22`;

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          onMouseEnter={() => setHoverCell({ r, c })}
                          onClick={() => handlePlaceCellClick(r, c)}
                          aria-label={`Water cell row ${r + 1} col ${c + 1}`}
                          style={{ backgroundColor: bg }}
                          className="rounded-md border border-[#2B2825]/15 hover:border-[#2B2825]/50 transition cursor-pointer"
                        />
                      );
                    }),
                  )}

                  {/* Drag Preview Submarine SVG */}
                  {hoverCell && activeTpl && (
                    <div
                      style={{
                        ...renderShipSpanStyle(hoverCell.r, hoverCell.c, activeTpl.length, activeOrient),
                        backgroundColor: previewValid ? '#6CC49E44' : '#F2848255',
                      }}
                      className="absolute pointer-events-none z-20 rounded-xl p-[2px]"
                    >
                      <SubmarineSvg
                        length={activeTpl.length}
                        orientation={activeOrient}
                        theme={placeTheme}
                        ghost
                        sunk={!previewValid}
                      />
                    </div>
                  )}

                  {/* Placed Submarine SVGs (Draggable to Reposition) */}
                  {draftShips.map((s) => (
                    <div
                      key={s.id}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setSelectedTplId(s.id);
                        setOrientation(s.orientation);
                        setDragState({
                          tplId: s.id,
                          length: s.length,
                          orientation: s.orientation,
                          clientX: e.clientX,
                          clientY: e.clientY,
                        });
                      }}
                      style={{
                        ...renderShipSpanStyle(s.r, s.c, s.length, s.orientation),
                        touchAction: 'none',
                      }}
                      className="absolute z-30 p-[2px] cursor-grab active:cursor-grabbing"
                    >
                      <SubmarineSvg
                        length={s.length}
                        orientation={s.orientation}
                        theme={placeTheme}
                      />
                    </div>
                  ))}
                </div>
              </AspectBoard>
            </div>

            {/* Fleet Drag Dock */}
            <div className="w-full max-w-[360px] lg:w-76 bg-[#FFFDF8] rounded-3xl border-2 border-[#2B2825] p-4 flex flex-col gap-3 shadow-sm">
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
                    setDraftShips(generateRandomFleet(Math.random, gridSize));
                  }}
                  aria-label="Randomize fleet placement"
                  className="py-2 px-3 rounded-xl bg-[#FAF7F2] border border-[#2B2825]/25 hover:border-[#2B2825] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Auto</span>
                </button>
              </div>

              <div className="text-[11px] font-semibold text-[#6E685F] text-center">
                Drag any submarine onto your water (or tap a cell)
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
                {fleetTemplates.map((tpl) => {
                  const isPlaced = draftShips.some((s) => s.id === tpl.id);
                  const isSelected = selectedTplId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        soundEngine.play('click');
                        setSelectedTplId(tpl.id);
                        setDragState({
                          tplId: tpl.id,
                          length: tpl.length,
                          orientation,
                          clientX: e.clientX,
                          clientY: e.clientY,
                        });
                      }}
                      style={{ touchAction: 'none' }}
                      className={`px-3 py-2 rounded-2xl border-2 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none transition ${
                        isSelected
                          ? 'bg-[#FFFDF8] border-[#2B2825]'
                          : isPlaced
                            ? 'bg-[#E5F7EE] border-[#6CC49E]'
                            : 'bg-[#FAF7F2] border-[#2B2825]/15'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-[#2B2825]">{tpl.name}</div>
                        <div className="text-[10px] font-semibold text-[#6E685F]">
                          {isPlaced ? 'Placed (drag to move)' : `${tpl.length} cells`}
                        </div>
                      </div>
                      <div
                        style={{ width: tpl.length * 22, height: 22 }}
                        className="shrink-0"
                      >
                        <SubmarineSvg
                          length={tpl.length}
                          orientation="H"
                          theme={placeTheme}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={draftShips.length < fleetTemplates.length}
                onClick={handleLockFleet}
                className={`w-full py-3 rounded-2xl border-2 border-[#2B2825] font-display font-bold text-sm transition ${
                  draftShips.length === fleetTemplates.length
                    ? 'bg-[#6CC49E] text-[#2B2825] hover:brightness-95 cursor-pointer'
                    : 'bg-[#D6CFC3] text-[#6E685F] opacity-60 cursor-not-allowed'
                }`}
              >
                {draftShips.length < fleetTemplates.length
                  ? `Place ${fleetTemplates.length - draftShips.length} More Sub(s)`
                  : 'Lock Fleet & Start'}
              </button>
            </div>
          </div>
        )}

        {(phase === 'battle' || phase === 'gameover') && (
          <div className="w-full flex flex-col items-center gap-4 pb-6">
            {/* Simple Turn Indicator (no bloated outer cards) */}
            <div className="flex items-center gap-2.5 px-2">
              <PicoBuddySvg
                seat={battleTurnSeat}
                avatar={activeCaptain?.avatar}
                isBot={activeCaptain?.isBot}
                size={34}
                happy
              />
              <span className="font-display font-bold text-base sm:text-lg text-[#2B2825]">
                {activeCaptain?.avatar.name}&apos;s Turn
                {isOnline && battleTurnSeat === onlineMySeat ? ' (Your Turn)' : ''}
              </span>
            </div>

            {/* Clean Player Waters Grid: 2x2 on PC (scrolls for 5-7 online), scrollable column on mobile */}
            <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 justify-items-center">
              {seatMeta.map((m) => {
                const cap = waters[m.seat];
                return cap ? renderWaterPanel(cap) : null;
              })}
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { AspectBoard } from '@/src/components/AspectBoard';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import { MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { PartyOnlineRole } from '@/src/games/TankMazeGame';

interface SnapReflexProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

type SignalKind = 'wait' | 'decoy' | 'snap' | 'scored';

const MAX_SEATS = 7;
const TARGET_POINTS = 5;
const DECOY_WORDS = ['Hold On...', 'Nope! Triangle', 'Wait for Crown...', 'Decoy Star!'];

export const SnapReflexGame: React.FC<SnapReflexProps> = ({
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

  const activeIndices = useMemo(
    () => Array.from(seatConfig.activeSet).sort((a, b) => a - b),
    [seatConfig.activeSet],
  );

  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [signal, setSignal] = useState<SignalKind>('wait');
  const [bannerText, setBannerText] = useState('Eyes on the center card...');
  const [scores, setScores] = useState<number[]>(() => Array(MAX_SEATS).fill(0));
  const [winnerSeat, setWinnerSeat] = useState(0);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const signalRef = useRef<SignalKind>('wait');
  signalRef.current = signal;
  const scoresRef = useRef(scores);
  scoresRef.current = scores;
  const shellRef = useRef(shellStatus);
  shellRef.current = shellStatus;
  const lastSeqRef = useRef(-1);

  const onlineSend = onlineRole?.sendAction;
  const onlineSub = onlineRole?.subscribeActions;
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;

  const scheduleRef = useRef<number | null>(null);

  const startCycle = useCallback(() => {
    if (scheduleRef.current) window.clearTimeout(scheduleRef.current);
    signalRef.current = 'wait';
    setSignal('wait');
    setBannerText('Steady...');

    const scheduleStep = () => {
      if (shellRef.current !== 'playing') return;
      const roll = Math.random();
      if (roll < 0.38) {
        signalRef.current = 'decoy';
        setSignal('decoy');
        setBannerText(DECOY_WORDS[Math.floor(Math.random() * DECOY_WORDS.length)]);
        scheduleRef.current = window.setTimeout(scheduleStep, 900 + Math.random() * 700);
      } else {
        signalRef.current = 'snap';
        setSignal('snap');
        setBannerText('SNAP NOW!!');
        soundEngine.play('pop');
      }
    };

    scheduleRef.current = window.setTimeout(scheduleStep, 1100 + Math.random() * 1400);
  }, []);

  const resetMatch = useCallback(() => {
    const fresh = Array(MAX_SEATS).fill(0);
    scoresRef.current = fresh;
    setScores(fresh);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
    if (isHostSim) startCycle();
  }, [isHostSim, startCycle]);

  useEffect(() => {
    if (isHostSim && !isCountingDown) startCycle();
    return () => {
      if (scheduleRef.current) window.clearTimeout(scheduleRef.current);
    };
  }, [isCountingDown, isHostSim, startCycle]);

  const handleSeatSnap = useCallback(
    (seat: number, fromRemote = false) => {
      if (shellRef.current !== 'playing' || (!isOnline && isCountingDown)) return;
      if (isOnline && !fromRemote && onlineRole && seat !== onlineRole.mySeat) return;

      if (isOnline && !isHostSim && onlineSend) {
        onlineSend({ type: 'rx:press', seat });
        return;
      }

      if (signalRef.current === 'scored') return;
      const av = seatConfig.avatars[seat];

      if (signalRef.current === 'snap') {
        signalRef.current = 'scored';
        setSignal('scored');
        const next = [...scoresRef.current];
        next[seat] = (next[seat] || 0) + 1;
        scoresRef.current = next;
        setScores(next);
        setBannerText(`${av.name} snapped first! (+1)`);
        soundEngine.play('capture');

        if (next[seat] >= TARGET_POINTS) {
          setWinnerSeat(seat);
          soundEngine.play('win');
          if (isOnline && onlineSend) {
            onlineSend({ type: 'rx:win', winnerSeat: seat, scores: next });
          }
          window.setTimeout(() => setShellStatus('gameover'), 460);
        } else {
          if (isOnline && onlineSend) {
            onlineSend({ type: 'rx:state', signal: 'scored', banner: `${av.name} snapped first! (+1)`, scores: next });
          }
          scheduleRef.current = window.setTimeout(startCycle, 1200);
        }
      } else {
        // False start
        const next = [...scoresRef.current];
        next[seat] = Math.max(0, (next[seat] || 0) - 1);
        scoresRef.current = next;
        setScores(next);
        soundEngine.play('splash');
        setBannerText(`${av.name} jumped early! (-1)`);
        if (isOnline && onlineSend) {
          onlineSend({ type: 'rx:state', signal: signalRef.current, banner: `${av.name} jumped early! (-1)`, scores: next });
        }
      }
    },
    [isCountingDown, isHostSim, isOnline, onlineRole, onlineSend, seatConfig.avatars, startCycle],
  );

  // Sync host state changes to online guests
  useEffect(() => {
    if (!isOnline || !isHostSim || !onlineSend) return;
    if (signal === 'scored') return;
    onlineSend({ type: 'rx:state', signal, banner: bannerText, scores: scoresRef.current });
  }, [bannerText, isHostSim, isOnline, onlineSend, signal]);

  useEffect(() => {
    if (!isOnline || !isHostSim || !onlineSendSnap) return;
    onlineSendSnap({
      title: 'Snap Reflex',
      summary: bannerText,
      entries: activeIndices.map((seat) => ({
        seat,
        name: seatConfig.avatars[seat].name,
        scoreLabel: `${scores[seat] || 0}/${TARGET_POINTS} pts`,
      })),
    });
  }, [activeIndices, bannerText, isHostSim, isOnline, onlineSendSnap, scores, seatConfig.avatars]);

  // Bot reaction trigger
  useEffect(() => {
    if (!isHostSim || shellStatus !== 'playing' || signal !== 'snap') return;
    const bots = activeIndices.filter((s) => seatConfig.botSet.has(s));
    if (bots.length === 0) return;
    const chosenBot = bots[Math.floor(Math.random() * bots.length)];
    const timer = window.setTimeout(() => {
      if (signalRef.current === 'snap') handleSeatSnap(chosenBot);
    }, 340 + Math.random() * 260);
    return () => window.clearTimeout(timer);
  }, [activeIndices, handleSeatSnap, isHostSim, seatConfig.botSet, shellStatus, signal]);

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (isOnline && onlineRole) {
        if (['KeyQ', 'KeyW', 'Space', 'ArrowUp', 'ControlRight'].includes(e.code)) {
          e.preventDefault();
          handleSeatSnap(onlineRole.mySeat);
        }
        return;
      }
      if (e.code === 'KeyQ' || e.code === 'KeyW') handleSeatSnap(0);
      if (e.code === 'KeyR' || e.code === 'KeyT') handleSeatSnap(1);
      if (e.code === 'KeyU' || e.code === 'KeyI') handleSeatSnap(2);
      if (e.code === 'ControlRight' || e.code === 'ArrowUp') {
        e.preventDefault();
        handleSeatSnap(3);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSeatSnap, isOnline, onlineRole]);

  const handleNet = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastSeqRef.current) return;
      lastSeqRef.current = seq;
      const act = rawAct as {
        type?: string;
        seat?: number;
        signal?: SignalKind;
        banner?: string;
        scores?: number[];
        winnerSeat?: number;
      };
      if (act?.type === 'rx:press' && typeof act.seat === 'number' && isHostSim) {
        handleSeatSnap(act.seat, true);
      } else if (act?.type === 'rx:state' && !isHostSim) {
        if (act.signal) {
          signalRef.current = act.signal;
          setSignal(act.signal);
        }
        if (act.banner) setBannerText(act.banner);
        if (Array.isArray(act.scores)) setScores(act.scores);
      } else if (act?.type === 'rx:win' && !isHostSim) {
        if (Array.isArray(act.scores)) setScores(act.scores);
        if (typeof act.winnerSeat === 'number') setWinnerSeat(act.winnerSeat);
        soundEngine.play('win');
        setShellStatus('gameover');
      }
    },
    [handleSeatSnap, isHostSim],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((inc) => {
      if (inc.gameId !== 'reaction') return;
      handleNet(inc.seq, inc.action);
    });
  }, [handleNet, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleNet(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleNet, isOnline, onlineRole?.incomingAction, onlineSub]);

  const tapSeats = useMemo(() => {
    if (isOnline && onlineRole) return [onlineRole.mySeat];
    return activeIndices.filter((s) => !seatConfig.botSet.has(s));
  }, [activeIndices, isOnline, onlineRole, seatConfig.botSet]);

  return (
    <GameShell
      title="Snap Reflex"
      status={shellStatus}
      stageBg={signal === 'snap' ? '#FDF5DC' : '#F1EBFC'}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline && !isHostSim ? onExit() : resetMatch())}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat}
      winnerAvatar={seatConfig.avatars[winnerSeat]}
      outcomeTitle={`${seatConfig.avatars[winnerSeat]?.name || 'Buddy'} Has Lightning Reflexes!`}
      outcomeSubtitle={`First to ${TARGET_POINTS} golden snaps!`}
      stats={activeIndices.map((seat) => ({
        label: seatConfig.avatars[seat].name,
        value: `${scores[seat] || 0}/${TARGET_POINTS} pts`,
      }))}
    >
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="w-full h-full min-h-0 max-w-4xl mx-auto px-4 pt-14 pb-6 flex flex-col items-center justify-center gap-3">
        {/* Scoreboard Strip */}
        <div className="shrink-0 flex flex-wrap justify-center gap-2">
          {activeIndices.map((seat) => {
            const av = seatConfig.avatars[seat];
            const theme = getThemeForAvatar(av, seat);
            return (
              <div
                key={seat}
                style={{ backgroundColor: theme.soft, borderColor: theme.solid }}
                className="px-3 py-1.5 rounded-2xl border-2 flex items-center gap-2"
              >
                <PicoBuddySvg seat={seat} avatar={av} isBot={seatConfig.botSet.has(seat)} size={24} />
                <span className="font-display font-bold text-xs text-[#2B2825]">
                  {av.name}: {scores[seat] || 0}/{TARGET_POINTS}
                </span>
              </div>
            );
          })}
        </div>

        {/* Center Spotlight Card */}
        <AspectBoard
          aspectRatio={4 / 3}
          maxWidth={448}
          className={`rounded-3xl border-[4px] border-[#2B2825] shadow-lg flex flex-col items-center justify-center p-5 text-center transition-colors ${
            signal === 'snap'
              ? 'bg-[#F2C14E] animate-pico-pop'
              : signal === 'decoy'
                ? 'bg-[#FCE8E6]'
                : signal === 'scored'
                  ? 'bg-[#E5F7EE]'
                  : 'bg-[#FFFDF8]'
          }`}
        >
          <div className="text-4xl sm:text-5xl mb-2">
            {signal === 'snap' ? '⚡' : signal === 'decoy' ? '🔺' : signal === 'scored' ? '🎉' : '👀'}
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#2B2825]">
            {bannerText}
          </h2>
          <p className="text-xs font-semibold text-[#4C4740] mt-2">
            Only hit your button when SNAP NOW!! flashes!
          </p>
        </AspectBoard>

        {/* Tap Pads */}
        <div className="shrink-0 flex flex-wrap justify-center gap-3 w-full">
          {tapSeats.map((seat) => {
            const av = seatConfig.avatars[seat];
            const theme = getThemeForAvatar(av, seat);
            return (
              <button
                key={seat}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleSeatSnap(seat);
                }}
                style={{ backgroundColor: theme.solid, touchAction: 'none' }}
                className="min-h-[64px] min-w-[160px] px-6 py-3 rounded-2xl border-[3px] border-[#2B2825] font-display font-bold text-base flex items-center justify-center gap-2.5 shadow-sm active:scale-95 cursor-pointer select-none"
              >
                <PicoBuddySvg seat={seat} avatar={av} size={34} happy={signal === 'snap'} />
                <span>SNAP! ({av.name})</span>
              </button>
            );
          })}
        </div>
      </div>
    </GameShell>
  );
};

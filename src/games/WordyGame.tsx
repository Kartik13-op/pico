import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CornerDownLeft, Delete, EyeOff, Lock, Shuffle } from 'lucide-react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnCornerOverlay } from '@/src/components/TurnCornerOverlay';
import { AspectBoard } from '@/src/components/AspectBoard';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  evaluateGuess,
  isValidGuessWord,
  LetterStatus,
  mergeKeyboardStatus,
  pickRandomWord,
} from '@/src/game/wordyLogic';
import { WordyMyBoardState } from '@/src/hooks/useOnlineRoom';
import { MatchSetupConfig, WordyOnlineRoomState } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';

interface WordyOnlineRole {
  enabled: boolean;
  isHost: boolean;
  mySeat: number;
  wordyState: WordyOnlineRoomState | null;
  myBoard: WordyMyBoardState | null;
  invalidMsg: string;
  onSetupWord: (mode: 'custom' | 'random', word?: string) => void;
  onSubmitGuess: (guess: string) => void;
  onForceResults: () => void;
}

interface WordyProps {
  setup?: MatchSetupConfig;
  onlineRole?: WordyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

const KEY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

const STREAK_STORAGE_KEY = 'pico_wordy_stats_v1';

interface WordyStats {
  wins: number;
  streak: number;
  bestStreak: number;
}

function loadStats(): WordyStats {
  try {
    const raw = localStorage.getItem(STREAK_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as WordyStats;
  } catch {
    // ignore storage errors
  }
  return { wins: 0, streak: 0, bestStreak: 0 };
}

function saveStats(stats: WordyStats) {
  try {
    localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export const WordyGame: React.FC<WordyProps> = ({
  setup,
  onlineRole,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);
  const mySeat = isOnline ? onlineRole?.mySeat ?? 0 : 0;

  const p1Avatar = useMemo(() => getSeatAvatar(setup, mySeat), [setup, mySeat]);
  const p1Theme = useMemo(() => getThemeForAvatar(p1Avatar, mySeat), [p1Avatar, mySeat]);

  const [target, setTarget] = useState<string>(() => pickRandomWord());
  const [guesses, setGuesses] = useState<string[]>([]);
  const [evaluations, setEvaluations] = useState<LetterStatus[][]>([]);
  const [current, setCurrent] = useState<string>('');
  const [keyStates, setKeyStates] = useState<Record<string, LetterStatus>>({});
  const [shakeRow, setShakeRow] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [won, setWon] = useState<boolean>(false);
  const [stats, setStats] = useState<WordyStats>(() => loadStats());
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  // Online Host custom word input
  const [customWordInput, setCustomWordInput] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 1800);
  }, []);

  // React to online server invalid-word responses
  useEffect(() => {
    if (isOnline && onlineRole?.invalidMsg) {
      soundEngine.play('click');
      setShakeRow(true);
      showToast(onlineRole.invalidMsg);
      window.setTimeout(() => setShakeRow(false), 360);
    }
  }, [isOnline, onlineRole?.invalidMsg, showToast]);

  // Clear local current typed row whenever online guesses count advances
  const onlineGuesses = onlineRole?.myBoard?.guesses || [];
  const onlineRows = onlineRole?.myBoard?.rows || [];
  const onlineFinished = Boolean(onlineRole?.myBoard?.finished);

  useEffect(() => {
    if (isOnline) {
      setCurrent('');
    }
  }, [isOnline, onlineGuesses.length]);

  const onlineKeyStates = useMemo(() => {
    if (!isOnline) return keyStates;
    let merged: Record<string, LetterStatus> = {};
    onlineGuesses.forEach((g, idx) => {
      const row = onlineRows[idx];
      if (row) {
        merged = mergeKeyboardStatus(merged, g, row);
      }
    });
    return merged;
  }, [isOnline, keyStates, onlineGuesses, onlineRows]);

  const resetGame = useCallback(() => {
    if (isOnline) {
      onExit();
      return;
    }
    setTarget(pickRandomWord());
    setGuesses([]);
    setEvaluations([]);
    setCurrent('');
    setKeyStates({});
    setShakeRow(false);
    setToast('');
    setWon(false);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, [isOnline, onExit]);

  const submitGuess = useCallback(() => {
    if (shellStatus !== 'playing') return;
    if (!isOnline && isCountingDown) return;
    if (isOnline && (onlineRole?.wordyState?.phase !== 'play' || onlineFinished)) return;

    if (current.length < 5) {
      soundEngine.play('click');
      setShakeRow(true);
      showToast('Enter 5 letters');
      window.setTimeout(() => setShakeRow(false), 360);
      return;
    }

    if (isOnline) {
      soundEngine.play('pop');
      onlineRole?.onSubmitGuess(current);
      return;
    }

    if (!isValidGuessWord(current)) {
      soundEngine.play('click');
      setShakeRow(true);
      showToast('Try a real 5-letter word');
      window.setTimeout(() => setShakeRow(false), 360);
      return;
    }

    const evalRow = evaluateGuess(current, target);
    const nextGuesses = [...guesses, current];
    const nextEvals = [...evaluations, evalRow];

    setGuesses(nextGuesses);
    setEvaluations(nextEvals);
    setKeyStates((prev) => mergeKeyboardStatus(prev, current, evalRow));
    setCurrent('');

    const isWin = evalRow.every((s) => s === 'correct');
    if (isWin) {
      soundEngine.play('win');
      const nextStats: WordyStats = {
        wins: stats.wins + 1,
        streak: stats.streak + 1,
        bestStreak: Math.max(stats.bestStreak, stats.streak + 1),
      };
      setStats(nextStats);
      saveStats(nextStats);
      setWon(true);
      window.setTimeout(() => setShellStatus('gameover'), 420);
    } else if (nextGuesses.length >= 6) {
      soundEngine.play('lose');
      const nextStats: WordyStats = {
        wins: stats.wins,
        streak: 0,
        bestStreak: stats.bestStreak,
      };
      setStats(nextStats);
      saveStats(nextStats);
      setWon(false);
      window.setTimeout(() => setShellStatus('gameover'), 420);
    } else {
      soundEngine.play('pop');
    }
  }, [
    current,
    evaluations,
    guesses,
    isCountingDown,
    isOnline,
    onlineFinished,
    onlineRole,
    shellStatus,
    showToast,
    stats,
    target,
  ]);

  const handleKeyInput = useCallback(
    (key: string) => {
      if (shellStatus !== 'playing') return;
      if (!isOnline && isCountingDown) return;
      if (isOnline && (onlineRole?.wordyState?.phase !== 'play' || onlineFinished)) return;

      if (key === 'ENTER') {
        submitGuess();
        return;
      }
      if (key === 'BACK' || key === 'BACKSPACE') {
        if (current.length > 0) {
          soundEngine.play('click');
          setCurrent((prev) => prev.slice(0, -1));
        }
        return;
      }
      if (/^[A-Z]$/.test(key) && current.length < 5) {
        soundEngine.play('click');
        setCurrent((prev) => prev + key);
      }
    },
    [current.length, isCountingDown, isOnline, onlineFinished, onlineRole?.wordyState?.phase, shellStatus, submitGuess],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (shellStatus !== 'playing') return;
      if (!isOnline && isCountingDown) return;
      if (isOnline && (onlineRole?.wordyState?.phase !== 'play' || onlineFinished)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (k === 'ENTER') {
        e.preventDefault();
        handleKeyInput('ENTER');
      } else if (k === 'BACKSPACE') {
        e.preventDefault();
        handleKeyInput('BACK');
      } else if (/^[A-Z]$/.test(k)) {
        handleKeyInput(k);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKeyInput, isCountingDown, isOnline, onlineFinished, onlineRole?.wordyState?.phase, shellStatus]);

  const tileStyle = (status: LetterStatus): string => {
    switch (status) {
      case 'correct':
        return 'bg-[#6CC49E] border-[#2B2825] text-[#2B2825]';
      case 'present':
        return 'bg-[#F2C14E] border-[#2B2825] text-[#2B2825]';
      case 'absent':
        return 'bg-[#D6CFC3] border-[#B8B0A3] text-[#4C4740]';
      case 'tbd':
        return 'bg-[#FFFDF8] border-[#2B2825] text-[#2B2825] animate-pico-pop';
      default:
        return 'bg-[#FFFDF8]/85 border-[#2B2825]/20 text-[#2B2825]';
    }
  };

  const keyStyle = (status?: LetterStatus): string => {
    switch (status) {
      case 'correct':
        return 'bg-[#6CC49E] border-[#2B2825] text-[#2B2825]';
      case 'present':
        return 'bg-[#F2C14E] border-[#2B2825] text-[#2B2825]';
      case 'absent':
        return 'bg-[#D6CFC3] border-[#B8B0A3] text-[#6E685F]';
      default:
        return 'bg-[#FFFDF8] border-[#2B2825]/20 text-[#2B2825] hover:bg-[#F1ECE3]';
    }
  };

  const wordyState = onlineRole?.wordyState;
  const activeGuesses = isOnline ? onlineGuesses : guesses;
  const activeEvals = isOnline ? onlineRows : evaluations;
  const activeKeys = isOnline ? onlineKeyStates : keyStates;

  // Online Setup Phase UI
  if (isOnline && (!wordyState || wordyState.phase === 'setup')) {
    const cleanCustom = customWordInput.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
    return (
      <GameShell
        title="Online Wordy"
        status={shellStatus}
        stageBg={p1Theme.soft}
        onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
        onRestart={onExit}
        onExit={onExit}
        musicOn={musicOn}
        sfxOn={sfxOn}
        onToggleMusic={onToggleMusic}
        onToggleSfx={onToggleSfx}
      >
        <div className="w-full max-w-lg mx-auto px-4 pt-12 pb-8 flex flex-col items-center justify-center">
          <div className="w-full bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-6 sm:p-8 flex flex-col gap-5 shadow-sm">
            <div className="flex items-center gap-3">
              <PicoBuddySvg seat={mySeat} avatar={p1Avatar} size={46} happy />
              <div>
                <h1 className="font-display font-bold text-2xl">Online Wordy (7P)</h1>
                <p className="text-xs text-[#6E685F]">
                  {onlineRole?.isHost
                    ? 'Write a secret 5-letter word or choose a blind random word nobody knows.'
                    : 'Waiting for the host to set the secret 5-letter word...'}
                </p>
              </div>
            </div>

            {onlineRole?.isHost ? (
              <div className="flex flex-col gap-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (cleanCustom.length !== 5) return;
                    soundEngine.play('pop');
                    onlineRole.onSetupWord('custom', cleanCustom);
                  }}
                  className="bg-[#FAF7F2] rounded-2xl border-2 border-[#2B2825]/20 p-4 flex flex-col gap-3"
                >
                  <label htmlFor="wordy-custom-secret" className="text-xs font-bold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Write Your Own Secret 5-Letter Word</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="wordy-custom-secret"
                      type="text"
                      maxLength={5}
                      value={cleanCustom}
                      onChange={(e) => setCustomWordInput(e.target.value)}
                      placeholder="APPLE"
                      className="flex-1 px-4 py-2.5 rounded-xl bg-[#FFFDF8] border-2 border-[#2B2825] font-mono font-bold text-lg tracking-widest uppercase focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={cleanCustom.length !== 5}
                      className="px-4 py-2.5 rounded-xl bg-[#6CC49E] disabled:opacity-50 border-2 border-[#2B2825] font-display font-bold text-sm cursor-pointer"
                    >
                      Start Word
                    </button>
                  </div>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('pop');
                    onlineRole.onSetupWord('random');
                  }}
                  className="w-full py-3.5 px-5 rounded-2xl bg-[#F2C14E] border-2 border-[#2B2825] font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer hover:brightness-95"
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Pick Blind Random Word (Nobody Knows!)</span>
                </button>
              </div>
            ) : (
              <div className="bg-[#FAF7F2] rounded-2xl border border-[#2B2825]/15 p-5 text-center flex flex-col items-center gap-2">
                <EyeOff className="w-6 h-6 text-[#6E685F]" />
                <p className="font-display font-bold text-base">Host is picking the word...</p>
                <p className="text-xs text-[#6E685F]">
                  Everyone plays at the same time once the round starts.
                </p>
              </div>
            )}
          </div>
        </div>
      </GameShell>
    );
  }

  // Online Final Results Phase UI
  if (isOnline && wordyState?.phase === 'results') {
    const sorted = [...wordyState.progress].sort((a, b) => {
      if (a.won !== b.won) return a.won ? -1 : 1;
      return a.guessesCount - b.guessesCount;
    });

    return (
      <GameShell
        title="Online Wordy Results"
        status={shellStatus}
        stageBg="#FAF7F2"
        onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
        onRestart={onExit}
        onExit={onExit}
        musicOn={musicOn}
        sfxOn={sfxOn}
        onToggleMusic={onToggleMusic}
        onToggleSfx={onToggleSfx}
      >
        <div className="w-full h-full max-w-4xl mx-auto px-4 pt-14 pb-12 overflow-y-auto flex flex-col gap-4">
          <div className="bg-[#E5F7EE] border-2 border-[#2B2825] rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase text-[#1E5E42]">Round Complete · Secret Word</span>
              <h1 className="font-display font-bold text-3xl tracking-widest mt-0.5">
                {wordyState.targetWordKnown || '?????'}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onExit();
              }}
              className="px-5 py-2.5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] font-display font-bold text-sm cursor-pointer"
            >
              Back to Room Lobby
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-6">
            {sorted.map((p, idx) => {
              const t = getThemeForAvatar(p.avatar, p.seat);
              return (
                <div
                  key={p.memberId}
                  style={{ backgroundColor: t.soft }}
                  className="rounded-3xl border-2 border-[#2B2825] p-4 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PicoBuddySvg seat={p.seat} avatar={p.avatar} size={36} happy={p.won} />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-base truncate">{p.name}</div>
                        <div className="text-xs font-bold" style={{ color: t.ink }}>
                          {p.won ? `Solved in ${p.guessesCount}/6` : `Missed (${p.guessesCount}/6)`}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-sm">#{idx + 1}</span>
                  </div>

                  {/* Mini tile grid */}
                  <div className="flex flex-col gap-1 bg-[#FFFDF8] rounded-2xl p-2.5 border border-[#2B2825]/15">
                    {p.rows.length === 0 ? (
                      <span className="text-[11px] text-[#6E685F] text-center py-2">No guesses</span>
                    ) : (
                      p.rows.map((r, rIdx) => (
                        <div key={rIdx} className="grid grid-cols-5 gap-1">
                          {r.map((cell, cIdx) => (
                            <span
                              key={cIdx}
                              className={`h-4 rounded-sm ${
                                cell === 'correct'
                                  ? 'bg-[#6CC49E]'
                                  : cell === 'present'
                                    ? 'bg-[#F2C14E]'
                                    : 'bg-[#D6CFC3]'
                              }`}
                            />
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </GameShell>
    );
  }

  return (
    <GameShell
      title={isOnline ? 'Online Wordy' : 'Wordy'}
      status={shellStatus}
      stageBg={p1Theme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={resetGame}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={won ? 0 : undefined}
      winnerAvatar={won ? p1Avatar : undefined}
      outcomeTitle={won ? `${p1Avatar.name} Solved It!` : `Word was ${target}`}
      outcomeSubtitle={
        won
          ? `Cracked in ${guesses.length} of 6 guesses.`
          : 'Fresh word ready whenever you are.'
      }
      stats={[
        { label: 'Guesses', value: `${guesses.length}/6` },
        { label: 'Current Streak', value: stats.streak },
        { label: 'Best Streak', value: stats.bestStreak },
        { label: 'Total Wins', value: stats.wins },
      ]}
    >
      {!isOnline && (
        <>
          <TurnCornerOverlay
            players={[{ seat: 0, avatar: p1Avatar, detail: `Streak ${stats.streak}` }]}
            activeSeat={0}
          />
          <CountdownOverlay countLabel={countLabel} />
        </>
      )}

      <div className="w-full h-full max-w-5xl mx-auto px-3 pt-12 pb-3 flex flex-col justify-center gap-2 overflow-y-auto">
        {isOnline && onlineFinished ? (
          <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-5 text-center flex flex-col items-center gap-2 my-auto max-w-md mx-auto">
            <p className="font-display font-bold text-xl">
              {onlineRole?.myBoard?.won
                ? `Nice! Solved in ${onlineGuesses.length}/6!`
                : 'Out of guesses for this round!'}
            </p>
            <p className="text-xs text-[#6E685F]">
              Waiting for everyone else to finish before revealing the word and standings.
            </p>
            {onlineRole?.isHost && (
              <button
                type="button"
                onClick={onlineRole.onForceResults}
                className="mt-1 px-4 py-2 rounded-xl bg-[#F2C14E] border-2 border-[#2B2825] font-display font-bold text-xs cursor-pointer"
              >
                Host: Reveal Results Now
              </button>
            )}
          </div>
        ) : (
          <div className="w-full h-full min-h-0 grid grid-cols-1 min-[560px]:grid-cols-2 gap-4 lg:gap-7 items-center my-auto">
            {/* Left Horizontal Part: 5x6 Letter Grid */}
            <div className="w-full h-full min-h-0 flex flex-col items-center justify-center">
              <AspectBoard aspectRatio={5 / 6} maxWidth={330}>
                <div
                  className="grid grid-rows-6 gap-1.5 sm:gap-2 w-full h-full"
                  aria-label="Wordy letter grid"
                >
                  {Array.from({ length: 6 }).map((_, rowIdx) => {
                    const isSubmitted = rowIdx < activeGuesses.length;
                    const isCurrent = rowIdx === activeGuesses.length && !onlineFinished;
                    const rowWord = isSubmitted ? activeGuesses[rowIdx] : isCurrent ? current : '';

                    return (
                      <div
                        key={rowIdx}
                        className={`grid grid-cols-5 gap-1.5 sm:gap-2 ${
                          isCurrent && shakeRow ? 'animate-pico-shake' : ''
                        }`}
                      >
                        {Array.from({ length: 5 }).map((__, colIdx) => {
                          const char = rowWord[colIdx] || '';
                          const status: LetterStatus = isSubmitted
                            ? activeEvals[rowIdx][colIdx]
                            : char
                              ? 'tbd'
                              : 'empty';

                          return (
                            <div
                              key={colIdx}
                              className={`aspect-square rounded-2xl border-2 flex items-center justify-center font-display font-bold text-xl sm:text-2xl transition-colors duration-200 ${tileStyle(
                                status,
                              )}`}
                            >
                              {char}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </AspectBoard>
            </div>

            {/* Right Horizontal Part: Stats / Online Progress + Virtual Keyboard */}
            <div className="w-full flex flex-col items-center justify-center gap-3">
              {isOnline && wordyState ? (
                <div className="w-full flex flex-col items-center gap-2">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {wordyState.progress.map((p) => {
                      const t = getThemeForAvatar(p.avatar, p.seat);
                      return (
                        <div
                          key={p.memberId}
                          style={{ backgroundColor: t.soft }}
                          className="px-2 py-1 rounded-xl border border-[#2B2825]/25 flex items-center gap-1.5 text-[11px] font-bold"
                        >
                          <PicoBuddySvg seat={p.seat} avatar={p.avatar} size={18} happy={p.won} />
                          <span className="truncate max-w-[68px]">{p.name}</span>
                          <span style={{ color: t.ink }}>
                            {p.won ? `✓${p.guessesCount}` : p.finished ? '✕' : `${p.guessesCount}/6`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="px-4 py-2 rounded-2xl bg-[#FFFDF8]/85 border border-[#2B2825]/15 flex items-center justify-center gap-3 text-xs font-bold text-[#6E685F] tabular-nums">
                  <span>Streak {stats.streak}</span>
                  <span aria-hidden="true">·</span>
                  <span>Best {stats.bestStreak}</span>
                  <span aria-hidden="true">·</span>
                  <span>Wins {stats.wins}</span>
                </div>
              )}

              <div className="h-7 flex items-center justify-center">
                {toast ? (
                  <div
                    role="status"
                    className="px-3.5 py-1 rounded-xl bg-[#2B2825] text-[#FAF7F2] text-xs font-semibold animate-pico-pop"
                  >
                    {toast}
                  </div>
                ) : (
                  <span className="text-xs font-medium text-[#6E685F]">
                    Type or tap letters to guess the 5-letter word
                  </span>
                )}
              </div>

              <div
                className="w-full max-w-[440px] bg-[#FFFDF8]/80 border-2 border-[#2B2825]/15 rounded-3xl p-2.5 sm:p-3.5 flex flex-col gap-1.5 shadow-sm"
                aria-label="Wordy keyboard"
              >
                {KEY_ROWS.map((row, rIdx) => (
                  <div key={rIdx} className="flex justify-center gap-1">
                    {row.map((key) => {
                      const isWide = key === 'ENTER' || key === 'BACK';
                      const status = activeKeys[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleKeyInput(key)}
                          aria-label={key === 'BACK' ? 'Backspace' : key === 'ENTER' ? 'Submit guess' : key}
                          className={`${
                            isWide ? 'px-2 sm:px-3 text-[11px]' : 'flex-1 text-xs sm:text-sm'
                          } h-11 sm:h-12 rounded-xl border font-display font-bold flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${keyStyle(
                            status,
                          )}`}
                        >
                          {key === 'BACK' ? (
                            <Delete className="w-4 h-4" />
                          ) : key === 'ENTER' ? (
                            <CornerDownLeft className="w-4 h-4" />
                          ) : (
                            key
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
};

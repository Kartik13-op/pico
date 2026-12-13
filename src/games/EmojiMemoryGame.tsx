import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnOrderSidebar } from '@/src/components/TurnOrderSidebar';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  AvatarProfile,
  GameMatchConfig,
  MatchSetupConfig,
  MemoryDifficulty,
  SpectatorSnapshot,
} from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';

export interface EmojiMemoryOnlineRole {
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

interface EmojiMemoryProps {
  setup: MatchSetupConfig;
  onlineRole?: EmojiMemoryOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface CardItem {
  uid: number;
  emoji: string;
  matchedBySeat: number | null;
}

interface FlyingEmoji {
  id: number;
  emoji: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  active: boolean;
}

const DECK_EMOJIS = ['🍎', '🌟', '🐳', '🌸', '🚀', '💎', '🍓', '🦉', '🌙', '🎈', '🍀', '🎵'];

function difficultyToPairCount(diff?: MemoryDifficulty): 6 | 8 | 12 {
  if (diff === 'easy') return 6;
  if (diff === 'hard') return 12;
  return 8;
}

function pairCountToDifficulty(pairs: 6 | 8 | 12): MemoryDifficulty {
  if (pairs === 6) return 'easy';
  if (pairs === 12) return 'hard';
  return 'medium';
}

function buildDeck(pairCount: number): CardItem[] {
  const chosen = DECK_EMOJIS.slice(0, pairCount);
  const pool = [...chosen, ...chosen];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.map((emoji, uid) => ({
    uid,
    emoji,
    matchedBySeat: null,
  }));
}

export const EmojiMemoryGame: React.FC<EmojiMemoryProps> = ({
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

  const initialDifficulty: MemoryDifficulty =
    onlineRole?.gameConfig?.memoryDifficulty || setup.gameConfig?.memoryDifficulty || 'medium';
  const initialPairs = difficultyToPairCount(initialDifficulty);

  const seats = useMemo(() => {
    if (isOnline && onlineRole) {
      const mSeats = memberSeatsKey ? memberSeatsKey.split(',').map(Number) : [0];
      const bSeats = botSeatsKey ? botSeatsKey.split(',').map(Number) : [];
      const botSet = new Set(bSeats);
      const allSeats = Array.from(new Set([...mSeats, ...bSeats]))
        .sort((a, b) => a - b)
        .slice(0, 4);
      return allSeats.map((seat) => ({
        seat,
        isBot: botSet.has(seat),
        avatar: onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
      }));
    }
    const totalSeats = Math.max(1, Math.min(4, setup.humanCount + setup.botCount));
    return Array.from({ length: totalSeats }, (_, seat) => {
      const seatCfg = setup.seats?.[seat];
      const isBot = seatCfg ? seatCfg.isBot : seat >= setup.humanCount;
      const avatar: AvatarProfile = getSeatAvatar(setup, seat);
      return { seat, isBot, avatar };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botSeatsKey, isOnline, memberSeatsKey, setup]);

  const [pairCount, setPairCount] = useState<6 | 8 | 12>(initialPairs);
  const [cards, setCards] = useState<CardItem[]>(() => buildDeck(initialPairs));
  const [flipped, setFlipped] = useState<number[]>([]);
  const [scores, setScores] = useState<number[]>([0, 0, 0, 0]);
  const [turnIdx, setTurnIdx] = useState<number>(0);
  const [locked, setLocked] = useState<boolean>(false);
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [turnsUsed, setTurnsUsed] = useState<number>(0);
  const [flyingEmojis, setFlyingEmojis] = useState<FlyingEmoji[]>([]);
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const botMemoryRef = useRef<Map<number, string>>(new Map());
  const resolveTimerRef = useRef<number | null>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const flySeqRef = useRef(0);
  const onlineInitSentRef = useRef(false);
  const lastActionSeqRef = useRef<number>(-1);

  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const flippedRef = useRef(flipped);
  flippedRef.current = flipped;
  const turnIdxRef = useRef(turnIdx);
  turnIdxRef.current = turnIdx;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const shellRef = useRef(shellStatus);
  shellRef.current = shellStatus;

  // Host broadcasts initial deck in Online mode so all clients match card positions & difficulty
  useEffect(() => {
    if (isOnline && onlineIsHost && !onlineInitSentRef.current && onlineSend) {
      onlineInitSentRef.current = true;
      const deck = buildDeck(initialPairs);
      setPairCount(initialPairs);
      setCards(deck);
      onlineSend({ type: 'memory:init', deck, pairCount: initialPairs });
    }
  }, [initialPairs, isOnline, onlineIsHost, onlineSend]);

  // Host broadcasts Spectator snapshot updates
  useEffect(() => {
    if (!isOnline || !onlineIsHost || !onlineSendSnap) return;
    const activeName = seats[turnIdx]?.avatar.name || 'Player';
    onlineSendSnap({
      title: `Emoji Memory (${pairCountToDifficulty(pairCount).toUpperCase()})`,
      summary: `${activeName}'s turn · ${turnsUsed} turns`,
      entries: seats.map((s) => ({
        seat: s.seat,
        name: s.avatar.name,
        scoreLabel: `${scores[s.seat] || 0} pairs`,
      })),
    });
  }, [isOnline, onlineIsHost, onlineSendSnap, pairCount, scores, seats, turnIdx, turnsUsed]);

  const spawnFlyingPoint = useCallback((cardIndices: number[], emoji: string, targetSeat: number) => {
    const targetEl = document.querySelector(`[data-turn-avatar="${targetSeat}"]`);
    const targetRect = targetEl?.getBoundingClientRect();
    const toX = targetRect ? targetRect.left + targetRect.width / 2 : window.innerWidth * 0.8;
    const toY = targetRect ? targetRect.top + targetRect.height / 2 : window.innerHeight * 0.25;

    const spawned: FlyingEmoji[] = cardIndices.map((idx) => {
      flySeqRef.current += 1;
      const el = cardRefs.current[idx];
      const rect = el?.getBoundingClientRect();
      return {
        id: flySeqRef.current,
        emoji,
        fromX: rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
        fromY: rect ? rect.top + rect.height / 2 : window.innerHeight / 2,
        toX,
        toY,
        active: false,
      };
    });

    setFlyingEmojis((prev) => [...prev, ...spawned]);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const ids = new Set(spawned.map((s) => s.id));
        setFlyingEmojis((prev) =>
          prev.map((item) => (ids.has(item.id) ? { ...item, active: true } : item)),
        );
      });
    });

    window.setTimeout(() => {
      const ids = new Set(spawned.map((s) => s.id));
      setFlyingEmojis((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 620);
  }, []);

  const resetGame = useCallback(
    (nextPairs: 6 | 8 | 12 = pairCount, fromRemote = false) => {
      if (resolveTimerRef.current) {
        window.clearTimeout(resolveTimerRef.current);
        resolveTimerRef.current = null;
      }
      botMemoryRef.current.clear();
      const fresh = buildDeck(nextPairs);
      setPairCount(nextPairs);
      setCards(fresh);
      setFlipped([]);
      setScores([0, 0, 0, 0]);
      setTurnIdx(0);
      setLocked(false);
      setTurnsUsed(0);
      setFlyingEmojis([]);
      setShellStatus('playing');
      setRoundSeed((s) => s + 1);
      if (!fromRemote && isOnline && onlineIsHost && onlineSend) {
        onlineSend({ type: 'memory:init', deck: fresh, pairCount: nextPairs });
      }
    },
    [isOnline, onlineIsHost, onlineSend, pairCount],
  );

  const flipCard = useCallback(
    (idx: number, fromRemote = false) => {
      const curCards = cardsRef.current;
      const curFlipped = flippedRef.current;
      const curTurnIdx = turnIdxRef.current;
      if (shellRef.current !== 'playing' || (!isOnline && isCountingDown) || lockedRef.current) return;
      if (!curCards[idx] || curCards[idx].matchedBySeat !== null) return;
      if (curFlipped.includes(idx)) return;

      const curSeatObj = seats[curTurnIdx] || seats[0];
      const curSeat = curSeatObj.seat;
      if (!fromRemote && isOnline && curSeat !== onlineMySeat && !curSeatObj.isBot) {
        return;
      }

      if (!fromRemote && isOnline && onlineSend) {
        onlineSend({ type: 'memory:flip', idx });
      }

      soundEngine.play('click');
      const card = curCards[idx];
      if (Math.random() < 0.72) {
        botMemoryRef.current.set(idx, card.emoji);
      }

      const nextFlipped = [...curFlipped, idx];
      flippedRef.current = nextFlipped;
      setFlipped(nextFlipped);

      if (nextFlipped.length === 2) {
        lockedRef.current = true;
        setLocked(true);
        setTurnsUsed((t) => t + 1);
        const [aIdx, bIdx] = nextFlipped;
        const aCard = curCards[aIdx];
        const bCard = curCards[bIdx];

        if (aCard.emoji === bCard.emoji) {
          resolveTimerRef.current = window.setTimeout(() => {
            soundEngine.play('pop');
            spawnFlyingPoint([aIdx, bIdx], aCard.emoji, curSeat);
            setCards((prev) => {
              const updated = prev.map((c, i) =>
                i === aIdx || i === bIdx ? { ...c, matchedBySeat: curSeat } : c,
              );
              const allDone = updated.every((c) => c.matchedBySeat !== null);
              if (allDone) {
                soundEngine.play('win');
                window.setTimeout(() => setShellStatus('gameover'), 540);
              }
              return updated;
            });
            setScores((prev) => {
              const next = [...prev];
              next[curSeat] += 1;
              return next;
            });
            flippedRef.current = [];
            lockedRef.current = false;
            setFlipped([]);
            setLocked(false);
          }, 420);
        } else {
          resolveTimerRef.current = window.setTimeout(() => {
            flippedRef.current = [];
            lockedRef.current = false;
            setFlipped([]);
            setTurnIdx((t) => (t + 1) % seats.length);
            setLocked(false);
          }, 760);
        }
      }
    },
    [isCountingDown, isOnline, onlineMySeat, onlineSend, seats, spawnFlyingPoint],
  );

  const handleIncoming = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastActionSeqRef.current) return;
      lastActionSeqRef.current = seq;
      const act = rawAct as {
        type?: string;
        deck?: CardItem[];
        pairCount?: 6 | 8 | 12;
        idx?: number;
      };
      if (act?.type === 'memory:init' && Array.isArray(act.deck)) {
        if (resolveTimerRef.current) {
          window.clearTimeout(resolveTimerRef.current);
          resolveTimerRef.current = null;
        }
        if (act.pairCount) setPairCount(act.pairCount);
        setCards(act.deck);
        flippedRef.current = [];
        lockedRef.current = false;
        setFlipped([]);
        setScores([0, 0, 0, 0]);
        setTurnIdx(0);
        setLocked(false);
        setTurnsUsed(0);
        setShellStatus('playing');
      } else if (act?.type === 'memory:flip' && typeof act.idx === 'number') {
        flipCard(act.idx, true);
      }
    },
    [flipCard],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((incoming) => {
      if (incoming.gameId !== 'memory') return;
      handleIncoming(incoming.seq, incoming.action);
    });
  }, [handleIncoming, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleIncoming(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncoming, isOnline, onlineRole?.incomingAction, onlineSub]);

  useEffect(() => {
    return () => {
      if (resolveTimerRef.current) window.clearTimeout(resolveTimerRef.current);
    };
  }, []);

  const currentSeatObj = seats[turnIdx] || seats[0];
  useEffect(() => {
    if (shellStatus !== 'playing' || (!isOnline && isCountingDown) || locked || !currentSeatObj?.isBot) return;
    if (isOnline && !onlineIsHost) return;
    if (cards.every((c) => c.matchedBySeat !== null)) return;

    const timer = window.setTimeout(() => {
      const available = cards
        .map((c, idx) => ({ c, idx }))
        .filter((x) => x.c.matchedBySeat === null && !flipped.includes(x.idx));
      if (available.length === 0) return;

      if (flipped.length === 0) {
        const seenByEmoji = new Map<string, number[]>();
        for (const { idx } of available) {
          const memo = botMemoryRef.current.get(idx);
          if (memo) {
            const list = seenByEmoji.get(memo) || [];
            list.push(idx);
            seenByEmoji.set(memo, list);
          }
        }
        const knownPair = Array.from(seenByEmoji.values()).find((arr) => arr.length >= 2);
        if (knownPair && Math.random() < 0.85) {
          flipCard(knownPair[0]);
          return;
        }
        const randomPick = available[Math.floor(Math.random() * available.length)];
        flipCard(randomPick.idx);
      } else if (flipped.length === 1) {
        const firstIdx = flipped[0];
        const firstEmoji = cards[firstIdx].emoji;
        const knownMatch = available.find(
          ({ idx }) => botMemoryRef.current.get(idx) === firstEmoji,
        );
        if (knownMatch && Math.random() < 0.85) {
          flipCard(knownMatch.idx);
        } else {
          const randomPick = available[Math.floor(Math.random() * available.length)];
          flipCard(randomPick.idx);
        }
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [cards, currentSeatObj, flipCard, flipped, isCountingDown, isOnline, locked, onlineIsHost, shellStatus]);

  const bestScore = Math.max(...seats.map((s) => scores[s.seat]));
  const leaders = seats.filter((s) => scores[s.seat] === bestScore);
  const winnerSeat = leaders.length === 1 ? leaders[0].seat : undefined;
  const winnerAvatar = leaders.length === 1 ? leaders[0].avatar : undefined;
  const activeSeat = currentSeatObj.seat;
  const activeTheme = getThemeForAvatar(currentSeatObj.avatar, activeSeat);

  const cornerPlayers = useMemo(
    () =>
      seats.map((s) => ({
        seat: s.seat,
        avatar: s.avatar,
        isBot: s.isBot,
        detail: `${scores[s.seat]} pts`,
      })),
    [scores, seats],
  );

  const canClickCards =
    !locked &&
    !currentSeatObj.isBot &&
    (isOnline ? !isCountingDown && activeSeat === onlineMySeat : !isCountingDown);

  const gridClasses =
    pairCount === 6
      ? 'grid-cols-4 max-w-[min(86vw,58dvh)]'
      : pairCount === 8
        ? 'grid-cols-4 max-w-[min(86vw,58dvh)]'
        : 'grid-cols-4 sm:grid-cols-6 max-w-[min(90vw,74dvh)]';

  return (
    <GameShell
      title="Emoji Memory"
      status={shellStatus}
      stageBg={activeTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline && !onlineIsHost ? onExit() : resetGame(pairCount))}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat}
      winnerAvatar={winnerAvatar}
      outcomeTitle={
        seats.length === 1
          ? `All ${pairCount} Pairs Found!`
          : leaders.length > 1
            ? 'Friendly Draw!'
            : `${leaders[0].avatar.name} Wins Memory!`
      }
      outcomeSubtitle={
        seats.length === 1 ? `Completed in ${turnsUsed} flips.` : 'Sharp eyes and calm recall.'
      }
      stats={seats.map((s) => ({
        label: s.avatar.name,
        value: `${scores[s.seat]} pairs`,
      }))}
    >
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
        {flyingEmojis.map((item) => (
          <span
            key={item.id}
            style={{
              left: 0,
              top: 0,
              transform: item.active
                ? `translate(${item.toX}px, ${item.toY}px) translate(-50%, -50%) scale(0.55)`
                : `translate(${item.fromX}px, ${item.fromY}px) translate(-50%, -50%) scale(1.25)`,
              opacity: item.active ? 0.15 : 1,
              transition:
                'transform 540ms cubic-bezier(0.22, 1, 0.36, 1), opacity 540ms ease-in',
            }}
            className="fixed text-4xl sm:text-5xl leading-none"
          >
            {item.emoji}
          </span>
        ))}
      </div>

      <div className="w-full h-full max-w-5xl mx-auto px-4 pt-14 pb-6 flex flex-col lg:flex-row items-center justify-center gap-6 overflow-y-auto">
        <div className="w-full lg:flex-1 flex items-center justify-center min-h-0">
          <div className={`grid gap-2.5 sm:gap-3 w-full ${gridClasses}`}>
            {cards.map((card, idx) => {
              const isFlipped = flipped.includes(idx);
              const isMatched = card.matchedBySeat !== null;
              const revealed = isFlipped || isMatched;
              const ownerSeat = isMatched ? card.matchedBySeat! : null;
              const ownerTheme =
                ownerSeat !== null ? getThemeForAvatar(seats.find((s) => s.seat === ownerSeat)?.avatar, ownerSeat) : null;

              return (
                <button
                  key={card.uid}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  type="button"
                  disabled={revealed || !canClickCards}
                  onClick={() => flipCard(idx)}
                  aria-label={revealed ? `Card ${card.emoji}` : `Hidden card ${idx + 1}`}
                  className="aspect-square pico-perspective select-none cursor-pointer disabled:cursor-default focus:outline-none"
                >
                  <div
                    className={`relative w-full h-full pico-preserve-3d transition-transform duration-300 ease-out ${
                      revealed ? 'pico-rotate-y-180' : 'hover:-translate-y-0.5 active:scale-95'
                    }`}
                  >
                    <div className="pico-backface-hidden absolute inset-0 rounded-2xl border-2 border-[#2B2825] bg-[#FFFDF8] flex items-center justify-center shadow-sm">
                      <span
                        className="w-6 h-6 rounded-full border-2 border-[#2B2825]/25"
                        style={{ backgroundColor: activeTheme.soft }}
                      />
                    </div>

                    <div
                      className="pico-backface-hidden pico-rotate-y-180 absolute inset-0 rounded-2xl border-2 flex items-center justify-center shadow-sm"
                      style={{
                        backgroundColor: isMatched && ownerTheme ? ownerTheme.soft : '#FFFDF8',
                        borderColor: isMatched && ownerTheme ? ownerTheme.solid : '#2B2825',
                      }}
                    >
                      <span className="text-3xl sm:text-4xl md:text-5xl leading-none">
                        {card.emoji}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <TurnOrderSidebar
          players={cornerPlayers}
          activeSeat={activeSeat}
          mySeat={isOnline ? onlineMySeat : undefined}
        />
      </div>
    </GameShell>
  );
};

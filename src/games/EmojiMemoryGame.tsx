import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnCornerOverlay, getCornerTargetPercent } from '@/src/components/TurnCornerOverlay';
import { soundEngine } from '@/src/audio/soundEngine';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { PartyOnlineRole } from '@/src/games/TankMazeGame';

interface EmojiMemoryProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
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

  const seats = useMemo(() => {
    if (isOnline && onlineRole) {
      const botSet = new Set(onlineRole.botSeats || []);
      const allSeats = Array.from(new Set([...onlineRole.memberSeats, ...(onlineRole.botSeats || [])]))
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
  }, [isOnline, onlineRole, setup]);

  const [pairCount, setPairCount] = useState<8 | 12>(8);
  const [cards, setCards] = useState<CardItem[]>(() => buildDeck(8));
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
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;
  const onlineIsHost = Boolean(onlineRole?.isHost);

  // Host broadcasts initial deck in Online mode so all clients have matching card positions
  useEffect(() => {
    if (isOnline && onlineIsHost && !onlineInitSentRef.current && onlineRole) {
      onlineInitSentRef.current = true;
      const deck = buildDeck(pairCount);
      setCards(deck);
      onlineRole.sendAction({ type: 'memory:init', deck, pairCount });
    }
  }, [isOnline, onlineIsHost, onlineRole, pairCount]);

  // Host broadcasts Spectator snapshot updates
  useEffect(() => {
    if (!isOnline || !onlineIsHost || !onlineSendSnap) return;
    const activeSeat = seats[turnIdx]?.seat ?? 0;
    const activeName = seats[turnIdx]?.avatar.name || 'Player';
    onlineSendSnap({
      title: 'Emoji Memory',
      summary: `${activeName}'s turn · ${turnsUsed} turns`,
      entries: seats.map((s) => ({
        seat: s.seat,
        name: s.avatar.name,
        scoreLabel: `${scores[s.seat] || 0} pairs`,
      })),
    });
  }, [isOnline, onlineIsHost, onlineSendSnap, scores, seats, turnIdx, turnsUsed]);

  const spawnFlyingPoint = useCallback((cardIndices: number[], emoji: string, targetSeat: number) => {
    const targetPct = getCornerTargetPercent(targetSeat);
    const toX = (window.innerWidth * targetPct.x) / 100;
    const toY = (window.innerHeight * targetPct.y) / 100;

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
    (nextPairs = pairCount, fromRemote = false) => {
      if (resolveTimerRef.current) {
        window.clearTimeout(resolveTimerRef.current);
        resolveTimerRef.current = null;
      }
      botMemoryRef.current.clear();
      const fresh = buildDeck(nextPairs);
      setCards(fresh);
      setFlipped([]);
      setScores([0, 0, 0, 0]);
      setTurnIdx(0);
      setLocked(false);
      setTurnsUsed(0);
      setFlyingEmojis([]);
      setShellStatus('playing');
      setRoundSeed((s) => s + 1);
      if (!fromRemote && isOnline && onlineRole?.isHost) {
        onlineRole.sendAction({ type: 'memory:init', deck: fresh, pairCount: nextPairs });
      }
    },
    [isOnline, onlineRole, pairCount],
  );

  const flipCard = useCallback(
    (idx: number, fromRemote = false) => {
      if (shellStatus !== 'playing' || (!isOnline && isCountingDown) || locked) return;
      if (cards[idx]?.matchedBySeat !== null) return;
      if (flipped.includes(idx)) return;

      const curSeat = seats[turnIdx].seat;
      if (!fromRemote && isOnline && onlineRole && curSeat !== onlineRole.mySeat && !seats[turnIdx].isBot) {
        return;
      }

      if (!fromRemote && isOnline && onlineRole) {
        onlineRole.sendAction({ type: 'memory:flip', idx });
      }

      soundEngine.play('click');
      const card = cards[idx];
      if (Math.random() < 0.72) {
        botMemoryRef.current.set(idx, card.emoji);
      }

      const nextFlipped = [...flipped, idx];
      setFlipped(nextFlipped);

      if (nextFlipped.length === 2) {
        setLocked(true);
        setTurnsUsed((t) => t + 1);
        const [aIdx, bIdx] = nextFlipped;
        const aCard = cards[aIdx];
        const bCard = cards[bIdx];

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
            setFlipped([]);
            setLocked(false);
          }, 420);
        } else {
          resolveTimerRef.current = window.setTimeout(() => {
            setFlipped([]);
            setTurnIdx((t) => (t + 1) % seats.length);
            setLocked(false);
          }, 760);
        }
      }
    },
    [cards, flipped, isCountingDown, isOnline, locked, onlineRole, seats, shellStatus, spawnFlyingPoint, turnIdx],
  );

  // Listen to online messages
  useEffect(() => {
    if (!isOnline || !onlineRole?.incomingAction) return;
    if (onlineRole.incomingAction.seq === lastActionSeqRef.current) return;
    lastActionSeqRef.current = onlineRole.incomingAction.seq;
    const act = onlineRole.incomingAction.action as {
      type?: string;
      deck?: CardItem[];
      pairCount?: 8 | 12;
      idx?: number;
    };
    if (act?.type === 'memory:init' && Array.isArray(act.deck)) {
      if (act.pairCount) setPairCount(act.pairCount);
      setCards(act.deck);
      setFlipped([]);
      setScores([0, 0, 0, 0]);
      setTurnIdx(0);
      setLocked(false);
      setTurnsUsed(0);
      setShellStatus('playing');
    } else if (act?.type === 'memory:flip' && typeof act.idx === 'number') {
      flipCard(act.idx, true);
    }
  }, [flipCard, isOnline, onlineRole?.incomingAction]);

  useEffect(() => {
    return () => {
      if (resolveTimerRef.current) window.clearTimeout(resolveTimerRef.current);
    };
  }, []);

  const currentSeatObj = seats[turnIdx] || seats[0];
  useEffect(() => {
    if (shellStatus !== 'playing' || (!isOnline && isCountingDown) || locked || !currentSeatObj?.isBot) return;
    if (isOnline && !onlineRole?.isHost) return;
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
  }, [cards, currentSeatObj, flipCard, flipped, isCountingDown, isOnline, locked, onlineRole?.isHost, shellStatus]);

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
    (isOnline ? !isCountingDown && activeSeat === onlineRole?.mySeat : !isCountingDown);

  return (
    <GameShell
      title="Emoji Memory"
      status={shellStatus}
      stageBg={activeTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline && !onlineRole?.isHost ? onExit() : resetGame(pairCount))}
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
      <TurnCornerOverlay players={cornerPlayers} activeSeat={activeSeat} />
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

      <div className="w-full h-full max-w-4xl mx-auto px-4 pt-13 pb-16 flex flex-col items-center justify-center gap-3">
        {(!isOnline || onlineRole?.isHost) && (
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next: 8 | 12 = pairCount === 8 ? 12 : 8;
                setPairCount(next);
                resetGame(next);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 hover:bg-[#F1ECE3] text-xs font-bold text-[#2B2825] shadow-sm cursor-pointer"
            >
              Grid: {pairCount === 8 ? '4×4 (Tap for 6×4)' : '6×4 (Tap for 4×4)'}
            </button>
          </div>
        )}

        <div className="w-full flex-1 flex items-center justify-center min-h-0">
          <div
            className={`grid gap-2.5 sm:gap-3 w-full ${
              pairCount === 8
                ? 'grid-cols-4 max-w-[min(86vw,58dvh)]'
                : 'grid-cols-4 sm:grid-cols-6 max-w-[min(90vw,74dvh)]'
            }`}
          >
            {cards.map((card, idx) => {
              const isFlipped = flipped.includes(idx);
              const isMatched = card.matchedBySeat !== null;
              const revealed = isFlipped || isMatched;
              const ownerSeat = isMatched ? card.matchedBySeat! : null;
              const ownerTheme =
                ownerSeat !== null ? getThemeForAvatar(seats[ownerSeat]?.avatar, ownerSeat) : null;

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
      </div>
    </GameShell>
  );
};

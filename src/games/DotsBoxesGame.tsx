import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnOrderSidebar } from '@/src/components/TurnOrderSidebar';
import { AspectBoard } from '@/src/components/AspectBoard';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  applyDotsEdge,
  createDotsBoard,
  DotsBoardState,
  pickSmartDotsBotMove,
} from '@/src/game/partyGamesLogic';
import { AvatarProfile, DotsGridSize, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { PartyOnlineRole } from '@/src/games/TankMazeGame';

interface DotsBoxesProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

export const DotsBoxesGame: React.FC<DotsBoxesProps> = ({
  setup,
  onlineRole,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);
  const onlineIsHost = Boolean(onlineRole?.isHost);
  const onlineMySeat = onlineRole?.mySeat ?? 0;
  const memberSeatsKey = onlineRole?.memberSeats?.join(',') || '';
  const botSeatsKey = onlineRole?.botSeats?.join(',') || '';
  const onlineSend = onlineRole?.sendAction;
  const onlineSub = onlineRole?.subscribeActions;
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;

  const initialSize: DotsGridSize =
    onlineRole?.gameConfig?.dotsGridSize || setup.gameConfig?.dotsGridSize || 4;

  const seats = useMemo(() => {
    if (isOnline && onlineRole) {
      const mSeats = memberSeatsKey ? memberSeatsKey.split(',').map(Number) : [0];
      const bSeats = botSeatsKey ? botSeatsKey.split(',').map(Number) : [];
      const botSet = new Set(bSeats);
      const allSeats = Array.from(new Set([...mSeats, ...bSeats])).sort((a, b) => a - b).slice(0, 4);
      return allSeats.map((seat) => ({
        seat,
        isBot: botSet.has(seat),
        avatar: onlineRole.memberAvatars?.[seat] || getSeatAvatar(setup, seat),
      }));
    }
    const total = Math.max(1, Math.min(4, setup.humanCount + setup.botCount));
    return Array.from({ length: total }, (_, seat) => {
      const cfg = setup.seats?.[seat];
      return {
        seat,
        isBot: cfg ? cfg.isBot : seat >= setup.humanCount,
        avatar: getSeatAvatar(setup, seat),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botSeatsKey, isOnline, memberSeatsKey, setup]);

  const [gridSize, setGridSize] = useState<DotsGridSize>(initialSize);
  const [board, setBoard] = useState<DotsBoardState>(() => createDotsBoard(initialSize));
  const [scores, setScores] = useState<number[]>([0, 0, 0, 0]);
  const [turnIdx, setTurnIdx] = useState<number>(0);
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const boardRef = useRef(board);
  boardRef.current = board;
  const turnIdxRef = useRef(turnIdx);
  turnIdxRef.current = turnIdx;
  const shellRef = useRef(shellStatus);
  shellRef.current = shellStatus;
  const lastSeqRef = useRef(-1);

  const resetGame = useCallback(
    (nextSize: DotsGridSize = gridSize, fromRemote = false) => {
      const fresh = createDotsBoard(nextSize);
      boardRef.current = fresh;
      setGridSize(nextSize);
      setBoard(fresh);
      setScores([0, 0, 0, 0]);
      setTurnIdx(0);
      setShellStatus('playing');
      setRoundSeed((s) => s + 1);
      if (!fromRemote && isOnline && onlineIsHost && onlineSend) {
        onlineSend({ type: 'dots:init', size: nextSize });
      }
    },
    [gridSize, isOnline, onlineIsHost, onlineSend],
  );

  const playEdge = useCallback(
    (kind: 'h' | 'v', r: number, c: number, fromRemote = false) => {
      if (shellRef.current !== 'playing' || (!isOnline && isCountingDown)) return;
      const curSeatObj = seats[turnIdxRef.current] || seats[0];
      if (!fromRemote && isOnline && curSeatObj.seat !== onlineMySeat && !curSeatObj.isBot) {
        return;
      }

      const res = applyDotsEdge(boardRef.current, kind, r, c, curSeatObj.seat);
      if (!res.valid) return;

      boardRef.current = res.nextBoard;
      setBoard(res.nextBoard);

      if (!fromRemote && isOnline && onlineSend) {
        onlineSend({ type: 'dots:edge', kind, r, c });
      }

      if (res.completedBoxes > 0) {
        soundEngine.play('pop');
        const nextScores = [0, 0, 0, 0];
        for (let br = 0; br < res.nextBoard.size; br++) {
          for (let bc = 0; bc < res.nextBoard.size; bc++) {
            const owner = res.nextBoard.boxes[br][bc];
            if (owner !== null) nextScores[owner] += 1;
          }
        }
        setScores(nextScores);

        const totalClaimed = nextScores.reduce((acc, v) => acc + v, 0);
        if (totalClaimed >= res.nextBoard.size * res.nextBoard.size) {
          soundEngine.play('win');
          window.setTimeout(() => setShellStatus('gameover'), 420);
        }
      } else {
        soundEngine.play('click');
        const nextIdx = (turnIdxRef.current + 1) % seats.length;
        turnIdxRef.current = nextIdx;
        setTurnIdx(nextIdx);
      }
    },
    [isCountingDown, isOnline, onlineMySeat, onlineSend, seats],
  );

  const handleIncoming = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastSeqRef.current) return;
      lastSeqRef.current = seq;
      const act = rawAct as { type?: string; size?: DotsGridSize; kind?: 'h' | 'v'; r?: number; c?: number };
      if (act?.type === 'dots:init' && (act.size === 4 || act.size === 5)) {
        resetGame(act.size, true);
      } else if (
        act?.type === 'dots:edge' &&
        (act.kind === 'h' || act.kind === 'v') &&
        typeof act.r === 'number' &&
        typeof act.c === 'number'
      ) {
        playEdge(act.kind, act.r, act.c, true);
      }
    },
    [playEdge, resetGame],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((inc) => {
      if (inc.gameId !== 'dots') return;
      handleIncoming(inc.seq, inc.action);
    });
  }, [handleIncoming, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleIncoming(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleIncoming, isOnline, onlineRole?.incomingAction, onlineSub]);

  // Bot turns
  const activeSeatObj = seats[turnIdx] || seats[0];
  useEffect(() => {
    if (shellStatus !== 'playing' || (!isOnline && isCountingDown)) return;
    if (!activeSeatObj?.isBot) return;
    if (isOnline && !onlineIsHost) return;
    const totalClaimed = scores.reduce((a, b) => a + b, 0);
    if (totalClaimed >= board.size * board.size) return;

    const timer = window.setTimeout(() => {
      const move = pickSmartDotsBotMove(boardRef.current);
      if (move) playEdge(move.kind, move.r, move.c);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [activeSeatObj, board.size, isCountingDown, isOnline, onlineIsHost, playEdge, scores, shellStatus]);

  useEffect(() => {
    if (!isOnline || !onlineIsHost || !onlineSendSnap) return;
    onlineSendSnap({
      title: `Cozy Squares (${gridSize}×${gridSize})`,
      summary: `${activeSeatObj.avatar.name}'s turn`,
      entries: seats.map((s) => ({
        seat: s.seat,
        name: s.avatar.name,
        scoreLabel: `${scores[s.seat]} boxes`,
      })),
    });
  }, [activeSeatObj.avatar.name, gridSize, isOnline, onlineIsHost, onlineSendSnap, scores, seats]);

  const activeTheme = getThemeForAvatar(activeSeatObj.avatar, activeSeatObj.seat);
  const canClick =
    shellStatus === 'playing' &&
    !activeSeatObj.isBot &&
    (isOnline ? activeSeatObj.seat === onlineMySeat : !isCountingDown);

  const bestScore = Math.max(...seats.map((s) => scores[s.seat]));
  const leaders = seats.filter((s) => scores[s.seat] === bestScore);
  const winnerSeat = leaders.length === 1 ? leaders[0].seat : undefined;
  const winnerAvatar: AvatarProfile | undefined = leaders.length === 1 ? leaders[0].avatar : undefined;

  const step = 68;
  const pad = 26;
  const svgSize = pad * 2 + board.size * step;

  return (
    <GameShell
      title="Cozy Squares"
      status={shellStatus}
      stageBg={activeTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline && !onlineIsHost ? onExit() : resetGame(gridSize))}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winnerSeat}
      winnerAvatar={winnerAvatar}
      outcomeTitle={
        leaders.length > 1
          ? 'Friendly Tie!'
          : `${leaders[0].avatar.name} Claimed ${bestScore} Boxes!`
      }
      outcomeSubtitle="Every completed square earns another turn."
      stats={seats.map((s) => ({
        label: s.avatar.name,
        value: `${scores[s.seat]} boxes`,
      }))}
    >
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="w-full h-full max-w-5xl mx-auto px-4 pt-14 pb-4 flex flex-col lg:flex-row items-center justify-center gap-5 overflow-hidden">
        {/* Left: Cozy Squares Board with Avatar-Filled Boxes */}
        <AspectBoard
          aspectRatio={1}
          maxWidth={600}
          className="bg-[#FFFDF8] rounded-3xl border-[3px] border-[#2B2825] p-3 shadow-md flex items-center justify-center"
        >
          <svg viewBox={`0 0 ${svgSize} ${svgSize}`} className="w-full h-full select-none">
            {/* Completed Boxes filled with player's Avatar */}
            {board.boxes.map((row, br) =>
              row.map((ownerSeat, bc) => {
                if (ownerSeat === null) return null;
                const ownerSeatObj = seats.find((s) => s.seat === ownerSeat);
                const ownerTheme = getThemeForAvatar(ownerSeatObj?.avatar, ownerSeat);
                const boxX = pad + bc * step + 5;
                const boxY = pad + br * step + 5;
                const boxSpan = step - 10;
                const avatarSize = boxSpan * 0.82;
                const avatarOffset = (boxSpan - avatarSize) / 2;

                return (
                  <g key={`box-${br}-${bc}`}>
                    <rect
                      x={boxX}
                      y={boxY}
                      width={boxSpan}
                      height={boxSpan}
                      rx="11"
                      fill={ownerTheme.soft}
                      stroke={ownerTheme.solid}
                      strokeWidth="2.2"
                    />
                    <svg
                      x={boxX + avatarOffset}
                      y={boxY + avatarOffset}
                      width={avatarSize}
                      height={avatarSize}
                      viewBox="0 0 64 64"
                    >
                      <PicoBuddySvg
                        seat={ownerSeat}
                        avatar={ownerSeatObj?.avatar}
                        isBot={ownerSeatObj?.isBot}
                        size={64}
                        happy
                      />
                    </svg>
                  </g>
                );
              }),
            )}

            {/* Horizontal Edges */}
            {board.hEdges.map((row, r) =>
              row.map((edgeOwner, c) => {
                const x1 = pad + c * step;
                const y1 = pad + r * step;
                const x2 = x1 + step;
                const ownerTheme =
                  edgeOwner !== null
                    ? getThemeForAvatar(seats.find((s) => s.seat === edgeOwner)?.avatar, edgeOwner)
                    : null;
                return (
                  <g
                    key={`h-${r}-${c}`}
                    onClick={() => canClick && edgeOwner === null && playEdge('h', r, c)}
                    className={canClick && edgeOwner === null ? 'cursor-pointer group' : ''}
                  >
                    <rect x={x1 + 6} y={y1 - 12} width={step - 12} height={24} fill="transparent" />
                    <line
                      x1={x1 + 6}
                      y1={y1}
                      x2={x2 - 6}
                      y2={y1}
                      stroke={ownerTheme ? ownerTheme.solid : '#D6CFC3'}
                      strokeWidth={ownerTheme ? 7 : 4}
                      strokeLinecap="round"
                      strokeDasharray={ownerTheme ? undefined : '4 6'}
                    />
                  </g>
                );
              }),
            )}

            {/* Vertical Edges */}
            {board.vEdges.map((row, r) =>
              row.map((edgeOwner, c) => {
                const x1 = pad + c * step;
                const y1 = pad + r * step;
                const y2 = y1 + step;
                const ownerTheme =
                  edgeOwner !== null
                    ? getThemeForAvatar(seats.find((s) => s.seat === edgeOwner)?.avatar, edgeOwner)
                    : null;
                return (
                  <g
                    key={`v-${r}-${c}`}
                    onClick={() => canClick && edgeOwner === null && playEdge('v', r, c)}
                    className={canClick && edgeOwner === null ? 'cursor-pointer group' : ''}
                  >
                    <rect x={x1 - 12} y={y1 + 6} width={24} height={step - 12} fill="transparent" />
                    <line
                      x1={x1}
                      y1={y1 + 6}
                      x2={x1}
                      y2={y2 - 6}
                      stroke={ownerTheme ? ownerTheme.solid : '#D6CFC3'}
                      strokeWidth={ownerTheme ? 7 : 4}
                      strokeLinecap="round"
                      strokeDasharray={ownerTheme ? undefined : '4 6'}
                    />
                  </g>
                );
              }),
            )}

            {/* Corner Dots */}
            {Array.from({ length: board.size + 1 }).map((_, r) =>
              Array.from({ length: board.size + 1 }).map((__, c) => (
                <circle
                  key={`dot-${r}-${c}`}
                  cx={pad + c * step}
                  cy={pad + r * step}
                  r="5.5"
                  fill="#2B2825"
                />
              )),
            )}
          </svg>
        </AspectBoard>

        {/* Right: Stacked Player Turn Order */}
        <TurnOrderSidebar
          players={seats.map((s) => ({
            seat: s.seat,
            avatar: s.avatar,
            isBot: s.isBot,
            detail: `${scores[s.seat]} ${scores[s.seat] === 1 ? 'box' : 'boxes'}`,
          }))}
          activeSeat={activeSeatObj.seat}
          mySeat={isOnline ? onlineMySeat : undefined}
        />
      </div>
    </GameShell>
  );
};

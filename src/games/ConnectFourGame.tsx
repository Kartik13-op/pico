import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnOrderSidebar } from '@/src/components/TurnOrderSidebar';
import { AspectBoard } from '@/src/components/AspectBoard';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  C4_COLS,
  C4_ROWS,
  checkConnect4Winner,
  createConnect4Board,
  dropConnect4Disc,
  pickConnect4BotCol,
} from '@/src/game/partyGamesLogic';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';
import { PartyOnlineRole } from '@/src/games/TankMazeGame';

interface ConnectFourProps {
  setup: MatchSetupConfig;
  onlineRole?: PartyOnlineRole;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

export const ConnectFourGame: React.FC<ConnectFourProps> = ({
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

  const seatAvatars = useMemo<[AvatarProfile, AvatarProfile]>(() => {
    const a0 = (isOnline && onlineRole?.memberAvatars?.[0]) || getSeatAvatar(setup, 0);
    const a1 = (isOnline && onlineRole?.memberAvatars?.[1]) || getSeatAvatar(setup, 1);
    return [a0, a1];
  }, [isOnline, onlineRole?.memberAvatars, setup]);

  const isBotMatch = !isOnline && setup.botCount > 0;

  const [board, setBoard] = useState<(number | null)[][]>(() => createConnect4Board());
  const [turn, setTurn] = useState<0 | 1>(0);
  const [winResult, setWinResult] = useState<{
    winner: number | null;
    line: Array<[number, number]>;
    isFull: boolean;
  }>({ winner: null, line: [], isFull: false });
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(isOnline ? -1 : roundSeed);

  const boardRef = useRef(board);
  boardRef.current = board;
  const turnRef = useRef(turn);
  turnRef.current = turn;
  const lastSeqRef = useRef(-1);

  const onlineSend = onlineRole?.sendAction;
  const onlineSub = onlineRole?.subscribeActions;
  const onlineSendSnap = onlineRole?.sendSpectatorSnapshot;

  const resetGame = useCallback(
    (fromRemote = false) => {
      const fresh = createConnect4Board();
      boardRef.current = fresh;
      setBoard(fresh);
      turnRef.current = 0;
      setTurn(0);
      setWinResult({ winner: null, line: [], isFull: false });
      setShellStatus('playing');
      setRoundSeed((s) => s + 1);
      if (!fromRemote && isOnline && onlineIsHost && onlineSend) {
        onlineSend({ type: 'c4:reset' });
      }
    },
    [isOnline, onlineIsHost, onlineSend],
  );

  const dropCol = useCallback(
    (col: number, fromRemote = false) => {
      if (shellStatus !== 'playing' || (!isOnline && isCountingDown)) return;
      if (winResult.winner !== null || winResult.isFull) return;
      const activeSeat = turnRef.current;
      if (!fromRemote && isOnline && activeSeat !== onlineMySeat) return;

      const res = dropConnect4Disc(boardRef.current, col, activeSeat);
      if (!res.valid) return;

      boardRef.current = res.nextBoard;
      setBoard(res.nextBoard);
      soundEngine.play('pop');

      const check = checkConnect4Winner(res.nextBoard);
      setWinResult(check);

      if (check.winner !== null || check.isFull) {
        soundEngine.play('win');
        window.setTimeout(() => setShellStatus('gameover'), 420);
      } else {
        const nextTurn: 0 | 1 = activeSeat === 0 ? 1 : 0;
        turnRef.current = nextTurn;
        setTurn(nextTurn);
      }

      if (!fromRemote && isOnline && onlineSend) {
        onlineSend({ type: 'c4:drop', col });
      }
    },
    [isCountingDown, isOnline, onlineMySeat, onlineSend, shellStatus, winResult.isFull, winResult.winner],
  );

  const handleNet = useCallback(
    (seq: number, rawAct: unknown) => {
      if (seq <= lastSeqRef.current) return;
      lastSeqRef.current = seq;
      const act = rawAct as { type?: string; col?: number };
      if (act?.type === 'c4:reset') resetGame(true);
      else if (act?.type === 'c4:drop' && typeof act.col === 'number') dropCol(act.col, true);
    },
    [dropCol, resetGame],
  );

  useEffect(() => {
    if (!isOnline || !onlineSub) return;
    return onlineSub((inc) => {
      if (inc.gameId !== 'connect4') return;
      handleNet(inc.seq, inc.action);
    });
  }, [handleNet, isOnline, onlineSub]);

  useEffect(() => {
    if (!isOnline || onlineSub || !onlineRole?.incomingAction) return;
    handleNet(onlineRole.incomingAction.seq, onlineRole.incomingAction.action);
  }, [handleNet, isOnline, onlineRole?.incomingAction, onlineSub]);

  // Bot turn
  useEffect(() => {
    if (!isBotMatch || shellStatus !== 'playing' || isCountingDown) return;
    if (turn !== 1 || winResult.winner !== null || winResult.isFull) return;
    const timer = window.setTimeout(() => {
      const col = pickConnect4BotCol(boardRef.current, 1, 0);
      if (col >= 0) dropCol(col);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [dropCol, isBotMatch, isCountingDown, shellStatus, turn, winResult.isFull, winResult.winner]);

  useEffect(() => {
    if (!isOnline || !onlineIsHost || !onlineSendSnap) return;
    onlineSendSnap({
      title: 'Drop Four',
      summary: `${seatAvatars[turn].name}'s turn`,
      entries: [0, 1].map((s) => ({
        seat: s,
        name: seatAvatars[s].name,
        scoreLabel: s === turn ? 'Dropping' : 'Waiting',
      })),
    });
  }, [isOnline, onlineIsHost, onlineSendSnap, seatAvatars, turn]);

  const activeTheme = getThemeForAvatar(seatAvatars[turn], turn);
  const canInteract =
    shellStatus === 'playing' &&
    winResult.winner === null &&
    !winResult.isFull &&
    (!isOnline ? !isCountingDown && !(isBotMatch && turn === 1) : turn === onlineMySeat);

  const isWinningCell = (r: number, c: number) =>
    winResult.line.some(([wr, wc]) => wr === r && wc === c);

  return (
    <GameShell
      title="Drop Four"
      status={shellStatus}
      stageBg={activeTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={() => (isOnline && !onlineIsHost ? onExit() : resetGame())}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winResult.winner ?? 0}
      winnerAvatar={winResult.winner !== null ? seatAvatars[winResult.winner] : undefined}
      outcomeTitle={
        winResult.winner !== null
          ? `${seatAvatars[winResult.winner].name} Connected 4!`
          : 'Draw — Full Rack!'
      }
      outcomeSubtitle="Smart drops and diagonal foresight!"
      stats={[
        { label: seatAvatars[0].name, value: winResult.winner === 0 ? 'Winner' : 'Played' },
        { label: seatAvatars[1].name, value: winResult.winner === 1 ? 'Winner' : 'Played' },
      ]}
    >
      {!isOnline && <CountdownOverlay countLabel={countLabel} />}

      <div className="w-full h-full max-w-5xl mx-auto px-3 pt-14 pb-4 flex flex-col lg:flex-row items-center justify-center gap-5 overflow-hidden">
        {/* Left: 7x6 Cozy Connect 4 Rack */}
        <AspectBoard
          aspectRatio={C4_COLS / C4_ROWS}
          maxWidth={580}
          className="bg-[#6BA4E8] border-[3px] border-[#2B2825] rounded-3xl p-2.5 sm:p-3.5 shadow-md flex items-center justify-center"
        >
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 w-full h-full">
            {Array.from({ length: C4_COLS }).map((_, c) => (
              <div key={c} className="grid grid-rows-6 gap-1.5 sm:gap-2 h-full">
                {Array.from({ length: C4_ROWS }).map((__, r) => {
                  const occupant = board[r][c];
                  const t = occupant !== null ? getThemeForAvatar(seatAvatars[occupant], occupant) : null;
                  const winCell = isWinningCell(r, c);

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      disabled={!canInteract || board[0][c] !== null}
                      onClick={() => dropCol(c)}
                      aria-label={`Column ${c + 1} row ${r + 1}`}
                      style={{
                        backgroundColor: t ? t.soft : '#FAF7F2',
                        borderColor: winCell ? '#2B2825' : t ? t.solid : '#2B2825',
                      }}
                      className={`w-full h-full aspect-square rounded-full border-2 flex items-center justify-center transition ${
                        winCell ? 'ring-4 ring-[#F2C14E] scale-105' : ''
                      } ${
                        canInteract && board[0][c] === null
                          ? 'hover:brightness-95 cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      {occupant !== null && (
                        <PicoBuddySvg
                          seat={occupant}
                          avatar={seatAvatars[occupant]}
                          isBot={seatAvatars[occupant].isBot}
                          size={44}
                          happy={winCell}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </AspectBoard>

        {/* Right: Stacked Player Turn Sidebar */}
        <TurnOrderSidebar
          players={[
            { seat: 0, avatar: seatAvatars[0], detail: 'Player 1 Discs' },
            {
              seat: 1,
              avatar: seatAvatars[1],
              isBot: seatAvatars[1].isBot,
              detail: 'Player 2 Discs',
            },
          ]}
          activeSeat={turn}
          mySeat={isOnline ? onlineMySeat : undefined}
        />
      </div>
    </GameShell>
  );
};

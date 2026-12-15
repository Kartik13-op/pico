import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { CountdownOverlay, useRoundCountdown } from '@/src/components/CountdownOverlay';
import { TurnOrderSidebar } from '@/src/components/TurnOrderSidebar';
import { AspectBoard } from '@/src/components/AspectBoard';
import { ChessPieceSvg } from '@/src/components/svg/ChessPieceSvg';
import { soundEngine } from '@/src/audio/soundEngine';
import {
  applyChessMove,
  ChessMove,
  ChessState,
  Coord,
  createInitialChessState,
  findKing,
  getLegalMovesForSquare,
  pickBestBotMove,
  PieceType,
} from '@/src/game/chessLogic';
import { AvatarProfile, MatchSetupConfig } from '@/src/types/pico';
import { getSeatAvatar, getThemeForAvatar } from '@/src/utils/avatarStore';

interface ChessProps {
  setup?: MatchSetupConfig;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onlineRole?: {
    enabled: boolean;
    mySeat: number;
    memberAvatars?: Record<number, AvatarProfile>;
    sendAction: (action: unknown) => void;
    incomingAction: { seq: number; action: unknown } | null;
  };
}

export const ChessGame: React.FC<ChessProps> = ({
  setup,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
  onlineRole,
}) => {
  const isOnline = Boolean(onlineRole?.enabled);
  const mode: 'bot' | 'couch' = !isOnline && setup && setup.botCount > 0 ? 'bot' : 'couch';
  const [botStrength, setBotStrength] = useState<'easy' | 'smart'>('smart');
  const [state, setState] = useState<ChessState>(() => createInitialChessState());
  const [selected, setSelected] = useState<Coord | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: Coord; to: Coord } | null>(null);
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [roundSeed, setRoundSeed] = useState(0);
  const { countLabel, isCountingDown } = useRoundCountdown(roundSeed);

  const seatAvatars = useMemo<[AvatarProfile, AvatarProfile]>(() => {
    const a0 = (isOnline && onlineRole?.memberAvatars?.[0]) || getSeatAvatar(setup, 0);
    const a1 = (isOnline && onlineRole?.memberAvatars?.[1]) || getSeatAvatar(setup, 1);
    return [a0, a1];
  }, [isOnline, onlineRole?.memberAvatars, setup]);

  const myOnlineColor = onlineRole?.mySeat === 1 ? 'b' : 'w';

  const resetGame = useCallback(() => {
    setState(createInitialChessState());
    setSelected(null);
    setPendingPromo(null);
    setShellStatus('playing');
    setRoundSeed((s) => s + 1);
  }, []);

  const commitMove = useCallback(
    (move: ChessMove, fromRemote = false) => {
      setState((prev) => {
        const hadCapture = Boolean(prev.board[move.to.r][move.to.c]) || move.isEnPassant;
        const next = applyChessMove(prev, move);
        if (next.status === 'checkmate' || next.status === 'stalemate') {
          soundEngine.play('win');
          window.setTimeout(() => setShellStatus('gameover'), 420);
        } else {
          soundEngine.play(hadCapture ? 'chessCapture' : 'chessMove');
        }
        return next;
      });
      setSelected(null);
      setPendingPromo(null);
      if (!fromRemote && isOnline && onlineRole) {
        onlineRole.sendAction({ type: 'chess:move', move });
      }
    },
    [isOnline, onlineRole],
  );

  const lastActionSeqRef = useRef<number>(-1);

  useEffect(() => {
    if (!onlineRole?.incomingAction) return;
    if (onlineRole.incomingAction.seq === lastActionSeqRef.current) return;
    lastActionSeqRef.current = onlineRole.incomingAction.seq;
    const act = onlineRole.incomingAction.action as { type?: string; move?: ChessMove };
    if (act?.type === 'chess:move' && act.move) {
      commitMove(act.move, true);
    }
  }, [onlineRole?.incomingAction, commitMove]);

  useEffect(() => {
    if (isOnline || mode !== 'bot' || shellStatus !== 'playing' || isCountingDown) return;
    if (state.turn !== 'b') return;
    if (state.status === 'checkmate' || state.status === 'stalemate') return;

    const timer = window.setTimeout(() => {
      const botMove = pickBestBotMove(state, botStrength);
      if (botMove) {
        commitMove(botMove);
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [botStrength, commitMove, isCountingDown, isOnline, mode, shellStatus, state]);

  const legalMovesForSelected = useMemo(() => {
    if (!selected) return [];
    return getLegalMovesForSquare(state, selected.r, selected.c);
  }, [selected, state]);

  const handleSquareClick = (r: number, c: number) => {
    if (shellStatus !== 'playing' || isCountingDown || pendingPromo) return;
    if (state.status === 'checkmate' || state.status === 'stalemate') return;
    if (mode === 'bot' && !isOnline && state.turn === 'b') return;
    if (isOnline && state.turn !== myOnlineColor) return;

    const matchingMoves = legalMovesForSelected.filter((m) => m.to.r === r && m.to.c === c);
    if (matchingMoves.length > 0) {
      if (matchingMoves.some((m) => m.promotion)) {
        setPendingPromo({ from: selected!, to: { r, c } });
        return;
      }
      commitMove(matchingMoves[0]);
      return;
    }

    const clickedPiece = state.board[r][c];
    if (clickedPiece && clickedPiece.color === state.turn) {
      soundEngine.play('click');
      setSelected({ r, c });
    } else {
      setSelected(null);
    }
  };

  const checkedKing = useMemo(() => {
    if (state.status !== 'check' && state.status !== 'checkmate') return null;
    return findKing(state.board, state.turn);
  }, [state.board, state.status, state.turn]);

  const boardFlipped = isOnline && myOnlineColor === 'b';
  const rows = boardFlipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = boardFlipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const activeSeat = state.turn === 'w' ? 0 : 1;
  const activeTheme = getThemeForAvatar(seatAvatars[activeSeat], activeSeat);
  const winIdx = state.winner === 'w' ? 0 : state.winner === 'b' ? 1 : undefined;

  return (
    <GameShell
      title="Chess"
      status={shellStatus}
      stageBg={activeTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={resetGame}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
      winnerSeat={winIdx}
      winnerAvatar={typeof winIdx === 'number' ? seatAvatars[winIdx] : undefined}
      outcomeTitle={
        state.winner === 'draw'
          ? 'Stalemate Draw'
          : `${typeof winIdx === 'number' ? seatAvatars[winIdx].name : 'Player'} Wins by Checkmate`
      }
      outcomeSubtitle="Clean tactical match."
      stats={[
        { label: `${seatAvatars[0].name} Captures`, value: state.capturedB.length },
        { label: `${seatAvatars[1].name} Captures`, value: state.capturedW.length },
      ]}
    >
      <CountdownOverlay countLabel={countLabel} />

      <div className="w-full h-full max-w-5xl mx-auto px-3 pt-14 pb-4 flex flex-col lg:flex-row items-center justify-center gap-5 overflow-hidden">
        <div className="flex-1 w-full h-full min-w-0 min-h-0 flex flex-col items-center justify-center gap-1.5">
          {/* Top Captured Strip */}
          <div className="shrink-0 w-full max-w-[560px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 min-h-[22px]">
              {state.capturedW.map((p, i) => (
                <ChessPieceSvg key={i} type={p.type} color={p.color} size={18} />
              ))}
            </div>
            {state.status === 'check' && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[#FCE8E6] border border-[#F28482] text-xs font-bold text-[#9E3331]">
                Check!
              </span>
            )}
          </div>

          {/* 8x8 Cozy Sage & Cream Chessboard */}
          <AspectBoard
            aspectRatio={1}
            maxWidth={580}
            className="relative rounded-2xl border-[3px] border-[#2B2825] overflow-hidden shadow-md bg-[#FAF7F2]"
          >
            <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
              {rows.map((r) =>
                cols.map((c) => {
                  const isDark = (r + c) % 2 === 1;
                  const piece = state.board[r][c];
                  const isSelected = selected?.r === r && selected?.c === c;
                  const isLegalTarget = legalMovesForSelected.some((m) => m.to.r === r && m.to.c === c);
                  const isLastMove =
                    (state.lastMove?.from.r === r && state.lastMove?.from.c === c) ||
                    (state.lastMove?.to.r === r && state.lastMove?.to.c === c);
                  const isCheckSq = checkedKing?.r === r && checkedKing?.c === c;

                  let bg = isDark ? '#BDD4C5' : '#FAF7F2';
                  if (isLastMove) bg = isDark ? '#D5DEAA' : '#EFEEC8';
                  if (isSelected) bg = '#F2C14E';
                  if (isCheckSq) bg = '#F28482';

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleSquareClick(r, c)}
                      aria-label={`Square ${String.fromCharCode(97 + c)}${8 - r}${
                        piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''
                      }`}
                      style={{ backgroundColor: bg }}
                      className="relative flex items-center justify-center w-full h-full focus-visible:outline-2 focus-visible:outline-[#2B2825] cursor-pointer"
                    >
                      {piece && (
                        <ChessPieceSvg type={piece.type} color={piece.color} size={44} />
                      )}
                      {isLegalTarget && !piece && (
                        <span className="w-3.5 h-3.5 rounded-full bg-[#2B2825]/25 pointer-events-none" />
                      )}
                      {isLegalTarget && piece && (
                        <span className="absolute inset-1 rounded-full border-[3px] border-[#2B2825]/40 pointer-events-none" />
                      )}
                    </button>
                  );
                }),
              )}
            </div>

            {pendingPromo && (
              <div className="absolute inset-0 bg-[#2B2825]/35 flex items-center justify-center p-4">
                <div className="bg-[#FAF7F2] border-2 border-[#2B2825] rounded-2xl p-4 flex flex-col items-center gap-3 shadow-lg">
                  <span className="font-display font-bold text-sm">Promote Pawn</span>
                  <div className="flex items-center gap-2">
                    {(['q', 'r', 'b', 'n'] as Exclude<PieceType, 'p' | 'k'>[]).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() =>
                          commitMove({
                            from: pendingPromo.from,
                            to: pendingPromo.to,
                            promotion: pt,
                          })
                        }
                        className="w-14 h-14 rounded-xl bg-[#F1ECE3] hover:bg-[#F2C14E] border border-[#2B2825] flex items-center justify-center cursor-pointer"
                      >
                        <ChessPieceSvg type={pt} color={state.turn} size={40} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </AspectBoard>

          {/* Bottom Captured Strip */}
          <div className="shrink-0 w-full max-w-[560px] flex items-center justify-end gap-1 min-h-[22px]">
            {state.capturedB.map((p, i) => (
              <ChessPieceSvg key={i} type={p.type} color={p.color} size={18} />
            ))}
          </div>
        </div>

        {/* Right: Stacked Turn Order */}
        <TurnOrderSidebar
          players={[
            { seat: 0, avatar: seatAvatars[0], detail: `Ivory · ${state.capturedB.length} captures` },
            {
              seat: 1,
              avatar: seatAvatars[1],
              isBot: seatAvatars[1].isBot,
              detail: `Espresso · ${state.capturedW.length} captures`,
            },
          ]}
          activeSeat={activeSeat}
          mySeat={isOnline ? onlineRole?.mySeat : undefined}
          extraContent={
            mode === 'bot' && !isOnline ? (
              <button
                type="button"
                onClick={() => setBotStrength((s) => (s === 'easy' ? 'smart' : 'easy'))}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FFFDF8] border border-[#2B2825]/25 hover:bg-[#F1ECE3] text-xs font-bold text-[#2B2825] cursor-pointer text-left"
              >
                Bot Level: {botStrength === 'smart' ? 'Smart' : 'Gentle'} (tap to switch)
              </button>
            ) : undefined
          }
        />
      </div>
    </GameShell>
  );
};

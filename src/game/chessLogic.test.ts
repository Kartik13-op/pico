import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyChessMove,
  createInitialChessState,
  getAllLegalMoves,
  getLegalMovesForSquare,
  pickBestBotMove,
} from './chessLogic';

test('initial chess board has 20 legal opening moves for white', () => {
  const state = createInitialChessState();
  const moves = getAllLegalMoves(state, 'w');
  assert.equal(moves.length, 20);
});

test('fool mate results in checkmate for black', () => {
  let state = createInitialChessState();
  // 1. f3 e5 2. g4 Qh4#
  state = applyChessMove(state, { from: { r: 6, c: 5 }, to: { r: 5, c: 5 } });
  state = applyChessMove(state, { from: { r: 1, c: 4 }, to: { r: 3, c: 4 } });
  state = applyChessMove(state, { from: { r: 6, c: 6 }, to: { r: 4, c: 6 } });
  state = applyChessMove(state, { from: { r: 0, c: 3 }, to: { r: 4, c: 7 } });

  assert.equal(state.status, 'checkmate');
  assert.equal(state.winner, 'b');
});

test('castling becomes legal when path is clear and unattacked', () => {
  const state = createInitialChessState();
  // Clear white f1 bishop and g1 knight
  state.board[7][5] = null;
  state.board[7][6] = null;
  const kingMoves = getLegalMovesForSquare(state, 7, 4);
  assert.equal(kingMoves.some((m) => m.isCastle === 'K' && m.to.c === 6), true);
});

test('bot picks a valid legal move', () => {
  const state = createInitialChessState();
  const move = pickBestBotMove(state, 'smart');
  assert.ok(move !== null);
  const next = applyChessMove(state, move!);
  assert.equal(next.turn, 'b');
});

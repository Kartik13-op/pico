import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDotsEdge,
  checkConnect4Winner,
  createConnect4Board,
  createDotsBoard,
  dropConnect4Disc,
  pickAvailableColorIndex,
  pickConnect4BotCol,
  pickSmartDotsBotMove,
  pickSpyWordPair,
  QUIP_PROMPTS,
  SPY_WORD_PAIRS,
} from './partyGamesLogic.ts';

test('applyDotsEdge claims completed box and rejects duplicate edges', () => {
  let board = createDotsBoard(4);

  const e1 = applyDotsEdge(board, 'h', 0, 0, 0);
  assert.equal(e1.valid, true);
  assert.equal(e1.completedBoxes, 0);
  board = e1.nextBoard;

  // Duplicate edge rejected
  const dup = applyDotsEdge(board, 'h', 0, 0, 1);
  assert.equal(dup.valid, false);

  board = applyDotsEdge(board, 'h', 1, 0, 1).nextBoard;
  board = applyDotsEdge(board, 'v', 0, 0, 0).nextBoard;

  // Completing 4th side scores box for seat 1
  const finish = applyDotsEdge(board, 'v', 0, 1, 1);
  assert.equal(finish.valid, true);
  assert.equal(finish.completedBoxes, 1);
  assert.equal(finish.nextBoard.boxes[0][0], 1);
});

test('pickSmartDotsBotMove takes immediate box completion when available', () => {
  let board = createDotsBoard(4);
  board = applyDotsEdge(board, 'h', 0, 0, 0).nextBoard;
  board = applyDotsEdge(board, 'h', 1, 0, 0).nextBoard;
  board = applyDotsEdge(board, 'v', 0, 0, 0).nextBoard;

  const move = pickSmartDotsBotMove(board);
  assert.deepEqual(
    { kind: move?.kind, r: move?.r, c: move?.c },
    { kind: 'v', r: 0, c: 1 },
  );
});

test('spy word pairs contain Pizza/Burger and pickSpyWordPair returns distinct paired words', () => {
  assert.ok(SPY_WORD_PAIRS.length >= 16);
  assert.ok(SPY_WORD_PAIRS.some(([a, b]) => a === 'Pizza' && b === 'Burger'));
  for (const [a, b] of SPY_WORD_PAIRS) {
    assert.notEqual(a, b);
  }
  const picked = pickSpyWordPair(() => 0.2);
  assert.ok(picked.agentWord && picked.spyWord);
  assert.notEqual(picked.agentWord, picked.spyWord);
  assert.ok(QUIP_PROMPTS.length >= 12);
  assert.equal(new Set(QUIP_PROMPTS).size, QUIP_PROMPTS.length);
});

test('pickAvailableColorIndex reserves unique colors 0..6 and avoids collisions', () => {
  assert.equal(pickAvailableColorIndex([], 2, 7), 2);
  assert.equal(pickAvailableColorIndex([0, 2], 2, 7), 1);
  assert.equal(pickAvailableColorIndex([0, 1, 2, 3, 4, 5], 0, 7), 6);
});

test('Connect Four drops discs, detects 4-in-a-row, and bot blocks wins', () => {
  let board = createConnect4Board();
  for (let i = 0; i < 3; i++) {
    const res = dropConnect4Disc(board, i, 0);
    assert.equal(res.valid, true);
    assert.equal(res.row, 5);
    board = res.nextBoard;
  }
  assert.equal(checkConnect4Winner(board).winner, null);

  // Bot (seat 1) should block human winning move at column 3
  const botCol = pickConnect4BotCol(board, 1, 0, () => 0.5);
  assert.equal(botCol, 3);

  // Diagonal win detection for seat 0
  const diag = createConnect4Board();
  diag[5][0] = 0;
  diag[4][1] = 0;
  diag[3][2] = 0;
  diag[2][3] = 0;
  const win = checkConnect4Winner(diag);
  assert.equal(win.winner, 0);
  assert.equal(win.line.length, 4);
});


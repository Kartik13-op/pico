import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialLudoState,
  getMovableTokenIndices,
  moveLudoToken,
  rollLudoDice,
} from './ludoLogic';

test('token in yard can only exit on rolling 6', () => {
  let state = createInitialLudoState([
    { seat: 0, active: true, isBot: false },
    { seat: 2, active: true, isBot: true },
  ]);

  // Roll 4 -> no movable tokens, passes turn to seat 2
  const after4 = rollLudoDice(state, 4);
  assert.equal(after4.turnSeat, 2);
  assert.equal(after4.phase, 'roll');

  // Seat 2 rolls 6 -> can move all 4 tokens
  const after6 = rollLudoDice(after4, 6);
  assert.equal(after6.phase, 'move');
  assert.deepEqual(getMovableTokenIndices(after6), [0, 1, 2, 3]);

  // Moving token 0 places it at progress 0 and keeps bonus turn
  const { nextState } = moveLudoToken(after6, 0);
  const tok = nextState.tokens.find((t) => t.seat === 2 && t.index === 0);
  assert.equal(tok?.progress, 0);
  assert.equal(nextState.turnSeat, 2);
});

test('capturing opponent on non-safe square sends them back to yard', () => {
  const state = createInitialLudoState([
    { seat: 0, active: true, isBot: false },
    { seat: 1, active: true, isBot: false },
  ]);
  // Seat 0 token 0 at progress 14 (track index 14, not safe)
  // Seat 1 starts at track index 13, so progress 1 is track index 14
  state.tokens.find((t) => t.seat === 0 && t.index === 0)!.progress = 12;
  state.tokens.find((t) => t.seat === 1 && t.index === 0)!.progress = 1;
  state.turnSeat = 0;
  const rolled = rollLudoDice(state, 2);
  const { nextState, captured } = moveLudoToken(rolled, 0);
  assert.equal(captured, true);
  const opp = nextState.tokens.find((t) => t.seat === 1 && t.index === 0);
  assert.equal(opp?.progress, -1);
  assert.equal(nextState.turnSeat, 0); // Bonus roll for capture
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGuess, isValidGuessWord, mergeKeyboardStatus } from './wordyLogic';

test('evaluateGuess handles exact, present, absent, and duplicate letters', () => {
  // Target: APPLE, Guess: ALLEE -> A=correct, L=present, L=absent (only one L? wait APPLE has 1 L? No, APPLE has 1 L? A-P-P-L-E -> 1 L! Let's test A-L-L-E-Y vs A-P-P-L-E)
  // A (0): correct
  // L (1): present (L is at index 3 of APPLE)
  // L (2): absent (already matched the single L in APPLE)
  // E (3): present (E is at index 4 of APPLE)
  // Y (4): absent
  assert.deepEqual(evaluateGuess('ALLEY', 'APPLE'), [
    'correct',
    'present',
    'absent',
    'present',
    'absent',
  ]);
});

test('evaluateGuess prioritizes exact match over earlier duplicate', () => {
  // Target: CRANE, Guess: EERIE -> E(0) absent (E at 4 is exact!), E(1) absent, R(2) present, I(3) absent, E(4) correct
  assert.deepEqual(evaluateGuess('EERIE', 'CRANE'), [
    'absent',
    'absent',
    'present',
    'absent',
    'correct',
  ]);
});

test('mergeKeyboardStatus upgrades status priority correctly', () => {
  let map = mergeKeyboardStatus({}, 'CRANE', ['absent', 'present', 'absent', 'absent', 'correct']);
  assert.equal(map['R'], 'present');
  assert.equal(map['E'], 'correct');
  map = mergeKeyboardStatus(map, 'TRIAL', ['absent', 'correct', 'absent', 'absent', 'absent']);
  assert.equal(map['R'], 'correct');
  assert.equal(map['E'], 'correct');
});

test('isValidGuessWord validates 5-letter format', () => {
  assert.equal(isValidGuessWord('CRANE'), true);
  assert.equal(isValidGuessWord('CAT'), false);
  assert.equal(isValidGuessWord('12345'), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SEAT_AVATARS, MatchSetupConfig, PLAYER_COLORS } from '../types/pico';
import {
  buildDirectMatchSetup,
  DashboardSquadPrefs,
  getSeatAvatar,
  getThemeForAvatar,
} from '../utils/avatarStore';

test('default seat avatars map Coral/Sky/Butter/Mint with distinct shapes', () => {
  assert.equal(DEFAULT_SEAT_AVATARS[0].name, 'Coral');
  assert.equal(DEFAULT_SEAT_AVATARS[0].shape, 'circle');
  assert.equal(DEFAULT_SEAT_AVATARS[1].name, 'Sky');
  assert.equal(DEFAULT_SEAT_AVATARS[1].shape, 'square');
  assert.equal(DEFAULT_SEAT_AVATARS[2].name, 'Butter');
  assert.equal(DEFAULT_SEAT_AVATARS[2].shape, 'triangle');
  assert.equal(DEFAULT_SEAT_AVATARS[3].name, 'Mint');
  assert.equal(DEFAULT_SEAT_AVATARS[3].shape, 'hexagon');
});

test('getThemeForAvatar picks custom color index or falls back safely', () => {
  const custom = { name: 'Grape', colorIndex: 4, shape: 'hexagon' as const };
  assert.equal(getThemeForAvatar(custom, 0).id, PLAYER_COLORS[4].id);
  assert.equal(getThemeForAvatar(null, 2).id, PLAYER_COLORS[2].id);
});

test('getSeatAvatar resolves custom lobby seats and forces star shape on bots', () => {
  const setup: MatchSetupConfig = {
    humanCount: 1,
    botCount: 1,
    teamMode: 'ffa',
    inputMode: 'keyboard',
    seats: [
      {
        seat: 0,
        active: true,
        isBot: false,
        avatar: { name: 'Momo', colorIndex: 5, shape: 'triangle', isBot: false },
      },
      {
        seat: 1,
        active: true,
        isBot: true,
        avatar: { name: 'Sky', colorIndex: 1, shape: 'square', isBot: true },
      },
    ],
  };

  const human = getSeatAvatar(setup, 0);
  assert.equal(human.name, 'Momo');
  assert.equal(human.shape, 'triangle');
  assert.equal(human.isBot, false);

  const bot = getSeatAvatar(setup, 1);
  assert.equal(bot.shape, 'star');
  assert.equal(bot.isBot, true);
  assert.match(bot.name, /Bot$/);
});

test('buildDirectMatchSetup adapts dashboard squad to 2P and 4P games without popups', () => {
  const prefs: DashboardSquadPrefs = {
    seatRoles: ['human', 'bot', 'human', 'off'],
    inputMode: 'keyboard',
    teamMode: 'teams',
  };

  const sumoSetup = buildDirectMatchSetup(
    'sumo',
    1,
    4,
    true,
    true,
    prefs,
    DEFAULT_SEAT_AVATARS.slice(0, 4),
  );
  assert.equal(sumoSetup.humanCount, 2);
  assert.equal(sumoSetup.botCount, 1);
  assert.equal(sumoSetup.seats?.length, 3);

  const chessSetup = buildDirectMatchSetup(
    'chess',
    1,
    2,
    true,
    false,
    prefs,
    DEFAULT_SEAT_AVATARS.slice(0, 4),
  );
  assert.equal(chessSetup.humanCount, 1);
  assert.equal(chessSetup.botCount, 1);
  assert.equal(chessSetup.seats?.length, 2);
});

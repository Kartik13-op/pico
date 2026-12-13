import {
  AvatarProfile,
  DEFAULT_SEAT_AVATARS,
  MatchSeatConfig,
  MatchSetupConfig,
  PLAYER_COLORS,
  PlayerColorTheme,
} from '@/src/types/pico';

const AVATARS_STORAGE_KEY = 'pico_custom_avatars_v1';
const SQUAD_STORAGE_KEY = 'pico_coop_squad_v1';

export function loadSavedAvatars(): AvatarProfile[] {
  try {
    const raw = localStorage.getItem(AVATARS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AvatarProfile[];
      if (Array.isArray(parsed) && parsed.length >= 4) {
        return [0, 1, 2, 3].map((idx) => {
          const a = parsed[idx] || DEFAULT_SEAT_AVATARS[idx];
          return {
            name: String(a.name || DEFAULT_SEAT_AVATARS[idx].name).slice(0, 14),
            colorIndex:
              typeof a.colorIndex === 'number' &&
              a.colorIndex >= 0 &&
              a.colorIndex < PLAYER_COLORS.length
                ? a.colorIndex
                : DEFAULT_SEAT_AVATARS[idx].colorIndex,
            shape: a.shape || DEFAULT_SEAT_AVATARS[idx].shape,
            isBot: false,
          };
        });
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SEAT_AVATARS.slice(0, 4).map((a) => ({ ...a }));
}

export function saveCustomAvatars(avatars: AvatarProfile[]) {
  try {
    localStorage.setItem(AVATARS_STORAGE_KEY, JSON.stringify(avatars.slice(0, 4)));
  } catch {
    // ignore storage errors
  }
}

export type SeatRole = 'off' | 'human' | 'bot';

export interface DashboardSquadPrefs {
  seatRoles: SeatRole[];
  inputMode: 'touch' | 'keyboard';
  teamMode: 'ffa' | 'teams';
}

export function loadSquadPrefs(): DashboardSquadPrefs {
  try {
    const raw = localStorage.getItem(SQUAD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DashboardSquadPrefs>;
      if (Array.isArray(parsed.seatRoles) && parsed.seatRoles.length === 4) {
        const roles = parsed.seatRoles.map((r, idx): SeatRole => {
          if (idx === 0) return 'human';
          return r === 'human' || r === 'bot' ? r : 'off';
        });
        return {
          seatRoles: roles,
          inputMode: parsed.inputMode === 'touch' ? 'touch' : 'keyboard',
          teamMode: parsed.teamMode === 'teams' ? 'teams' : 'ffa',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const coarse =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  return {
    seatRoles: ['human', 'human', 'off', 'off'],
    inputMode: coarse ? 'touch' : 'keyboard',
    teamMode: 'ffa',
  };
}

export function saveSquadPrefs(prefs: DashboardSquadPrefs) {
  try {
    localStorage.setItem(SQUAD_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function getThemeForAvatar(
  avatar?: AvatarProfile | null,
  fallbackSeat = 0,
): PlayerColorTheme {
  if (avatar && typeof avatar.colorIndex === 'number' && PLAYER_COLORS[avatar.colorIndex]) {
    return PLAYER_COLORS[avatar.colorIndex];
  }
  return PLAYER_COLORS[fallbackSeat % PLAYER_COLORS.length];
}

export function getSeatAvatar(
  setup: MatchSetupConfig | undefined,
  seat: number,
  savedAvatars?: AvatarProfile[],
): AvatarProfile {
  const fromSeat = setup?.seats?.find((s) => s.seat === seat);
  if (fromSeat) {
    if (fromSeat.isBot) {
      const baseTheme = getThemeForAvatar(fromSeat.avatar, seat);
      return {
        name: `${baseTheme.name} Bot`,
        colorIndex: fromSeat.avatar.colorIndex,
        shape: 'star',
        isBot: true,
      };
    }
    return fromSeat.avatar;
  }

  const list = savedAvatars ?? loadSavedAvatars();
  const base = list[seat] || DEFAULT_SEAT_AVATARS[seat % DEFAULT_SEAT_AVATARS.length];
  const isBot = setup ? seat >= setup.humanCount : false;
  if (isBot) {
    const t = getThemeForAvatar(base, seat);
    return {
      name: `${t.name} Bot`,
      colorIndex: base.colorIndex,
      shape: 'star',
      isBot: true,
    };
  }
  return base;
}

/**
 * Adapts the dashboard squad directly into a valid MatchSetupConfig for a specific game
 * so clicking any game in the Co-op Library launches immediately without extra popups.
 */
export function buildDirectMatchSetup(
  gameId: string,
  minPlayers: number,
  maxPlayers: number,
  supportsBots: boolean,
  supportsTeams: boolean,
  prefs: DashboardSquadPrefs,
  savedAvatars: AvatarProfile[],
  gameConfig?: import('@/src/types/pico').GameMatchConfig,
): MatchSetupConfig {
  const cappedMax = Math.min(4, maxPlayers);
  const selected: MatchSeatConfig[] = [];

  for (let seat = 0; seat < cappedMax; seat++) {
    const role = prefs.seatRoles[seat] || 'off';
    if (role === 'off') continue;
    const base = savedAvatars[seat] || DEFAULT_SEAT_AVATARS[seat];
    const isBot = role === 'bot' && supportsBots && seat > 0;
    const theme = getThemeForAvatar(base, seat);
    selected.push({
      seat,
      active: true,
      isBot,
      avatar: isBot
        ? {
            name: `${theme.name} Bot`,
            colorIndex: base.colorIndex,
            shape: 'star',
            isBot: true,
          }
        : { ...base, isBot: false },
    });
  }

  // Ensure seat 0 is always present
  if (selected.length === 0) {
    const base = savedAvatars[0] || DEFAULT_SEAT_AVATARS[0];
    selected.push({
      seat: 0,
      active: true,
      isBot: false,
      avatar: { ...base, isBot: false },
    });
  }

  // Games needing at least 2 participants (like Sumo, Ludo, Sub Hunt, Blaster Maze, Color Splash, Air Hockey)
  const needsOpponent =
    gameId !== 'wordy' && gameId !== 'memory' && gameId !== 'flappy' && gameId !== 'berrydrop' && gameId !== 'dots' && minPlayers >= 1;
  const effectiveMin =
    gameId === 'wordy' || gameId === 'memory' || gameId === 'flappy' || gameId === 'berrydrop' || gameId === 'dots'
      ? 1
      : Math.max(2, minPlayers);

  if (needsOpponent && selected.length < effectiveMin && cappedMax >= 2) {
    const nextSeat = [1, 2, 3].find((s) => s < cappedMax && !selected.some((x) => x.seat === s));
    if (typeof nextSeat === 'number') {
      const base = savedAvatars[nextSeat] || DEFAULT_SEAT_AVATARS[nextSeat];
      const theme = getThemeForAvatar(base, nextSeat);
      selected.push({
        seat: nextSeat,
        active: true,
        isBot: supportsBots,
        avatar: supportsBots
          ? {
              name: `${theme.name} Bot`,
              colorIndex: base.colorIndex,
              shape: 'star',
              isBot: true,
            }
          : { ...base, isBot: false },
      });
    }
  }

  // Compact seats cleanly to 0..N-1 (humans first, bots after)
  const compacted: MatchSeatConfig[] = [
    ...selected.filter((s) => !s.isBot),
    ...selected.filter((s) => s.isBot),
  ]
    .slice(0, cappedMax)
    .map((s, idx) => ({
      ...s,
      seat: idx,
    }));

  const humanCount = compacted.filter((s) => !s.isBot).length;
  const botCount = compacted.filter((s) => s.isBot).length;
  const desiredTeamMode = gameConfig?.teamMode ?? prefs.teamMode;

  return {
    humanCount,
    botCount,
    teamMode: supportsTeams && compacted.length === 4 ? desiredTeamMode : 'ffa',
    inputMode: prefs.inputMode,
    seats: compacted,
    gameConfig,
  };
}

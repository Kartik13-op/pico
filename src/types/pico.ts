export type GameId =
  | 'wordy'
  | 'chess'
  | 'ludo'
  | 'carrom'
  | 'archery'
  | 'sumo'
  | 'splash'
  | 'tanks'
  | 'memory'
  | 'hockey'
  | 'pool'
  | 'flappy'
  | 'subhunt'
  | 'drawphone';

export type PlayerCountCategory = 'all' | 'solo' | '2p' | '2-4p' | 'party';
export type GenreCategory = 'all' | 'board' | 'word' | 'action' | 'party';
export type DeviceCategory = 'all' | 'touch' | 'joystick' | 'keyboard';
export type SkillLevel = 'all' | 'kids' | 'casual' | 'gamer';

export type AvatarShape = 'circle' | 'square' | 'triangle' | 'hexagon' | 'star';

export interface PlayerColorTheme {
  id: number;
  name: string;
  defaultShape: AvatarShape;
  solid: string;
  soft: string;
  ink: string;
  border: string;
  keysLabel: string;
}

export interface AvatarProfile {
  name: string;
  colorIndex: number;
  shape: AvatarShape;
  isBot?: boolean;
}

export const PLAYER_COLORS: PlayerColorTheme[] = [
  {
    id: 0,
    name: 'Coral',
    defaultShape: 'circle',
    solid: '#F28482',
    soft: '#FCE8E6',
    ink: '#9E3331',
    border: '#E56B69',
    keysLabel: 'WASD + L-Shift',
  },
  {
    id: 1,
    name: 'Sky',
    defaultShape: 'square',
    solid: '#6BA4E8',
    soft: '#E6F0FC',
    ink: '#214E84',
    border: '#528FD8',
    keysLabel: 'IJKL + R-Shift',
  },
  {
    id: 2,
    name: 'Butter',
    defaultShape: 'triangle',
    solid: '#F2C14E',
    soft: '#FDF5DC',
    ink: '#7D5708',
    border: '#DDA832',
    keysLabel: 'Arrows + Enter',
  },
  {
    id: 3,
    name: 'Mint',
    defaultShape: 'hexagon',
    solid: '#6CC49E',
    soft: '#E5F7EE',
    ink: '#1E5E42',
    border: '#51AE86',
    keysLabel: 'TFGH + R',
  },
  {
    id: 4,
    name: 'Lavender',
    defaultShape: 'circle',
    solid: '#B392E8',
    soft: '#F1EBFC',
    ink: '#4D2F84',
    border: '#9872D6',
    keysLabel: 'Online Seat 5',
  },
  {
    id: 5,
    name: 'Peach',
    defaultShape: 'hexagon',
    solid: '#F5A278',
    soft: '#FEF0E6',
    ink: '#8C431C',
    border: '#E28659',
    keysLabel: 'Online Seat 6',
  },
  {
    id: 6,
    name: 'Berry',
    defaultShape: 'square',
    solid: '#E58EB6',
    soft: '#FCEAF2',
    ink: '#872957',
    border: '#CE6F9B',
    keysLabel: 'Online Seat 7',
  },
];

export const DEFAULT_SEAT_AVATARS: AvatarProfile[] = [
  { name: 'Coral', colorIndex: 0, shape: 'circle', isBot: false },
  { name: 'Sky', colorIndex: 1, shape: 'square', isBot: false },
  { name: 'Butter', colorIndex: 2, shape: 'triangle', isBot: false },
  { name: 'Mint', colorIndex: 3, shape: 'hexagon', isBot: false },
  { name: 'Lavender', colorIndex: 4, shape: 'circle', isBot: false },
  { name: 'Peach', colorIndex: 5, shape: 'hexagon', isBot: false },
  { name: 'Berry', colorIndex: 6, shape: 'square', isBot: false },
];

export interface MatchSeatConfig {
  seat: number;
  active: boolean;
  isBot: boolean;
  avatar: AvatarProfile;
}

export interface MatchSetupConfig {
  humanCount: number;
  botCount: number;
  teamMode: 'ffa' | 'teams';
  inputMode: 'touch' | 'keyboard';
  seats?: MatchSeatConfig[];
}

export interface GameCatalogItem {
  id: GameId;
  title: string;
  tagline: string;
  playerLabel: string;
  minPlayers: number;
  maxPlayers: number;
  onlineMinPlayers?: number;
  onlineMaxPlayers?: number;
  onlineOnly?: boolean;
  supportedPlayerCounts: number[];
  supportsTeams: boolean;
  supportsBots: boolean;
  hasControlModeToggle: boolean;
  playerCategory: Exclude<PlayerCountCategory, 'all'>[];
  genre: Exclude<GenreCategory, 'all'>;
  genreLabel: string;
  devices: Exclude<DeviceCategory, 'all'>[];
  deviceLabel: string;
  skill: Exclude<SkillLevel, 'all'>;
  skillLabel: string;
  onlineSupported: boolean;
  accentColor: string;
  surfaceTint: string;
  controlsHint: string;
}

export const GAMES_CATALOG: GameCatalogItem[] = [
  {
    id: 'sumo',
    title: 'Sumo Bump',
    tagline: 'Nudge friends out of the cozy shrinking ring.',
    playerLabel: '2–4 Players',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 4,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: true,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['2p', '2-4p'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['joystick', 'keyboard', 'touch'],
    deviceLabel: 'Stick · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#F28482',
    surfaceTint: '#FCE8E6',
    controlsHint: 'Corner sticks or WASD+L-Shift / IJKL+R-Shift / Arrows+Enter / TFGH+R',
  },
  {
    id: 'splash',
    title: 'Color Splash',
    tagline: 'Roll around the canvas and claim the most tiles.',
    playerLabel: '2–4 Players',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 4,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: true,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['2p', '2-4p'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['joystick', 'keyboard', 'touch'],
    deviceLabel: 'Stick · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#6CC49E',
    surfaceTint: '#E5F7EE',
    controlsHint: 'Corner sticks or WASD / IJKL / Arrows / TFGH',
  },
  {
    id: 'memory',
    title: 'Emoji Memory',
    tagline: 'Flip cozy cards, match emoji pairs, and score points.',
    playerLabel: '1–4 Players',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 4,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: false,
    playerCategory: ['solo', '2p', '2-4p'],
    genre: 'word',
    genreLabel: 'Word & Puzzle',
    devices: ['touch'],
    deviceLabel: 'Tap · Mouse',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#F2C14E',
    surfaceTint: '#FDF5DC',
    controlsHint: 'Tap two cards per turn to uncover matching emoji pairs',
  },
  {
    id: 'flappy',
    title: 'Flappy Duel',
    tagline: 'Split gravity toward your edge while sharing the same pipes.',
    playerLabel: '1–2 Players',
    minPlayers: 1,
    maxPlayers: 2,
    supportedPlayerCounts: [1, 2],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['solo', '2p'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Tap · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: false,
    accentColor: '#6BA4E8',
    surfaceTint: '#E6F0FC',
    controlsHint: 'Tap your side or press W/L-Shift (P1) and I/R-Shift (P2)',
  },
  {
    id: 'ludo',
    title: 'Ludo',
    tagline: 'Classic cross-track race to bring all four tokens home.',
    playerLabel: '2–4 Players',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 4,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: true,
    supportsBots: true,
    hasControlModeToggle: false,
    playerCategory: ['2p', '2-4p'],
    genre: 'board',
    genreLabel: 'Board & Classic',
    devices: ['touch'],
    deviceLabel: 'Tap · Mouse',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#F2C14E',
    surfaceTint: '#FDF5DC',
    controlsHint: 'Tap 3D die to roll, then tap a glowing token to hop',
  },
  {
    id: 'wordy',
    title: 'Wordy',
    tagline: 'Guess the hidden five-letter word in six tries.',
    playerLabel: 'Solo · 7P Online',
    minPlayers: 1,
    maxPlayers: 1,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1],
    supportsTeams: false,
    supportsBots: false,
    hasControlModeToggle: false,
    playerCategory: ['solo'],
    genre: 'word',
    genreLabel: 'Word & Puzzle',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Tap · Keys',
    skill: 'casual',
    skillLabel: 'Casual',
    onlineSupported: true,
    accentColor: '#6CC49E',
    surfaceTint: '#E5F7EE',
    controlsHint: 'Type letters or tap the keypad; online host picks custom or blind random word',
  },
  {
    id: 'drawphone',
    title: 'Draw & Tell',
    tagline: 'Write a funny sentence, sketch a stranger’s prompt, then reveal all.',
    playerLabel: '2–7 Online',
    minPlayers: 2,
    maxPlayers: 7,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    onlineOnly: true,
    supportedPlayerCounts: [2, 3, 4, 5, 6, 7],
    supportsTeams: false,
    supportsBots: false,
    hasControlModeToggle: false,
    playerCategory: ['2-4p', 'party'],
    genre: 'party',
    genreLabel: 'Online Drawing',
    devices: ['touch'],
    deviceLabel: 'Draw · Type',
    skill: 'kids',
    skillLabel: 'Party Fun',
    onlineSupported: true,
    accentColor: '#B392E8',
    surfaceTint: '#F1EBFC',
    controlsHint: 'Write a secret prompt, draw a random one in 4 mins, enjoy the big reveal',
  },
  {
    id: 'hockey',
    title: 'Air Hockey',
    tagline: 'Glide your avatar striker and blast the puck into the goal.',
    playerLabel: '2v2 · 1v1',
    minPlayers: 1,
    maxPlayers: 4,
    supportedPlayerCounts: [1, 2, 4],
    supportsTeams: true,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['2p', '2-4p'],
    genre: 'action',
    genreLabel: 'Action & Duel',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Drag · Keys',
    skill: 'casual',
    skillLabel: 'Casual',
    onlineSupported: false,
    accentColor: '#F28482',
    surfaceTint: '#FCE8E6',
    controlsHint: 'Drag striker directly with finger/mouse or use WASD & IJKL',
  },
  {
    id: 'pool',
    title: 'Cozy Pool',
    tagline: 'Line up bank shots and sink solids or stripes cleanly.',
    playerLabel: '1–2 Players',
    minPlayers: 1,
    maxPlayers: 2,
    supportedPlayerCounts: [1, 2],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: false,
    playerCategory: ['solo', '2p'],
    genre: 'board',
    genreLabel: 'Board & Classic',
    devices: ['touch'],
    deviceLabel: 'Drag · Mouse',
    skill: 'casual',
    skillLabel: 'Casual',
    onlineSupported: false,
    accentColor: '#6CC49E',
    surfaceTint: '#E5F7EE',
    controlsHint: 'Pull back from the cue ball to aim and shoot',
  },
  {
    id: 'carrom',
    title: 'Carrom',
    tagline: 'Slide your avatar striker, pull back, and pocket the queen.',
    playerLabel: '1–2 Players',
    minPlayers: 1,
    maxPlayers: 2,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 2,
    supportedPlayerCounts: [1, 2],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: false,
    playerCategory: ['solo', '2p'],
    genre: 'board',
    genreLabel: 'Board & Classic',
    devices: ['touch'],
    deviceLabel: 'Drag · Mouse',
    skill: 'casual',
    skillLabel: 'Casual',
    onlineSupported: true,
    accentColor: '#F2C14E',
    surfaceTint: '#FDF5DC',
    controlsHint: 'Slide along baseline, drag striker back to aim & flick',
  },
  {
    id: 'archery',
    title: 'Archery Duel',
    tagline: 'Read the breeze, draw your bow, and hit bullseye.',
    playerLabel: '1–2 Players',
    minPlayers: 1,
    maxPlayers: 2,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 2,
    supportedPlayerCounts: [1, 2],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['solo', '2p'],
    genre: 'action',
    genreLabel: 'Action & Duel',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Drag · Keys',
    skill: 'casual',
    skillLabel: 'Casual',
    onlineSupported: true,
    accentColor: '#6BA4E8',
    surfaceTint: '#E6F0FC',
    controlsHint: 'Drag in your side or hold W/S+L-Shift (P1) / I/K+R-Shift (P2)',
  },
  {
    id: 'subhunt',
    title: 'Sub Hunt',
    tagline: 'Each captain hides subs in private waters—target anyone to sink them.',
    playerLabel: '2–4 Co-op · 7P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: false,
    playerCategory: ['solo', '2p', '2-4p', 'party'],
    genre: 'board',
    genreLabel: 'Board & Classic',
    devices: ['touch'],
    deviceLabel: 'Tap · Mouse',
    skill: 'casual',
    skillLabel: 'Casual',
    onlineSupported: true,
    accentColor: '#6BA4E8',
    surfaceTint: '#E6F0FC',
    controlsHint: 'Hide subs in your ocean, then pick any rival ocean to fire cannons',
  },
  {
    id: 'chess',
    title: 'Chess',
    tagline: 'Classic strategy with smart bot or pass-and-play.',
    playerLabel: '1–2 Players',
    minPlayers: 1,
    maxPlayers: 2,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 2,
    supportedPlayerCounts: [1, 2],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: false,
    playerCategory: ['solo', '2p'],
    genre: 'board',
    genreLabel: 'Board & Classic',
    devices: ['touch'],
    deviceLabel: 'Tap · Mouse',
    skill: 'gamer',
    skillLabel: 'Pro / Gamers',
    onlineSupported: true,
    accentColor: '#6BA4E8',
    surfaceTint: '#E6F0FC',
    controlsHint: 'Tap a piece to see legal moves, tap destination to move',
  },
  {
    id: 'tanks',
    title: 'Blaster Maze',
    tagline: 'Dash with avatar blasters and bounce shots off maze walls.',
    playerLabel: '2–4 Co-op · 7P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: true,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['2p', '2-4p', 'party'],
    genre: 'action',
    genreLabel: 'Action & Duel',
    devices: ['joystick', 'keyboard'],
    deviceLabel: 'Stick · Keys',
    skill: 'gamer',
    skillLabel: 'Pro / Gamers',
    onlineSupported: true,
    accentColor: '#F28482',
    surfaceTint: '#FCE8E6',
    controlsHint: 'Corner sticks or WASD+L-Shift / IJKL+R-Shift / Arrows+Enter',
  },
];

export interface RoomMember {
  id: string;
  name: string;
  seat: number;
  ready: boolean;
  avatar?: AvatarProfile;
}

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  seat: number;
  avatar?: AvatarProfile;
  text: string;
  timestamp: number;
}

export interface SpectatorSnapshot {
  title: string;
  summary: string;
  entries: Array<{
    seat: number;
    name: string;
    scoreLabel: string;
    eliminated?: boolean;
  }>;
  updatedAt: number;
}

export interface DrawPhoneEntry {
  chainId: string;
  topic: string;
  sentence: string;
  authorId: string;
  authorName: string;
  authorSeat: number;
  authorAvatar?: AvatarProfile;
  painterId: string;
  painterName: string;
  painterSeat: number;
  painterAvatar?: AvatarProfile;
  drawingDataUrl: string | null;
}

export interface DrawPhoneRoomState {
  phase: 'write' | 'draw' | 'reveal';
  topicsByMemberId: Record<string, string>;
  submittedPromptsCount: number;
  submittedDrawingsCount: number;
  totalParticipants: number;
  drawDeadlineMs: number | null;
  myAssignedSentence: string | null;
  myAssignedTopic: string | null;
  hasSubmittedPrompt: boolean;
  hasSubmittedDrawing: boolean;
  results: DrawPhoneEntry[];
}

export interface WordyOnlineProgress {
  memberId: string;
  name: string;
  seat: number;
  avatar?: AvatarProfile;
  guessesCount: number;
  finished: boolean;
  won: boolean;
  rows: Array<Array<'correct' | 'present' | 'absent'>>;
}

export interface WordyOnlineRoomState {
  phase: 'setup' | 'play' | 'results';
  targetWordKnown: string | null; // Revealed in 'results' (or to host only if host wrote custom word)
  mode: 'custom' | 'random' | null;
  progress: WordyOnlineProgress[];
}

export interface OnlineRoom {
  code: string;
  hostId: string;
  gameId: GameId;
  started: boolean;
  isPrivate?: boolean;
  password?: string;
  members: RoomMember[];
  activePlayerIds: string[];
  botSeats: number[];
  spectatorIds: string[];
  chat: RoomChatMessage[];
  spectatorSnapshot: SpectatorSnapshot | null;
}

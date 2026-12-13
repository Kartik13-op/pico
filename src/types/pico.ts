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
  | 'drawphone'
  | 'crowntag'
  | 'berrydrop'
  | 'tiledrop'
  | 'dots'
  | 'spyagent'
  | 'quipclash'
  | 'snake'
  | 'hotpotato'
  | 'redlight'
  | 'connect4'
  | 'reaction';

export type PlayerCountCategory = 'all' | 'solo' | '2p' | '2-4p' | 'party';
export type GenreCategory = 'all' | 'board' | 'word' | 'action' | 'party';
export type DeviceCategory = 'all' | 'touch' | 'joystick' | 'keyboard';
export type SkillLevel = 'all' | 'kids' | 'casual' | 'gamer';

export type AvatarShape = 'circle' | 'square' | 'triangle' | 'hexagon' | 'star';

export type MemoryDifficulty = 'easy' | 'medium' | 'hard';
export type SubHuntGridSize = 6 | 8 | 10;
export type DotsGridSize = 4 | 5;

export interface GameMatchConfig {
  memoryDifficulty?: MemoryDifficulty;
  subHuntGridSize?: SubHuntGridSize;
  dotsGridSize?: DotsGridSize;
  teamMode?: 'ffa' | 'teams';
}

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
    keysLabel: 'WASD + Q',
  },
  {
    id: 1,
    name: 'Sky',
    defaultShape: 'square',
    solid: '#6BA4E8',
    soft: '#E6F0FC',
    ink: '#214E84',
    border: '#528FD8',
    keysLabel: 'TFGH + R',
  },
  {
    id: 2,
    name: 'Butter',
    defaultShape: 'triangle',
    solid: '#F2C14E',
    soft: '#FDF5DC',
    ink: '#7D5708',
    border: '#DDA832',
    keysLabel: 'IJKL + U',
  },
  {
    id: 3,
    name: 'Mint',
    defaultShape: 'hexagon',
    solid: '#6CC49E',
    soft: '#E5F7EE',
    ink: '#1E5E42',
    border: '#51AE86',
    keysLabel: 'Arrows + R-Ctrl',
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
  gameConfig?: GameMatchConfig;
}

export interface GameCatalogItem {
  id: GameId;
  title: string;
  tagline: string;
  howToPlay: string[];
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
    howToPlay: [
      'Bump rivals out past the dashed boundary of the shrinking ring.',
      'Hit your Dash action for a heavy knockback burst.',
      'First player or team to score 3 ring-outs wins the trophy!',
    ],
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
    controlsHint: '45° snapped corner sticks or WASD+Q / TFGH+R / IJKL+U / Arrows+R-Ctrl',
  },
  {
    id: 'splash',
    title: 'Color Splash',
    tagline: 'Roll around the canvas and claim the most tiles.',
    howToPlay: [
      'Glide over tiles to paint them in your buddy’s color.',
      'Grab spinning golden stars to splash a 3×3 burst of tiles!',
      'Whoever covers the highest percentage after 35 seconds wins.',
    ],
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
    controlsHint: '45° snapped corner sticks or WASD / TFGH / IJKL / Arrow Keys',
  },
  {
    id: 'memory',
    title: 'Emoji Memory',
    tagline: 'Flip cozy cards, match emoji pairs, and score points.',
    howToPlay: [
      'Take turns flipping two cards to reveal matching emoji pairs.',
      'Matched pairs fly to your corner and give you another turn!',
      'Choose Easy (12 cards), Medium (16 cards), or Hard (24 cards).',
    ],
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
    controlsHint: 'Tap or click two hidden cards per turn to find matching pairs',
  },
  {
    id: 'flappy',
    title: 'Flappy Duel',
    tagline: 'Split gravity toward your edge while sharing the same pipes.',
    howToPlay: [
      'Fly through shared gaps between approaching pipes without touching the borders.',
      'In 3–4P mode, Coral & Sky fall toward the bottom edge while Butter & Mint float toward the opposite top edge!',
      'Tap your corner section on touch screens or press your seat’s flap key.',
    ],
    playerLabel: '1–4 Players',
    minPlayers: 1,
    maxPlayers: 4,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['solo', '2p', '2-4p'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Tap · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: false,
    accentColor: '#6BA4E8',
    surfaceTint: '#E6F0FC',
    controlsHint: 'Tap your corner zone or press W/Q (P1), T/R (P2), I/U (P3), Up/R-Ctrl (P4)',
  },
  {
    id: 'crowntag',
    title: 'Crown Tag',
    tagline: 'Snatch the golden crown and keep it away from dashing friends.',
    howToPlay: [
      'Grab the golden crown in the center to start ticking up crown points.',
      'If another buddy tags you while wearing it, the crown transfers to them!',
      'Dash with your action button to dodge chasers or steal the crown first to 15 pts.',
    ],
    playerLabel: '2–4 Co-op · 7P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['2p', '2-4p', 'party'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['joystick', 'keyboard', 'touch'],
    deviceLabel: 'Stick · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#F2C14E',
    surfaceTint: '#FDF5DC',
    controlsHint: '45° snapped sticks or WASD+Q / TFGH+R / IJKL+U / Arrows+R-Ctrl to dash',
  },
  {
    id: 'berrydrop',
    title: 'Berry Catch',
    tagline: 'Scoop falling berries and golden fruit while dodging prickly cones.',
    howToPlay: [
      'Slide across the forest clearing to catch sweet berries (+1 pt) and golden stars (+3 pts).',
      'Avoid spiky pinecones (-2 pts) falling from the branches!',
      'Press your action button for a speedy side-hop during the 35-second harvest.',
    ],
    playerLabel: '1–4 Co-op · 4P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 4,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['solo', '2p', '2-4p'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['joystick', 'keyboard', 'touch'],
    deviceLabel: 'Stick · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#E58EB6',
    surfaceTint: '#FCEAF2',
    controlsHint: 'Move Left/Right with 45° stick or A/D, F/H, J/L, Left/Right + Action to boost',
  },
  {
    id: 'tiledrop',
    title: 'Crumble Hex',
    tagline: 'Hop across pastel tiles before they vanish beneath your feet.',
    howToPlay: [
      'Every tile you step onto cracks and crumbles away moments later.',
      'Keep moving and use your Hop action to leap past gaps!',
      'Last buddy still standing on solid tiles wins the round (first to 3 wins).',
    ],
    playerLabel: '2–4 Co-op · 7P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['2p', '2-4p', 'party'],
    genre: 'action',
    genreLabel: 'Action & Duel',
    devices: ['joystick', 'keyboard', 'touch'],
    deviceLabel: 'Stick · Keys',
    skill: 'casual',
    skillLabel: 'Casual',
    onlineSupported: true,
    accentColor: '#B392E8',
    surfaceTint: '#F1EBFC',
    controlsHint: '45° snapped sticks or 4P keys + Q/R/U/R-Ctrl to leap over holes',
  },
  {
    id: 'dots',
    title: 'Cozy Squares',
    tagline: 'Connect neighboring dots, close boxes in your color, and chain turns.',
    howToPlay: [
      'Tap any faint dashed edge between two dots to draw your line.',
      'Completing the 4th side of a square claims that box AND earns an extra turn!',
      'Choose 4×4 or 5×5 box grid before launching.',
    ],
    playerLabel: '1–4 Co-op · 4P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 4,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: false,
    playerCategory: ['solo', '2p', '2-4p'],
    genre: 'board',
    genreLabel: 'Board & Classic',
    devices: ['touch'],
    deviceLabel: 'Tap · Mouse',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#6CC49E',
    surfaceTint: '#E5F7EE',
    controlsHint: 'Tap or click any open horizontal or vertical line between two dots',
  },
  {
    id: 'ludo',
    title: 'Ludo',
    tagline: 'Classic cross-track race to bring all four tokens home.',
    howToPlay: [
      'Roll a 6 to launch a token onto the board and earn a bonus roll.',
      'Land on rivals outside safe star squares to send them back to base.',
      'Get all 4 tokens safely into the center home triangle first!',
    ],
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
    howToPlay: [
      'Enter valid 5-letter words: Mint = exact spot, Butter = wrong spot, Warm Gray = not in word.',
      'Side-by-side grid and keypad keep every clue visible at once.',
      'In Online mode, the host sets a secret word or picks a blind random word!',
    ],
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
    controlsHint: 'Type letters or tap the side keypad; press Enter to submit guess',
  },
  {
    id: 'drawphone',
    title: 'Draw & Tell',
    tagline: 'Write a funny sentence, sketch a stranger’s prompt, then reveal all.',
    howToPlay: [
      'Everyone secretly writes a funny sentence on their random topic.',
      'Each sentence is secretly assigned to another artist to sketch within 4 minutes.',
      'When everyone finishes, enjoy the gallery showing both author & artist!',
    ],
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
    id: 'spyagent',
    title: 'Secret Spy',
    tagline: 'Spot the hidden Spy who received a slightly different word!',
    howToPlay: [
      'Everyone receives a secret word—agents share one word (e.g. "Pizza") while 1 hidden Spy gets a close match (e.g. "Burger").',
      'Discuss clues in the simple chat without being too obvious!',
      'Vote out the player whose word feels slightly off.',
    ],
    playerLabel: '3–7 Online',
    minPlayers: 3,
    maxPlayers: 7,
    onlineMinPlayers: 3,
    onlineMaxPlayers: 7,
    onlineOnly: true,
    supportedPlayerCounts: [3, 4, 5, 6, 7],
    supportsTeams: false,
    supportsBots: false,
    hasControlModeToggle: false,
    playerCategory: ['party'],
    genre: 'word',
    genreLabel: 'Online Mystery',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Chat · Vote',
    skill: 'casual',
    skillLabel: 'Social Party',
    onlineSupported: true,
    accentColor: '#F5A278',
    surfaceTint: '#FEF0E6',
    controlsHint: 'Discuss subtle word clues in chat and vote for the Spy',
  },
  {
    id: 'quipclash',
    title: 'Caption Clash',
    tagline: 'Write witty punchlines to wild prompts and vote on the funniest!',
    howToPlay: [
      'Everyone writes a hilarious answer to the same party prompt across 3 rounds.',
      'Answers appear anonymously side-by-side—vote for your favorite (you can’t vote for yourself!).',
      'Earn 2 points per vote plus bonus points for the crowd favorite!',
    ],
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
    genreLabel: 'Online Comedy',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Type · Vote',
    skill: 'kids',
    skillLabel: 'Party Fun',
    onlineSupported: true,
    accentColor: '#E58EB6',
    surfaceTint: '#FCEAF2',
    controlsHint: 'Type your punchline, vote on anonymous answers, climb the podium',
  },
  {
    id: 'hockey',
    title: 'Air Hockey',
    tagline: 'Glide your avatar striker and blast the puck into the goal.',
    howToPlay: [
      'Defend your half of the rink and slap the puck into your rival’s goal.',
      'Supports 1v1 or chaotic 2v2 four-player rink matches!',
      'First side to score 7 goals claims victory.',
    ],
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
    controlsHint: 'Drag striker directly, use 45° snapped stick, or WASD / TFGH / IJKL / Arrows',
  },
  {
    id: 'pool',
    title: 'Cozy Pool',
    tagline: 'Line up bank shots and sink solids or stripes cleanly.',
    howToPlay: [
      'Drag back from the cue ball to aim and adjust shot power.',
      'Pocket all of your assigned Solids or Stripes, then sink the 8-ball to win.',
      'Sinking an opponent’s ball or fouling ends your turn.',
    ],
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
    howToPlay: [
      'Slide your striker along your baseline, then pull back to aim and flick.',
      'Pocket all your carrom coins—and cover the Red Queen for a +3 bonus!',
      'Pocketing your own piece grants an extra shot.',
    ],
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
    howToPlay: [
      'Watch the wind indicator before pulling back your bowstring.',
      'Match angle and power to hit the center bullseye (10 pts)!',
      'Best total score after 5 arrows wins the duel.',
    ],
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
    controlsHint: 'Drag on your side or hold W/S+Q (P1) / T/G+R (P2)',
  },
  {
    id: 'subhunt',
    title: 'Sub Hunt',
    tagline: 'Each captain hides subs in private waters—target anyone to sink them.',
    howToPlay: [
      'Hide your 4 submarines on your private ocean grid (choose 6×6, 8×8, or 10×10).',
      'On your turn, your own water dims while all rival waters light up—click any rival square to fire!',
      'Hits let you fire again! Last captain with afloat submarines wins.',
    ],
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
    controlsHint: 'Place your subs secretly, then tap any highlighted rival water cell to fire',
  },
  {
    id: 'chess',
    title: 'Chess',
    tagline: 'Classic strategy with smart bot or pass-and-play.',
    howToPlay: [
      'Tap any piece in your color to highlight legal moves and captures.',
      'Defend your King while coordinating attacks for Checkmate!',
      'Play against the Star Bot or challenge a friend locally or online.',
    ],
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
    howToPlay: [
      'Steer your blaster buddy through the cozy maze walls.',
      'Fire bouncing pellets that ricochet up to 3 times to tag opponents!',
      'Up to 4 players in Co-op and up to 7 players in Online rooms.',
    ],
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
    controlsHint: '45° snapped corner sticks or WASD+Q / TFGH+R / IJKL+U / Arrows+R-Ctrl',
  },
  {
    id: 'snake',
    title: 'Tail Train',
    tagline: 'Slither as a train of your buddy shapes and outlast rivals.',
    howToPlay: [
      'Collect glowing fruits to grow a longer train of your avatar shape behind your buddy head.',
      'Use your action button for a quick turbo slither to cut off opponents!',
      'Steer clear of walls and other trains—last buddy slithering or highest fruit score wins.',
    ],
    playerLabel: '1–4 Co-op · 7P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['solo', '2p', '2-4p', 'party'],
    genre: 'action',
    genreLabel: 'Action & Duel',
    devices: ['joystick', 'keyboard', 'touch'],
    deviceLabel: 'Stick · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#6CC49E',
    surfaceTint: '#E5F7EE',
    controlsHint: '45° corner stick or WASD+Q / TFGH+R / IJKL+U / Arrows+R-Ctrl to boost',
  },
  {
    id: 'hotpotato',
    title: 'Bomb Pass',
    tagline: 'Toss the ticking cozy bomb to someone else before it pops!',
    howToPlay: [
      'Whoever holds the sizzling bomb ticks down toward Boom!',
      'Tag any rival buddy or dash near them to pass the bomb away.',
      'Holders when the fuse hits zero are eliminated—last buddy standing wins!',
    ],
    playerLabel: '2–4 Co-op · 7P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['2p', '2-4p', 'party'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['joystick', 'keyboard', 'touch'],
    deviceLabel: 'Stick · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#F5A278',
    surfaceTint: '#FEF0E6',
    controlsHint: '45° corner stick or 4P keys + Q/R/U/R-Ctrl to dash & pass',
  },
  {
    id: 'redlight',
    title: 'Cozy Freeze',
    tagline: 'Sprint toward the finish on Green Light and freeze solid on Red!',
    howToPlay: [
      'Hold your dash key or tap/hold your seat zone while the Lantern is Mint Green.',
      'Release BEFORE the Owl turns on Coral Red—moving during Red sends you backward!',
      'First buddy across the checkered ribbon wins the race.',
    ],
    playerLabel: '1–4 Co-op · 7P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['solo', '2p', '2-4p', 'party'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Hold · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#6CC49E',
    surfaceTint: '#E5F7EE',
    controlsHint: 'Hold your corner zone or Q / R / U / R-Ctrl (or W / T / I / Up) to sprint',
  },
  {
    id: 'connect4',
    title: 'Drop Four',
    tagline: 'Line up four buddy discs horizontally, vertically, or diagonally.',
    howToPlay: [
      'Take turns dropping one of your pastel buddy discs into any open column.',
      'Gravity slides each disc to the lowest free slot in the 7×6 rack.',
      'First player to connect 4 buddy discs in a row wins!',
    ],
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
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#F2C14E',
    surfaceTint: '#FDF5DC',
    controlsHint: 'Tap or click any column to drop your buddy disc',
  },
  {
    id: 'reaction',
    title: 'Snap Reflex',
    tagline: 'Wait for the matching buddy flash—fastest finger wins the round!',
    howToPlay: [
      'Watch the center spotlight card! Don’t tap on decoy shapes or false alarms.',
      'As soon as the Golden Crown Bell flashes "SNAP!", hit your button first!',
      'False starts cost 1 point; first player to 5 points wins the match!',
    ],
    playerLabel: '2–4 Co-op · 7P Online',
    minPlayers: 1,
    maxPlayers: 4,
    onlineMinPlayers: 2,
    onlineMaxPlayers: 7,
    supportedPlayerCounts: [1, 2, 3, 4],
    supportsTeams: false,
    supportsBots: true,
    hasControlModeToggle: true,
    playerCategory: ['2p', '2-4p', 'party'],
    genre: 'party',
    genreLabel: 'Party Reflex',
    devices: ['touch', 'keyboard'],
    deviceLabel: 'Tap · Keys',
    skill: 'kids',
    skillLabel: 'Little Kids',
    onlineSupported: true,
    accentColor: '#B392E8',
    surfaceTint: '#F1EBFC',
    controlsHint: 'Tap your pad or press Q/W (P1), R/T (P2), U/I (P3), R-Ctrl/Up (P4)',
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

export interface SpyAgentPlayerInfo {
  memberId: string;
  name: string;
  seat: number;
  avatar?: AvatarProfile;
  hasVoted: boolean;
  votesReceived: number;
}

export interface SpyAgentRoomState {
  phase: 'clue' | 'vote' | 'reveal';
  myWord: string;
  isSpy: boolean | null;
  agentWord: string | null;
  spyWord: string | null;
  spyId: string | null;
  votedTargetId: string | null;
  players: SpyAgentPlayerInfo[];
  outcome: 'agents_win' | 'spy_win' | null;
  outcomeReason: string;
}

export interface QuipClashAnswerItem {
  answerId: string;
  authorId: string;
  authorName?: string;
  authorSeat?: number;
  authorAvatar?: AvatarProfile;
  text: string;
  voterIds: string[];
}

export interface QuipClashPlayerScore {
  memberId: string;
  name: string;
  seat: number;
  avatar?: AvatarProfile;
  score: number;
  hasSubmitted: boolean;
  hasVoted: boolean;
}

export interface QuipClashRoomState {
  phase: 'write' | 'vote' | 'round_results' | 'final';
  round: number;
  totalRounds: number;
  prompt: string;
  submittedCount: number;
  votedCount: number;
  totalParticipants: number;
  mySubmitted: boolean;
  myVotedAnswerId: string | null;
  answers: QuipClashAnswerItem[];
  scores: QuipClashPlayerScore[];
}

export interface OnlineRoom {
  code: string;
  hostId: string;
  gameId: GameId;
  gameConfig?: GameMatchConfig;
  started: boolean;
  isPrivate?: boolean;
  hasPassword?: boolean;
  password?: string;
  members: RoomMember[];
  activePlayerIds: string[];
  botSeats: number[];
  spectatorIds: string[];
  chat: RoomChatMessage[];
  spectatorSnapshot: SpectatorSnapshot | null;
}

export interface OpenRoomSummary {
  code: string;
  hostName: string;
  hostAvatar?: AvatarProfile;
  gameId: GameId;
  memberCount: number;
  maxPlayers: number;
  started: boolean;
  hasPassword: boolean;
  updatedAt: number;
}

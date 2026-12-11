export type LetterStatus = 'empty' | 'tbd' | 'correct' | 'present' | 'absent';

export const TARGET_WORDS: string[] = [
  'APPLE', 'BAKER', 'BEACH', 'BERRY', 'BLOOM', 'BREAD', 'BRICK', 'BRUSH', 'CANDY', 'CHAIR',
  'CHALK', 'CHARM', 'CHESS', 'CHIME', 'CLEAN', 'CLOUD', 'CLOWN', 'CORAL', 'COZY', 'CRAFT',
  'CRANE', 'CREAM', 'CRISP', 'CROWN', 'DANCE', 'DAISY', 'DREAM', 'DRIFT', 'EAGLE', 'EARTH',
  'EMBER', 'FAIRY', 'FEAST', 'FIELD', 'FLAME', 'FLASH', 'FLOAT', 'FLOCK', 'FLUTE', 'FROST',
  'FRUIT', 'GHOST', 'GIANT', 'GLASS', 'GLOBE', 'GLOVE', 'GRAPE', 'GRASS', 'GREEN', 'HAPPY',
  'HEART', 'HONEY', 'HOUSE', 'JELLY', 'JOLLY', 'JUICE', 'KOALA', 'LEMON', 'LIGHT', 'LILAC',
  'LUCKY', 'LUNCH', 'MAGIC', 'MAPLE', 'MELON', 'MERRY', 'MINTY', 'MIRTH', 'MUSIC', 'NIGHT',
  'NOBLE', 'NORTH', 'OCEAN', 'OLIVE', 'OTTER', 'PAINT', 'PANDA', 'PAPER', 'PARTY', 'PEACH',
  'PEARL', 'PEBBLE', 'PIANO', 'PILOT', 'PIXEL', 'PLANT', 'PLUSH', 'PRISM', 'PUPPY', 'QUILT',
  'RADIO', 'RAINY', 'RIVER', 'ROBIN', 'ROBOT', 'ROUND', 'ROYAL', 'SANDY', 'SHELL', 'SHINE',
  'SHORE', 'SLATE', 'SMILE', 'SNAIL', 'SNOWY', 'SOLAR', 'SOUND', 'SPARK', 'SPICE', 'SPOON',
  'SPRING', 'STAR', 'STEAM', 'STONE', 'STORM', 'STORY', 'SUGAR', 'SUNNY', 'SWEET', 'SWING',
  'TABLE', 'TIGER', 'TOAST', 'TOWER', 'TRACE', 'TRAIN', 'TREAT', 'TULIP', 'UMBRA', 'UNITY',
  'VALUE', 'VIVID', 'VOICE', 'WATER', 'WHALE', 'WHEAT', 'WINDY', 'WORLD', 'YACHT', 'YOUTH',
  'ZEBRA', 'ZESTY',
].filter((w) => w.length === 5);

const EXTRA_VALID_GUESSES: string[] = [
  'ABOUT', 'ABOVE', 'ACTOR', 'ACUTE', 'ADIEU', 'ADMIT', 'ADOPT', 'ADULT', 'AFTER', 'AGAIN',
  'AGENT', 'AGREE', 'AHEAD', 'ALARM', 'ALBUM', 'ALERT', 'ALIEN', 'ALIGN', 'ALIKE', 'ALIVE',
  'ALLOW', 'ALONE', 'ALONG', 'ALTER', 'AMBER', 'AMONG', 'ANGER', 'ANGLE', 'ANGRY', 'APART',
  'APPLY', 'ARENA', 'ARGUE', 'ARISE', 'AROSE', 'ARRAY', 'ASIDE', 'ASSET', 'AUDIO', 'AUDIT',
  'AVOID', 'AWARD', 'AWARE', 'BADGE', 'BASIC', 'BASIS', 'BEGAN', 'BEGIN', 'BEGUN', 'BEING',
  'BELOW', 'BENCH', 'BILLY', 'BIRTH', 'BLACK', 'BLAME', 'BLANK', 'BLAST', 'BLEND', 'BLESS',
  'BLIND', 'BLOCK', 'BLOOD', 'BOARD', 'BOOST', 'BOOTH', 'BOUND', 'BRAIN', 'BRAND', 'BRAVE',
  'BREAK', 'BREED', 'BRIEF', 'BRING', 'BROAD', 'BROKE', 'BROWN', 'BUILD', 'BUILT', 'BUYER',
  'CABLE', 'CALIF', 'CARRY', 'CATCH', 'CAUSE', 'CHAIN', 'CHART', 'CHASE', 'CHEAP', 'CHECK',
  'CHEST', 'CHIEF', 'CHILD', 'CHINA', 'CHOSE', 'CIVIL', 'CLAIM', 'CLASS', 'CLEAR', 'CLICK',
  'CLOCK', 'CLOSE', 'COACH', 'COAST', 'COULD', 'COUNT', 'COURT', 'COVER', 'CRASH', 'CRIME',
  'CROSS', 'CROWD', 'CURVE', 'CYCLE', 'DAILY', 'DATED', 'DEALT', 'DEATH', 'DEBUT', 'DELAY',
  'DEPTH', 'DOING', 'DOUBT', 'DOZEN', 'DRAFT', 'DRAMA', 'DRAWN', 'DRESS', 'DRINK', 'DRIVE',
  'DROVE', 'DYING', 'EAGER', 'EARLY', 'EIGHT', 'ELITE', 'EMPTY', 'ENEMY', 'ENJOY', 'ENTER',
  'ENTRY', 'EQUAL', 'ERROR', 'EVENT', 'EVERY', 'EXACT', 'EXIST', 'EXTRA', 'FAITH', 'FALSE',
  'FAULT', 'FIBER', 'FIFTH', 'FIFTY', 'FIGHT', 'FINAL', 'FIRST', 'FIXED', 'FLOOR', 'FLUID',
  'FOCUS', 'FORCE', 'FORTH', 'FORTY', 'FORUM', 'FOUND', 'FRAME', 'FRANK', 'FRAUD', 'FRESH',
  'FRONT', 'FULLY', 'FUNNY', 'GIVEN', 'GOING', 'GRACE', 'GRADE', 'GRAND', 'GRANT', 'GREAT',
  'GROSS', 'GROUP', 'GROWN', 'GUARD', 'GUESS', 'GUEST', 'GUIDE', 'HARRY', 'HEAVY', 'HENCE',
  'HORSE', 'HOTEL', 'HUMAN', 'IDEAL', 'IMAGE', 'INDEX', 'INNER', 'INPUT', 'ISSUE', 'JOINT',
  'JONES', 'JUDGE', 'KNOWN', 'LABEL', 'LARGE', 'LASER', 'LATER', 'LAUGH', 'LAYER', 'LEARN',
  'LEASE', 'LEAST', 'LEAVE', 'LEGAL', 'LEVEL', 'LEWIS', 'LIMIT', 'LINKS', 'LIVES', 'LOCAL',
  'LOGIC', 'LOOSE', 'LOWER', 'LYING', 'MAJOR', 'MAKER', 'MARCH', 'MATCH', 'MAYBE', 'MAYOR',
  'MEANT', 'MEDIA', 'METAL', 'MIGHT', 'MINOR', 'MINUS', 'MIXED', 'MODEL', 'MONEY', 'MONTH',
  'MORAL', 'MOTOR', 'MOUNT', 'MOUSE', 'MOUTH', 'MOVIE', 'NEEDS', 'NEVER', 'NEWLY', 'NOISE',
  'NOTED', 'NOVEL', 'NURSE', 'OCCUR', 'OFFER', 'OFTEN', 'ORDER', 'OTHER', 'OUGHT', 'PANEL',
  'PEACE', 'PETER', 'PHASE', 'PHONE', 'PHOTO', 'PIECE', 'PITCH', 'PLACE', 'PLAIN', 'PLANE',
  'PLATE', 'POINT', 'POUND', 'POWER', 'PRESS', 'PRICE', 'PRIDE', 'PRIME', 'PRINT', 'PRIOR',
  'PRIZE', 'PROOF', 'PROUD', 'PROVE', 'QUEEN', 'QUICK', 'QUIET', 'QUITE', 'RAISE', 'RANGE',
  'RAPID', 'RATIO', 'REACH', 'REACT', 'READY', 'REFER', 'RIGHT', 'RIVAL', 'ROMAN', 'ROUGH',
  'ROUTE', 'RURAL', 'SCALE', 'SCENE', 'SCOPE', 'SCORE', 'SENSE', 'SERVE', 'SEVEN', 'SHALL',
  'SHAPE', 'SHARE', 'SHARP', 'SHEET', 'SHELF', 'SHIFT', 'SHIRT', 'SHOCK', 'SHOOT', 'SHORT',
  'SHOWN', 'SIGHT', 'SINCE', 'SIXTH', 'SIXTY', 'SIZED', 'SKILL', 'SLEEP', 'SLIDE', 'SMALL',
  'SMART', 'SMOKE', 'SOLID', 'SOLVE', 'SORRY', 'SOUTH', 'SPACE', 'SPARE', 'SPEAK', 'SPEED',
  'SPEND', 'SPENT', 'SPLIT', 'SPOKE', 'SPORT', 'STAFF', 'STAGE', 'STAKE', 'STAND', 'STARE',
  'START', 'STATE', 'STAYS', 'STEAL', 'STEEL', 'STICK', 'STILL', 'STOCK', 'STOOD', 'STORE',
  'STRAP', 'STRIP', 'STUCK', 'STUDY', 'STUFF', 'STYLE', 'SUITE', 'SUPER', 'TAKEN', 'TASTE',
  'TAXES', 'TEACH', 'TEETH', 'TERRY', 'TEXAS', 'THANK', 'THEFT', 'THEIR', 'THEME', 'THERE',
  'THESE', 'THICK', 'THING', 'THINK', 'THIRD', 'THOSE', 'THREE', 'THREW', 'THROW', 'TIGHT',
  'TIMES', 'TIRED', 'TITLE', 'TODAY', 'TOPIC', 'TOTAL', 'TOUCH', 'TOUGH', 'TRACK', 'TRADE',
  'TREND', 'TRIAL', 'TRIED', 'TRIES', 'TRUCK', 'TRULY', 'TRUST', 'TRUTH', 'TWICE', 'UNDER',
  'UNDUE', 'UNION', 'UNTIL', 'UPPER', 'UPSET', 'URBAN', 'USAGE', 'USUAL', 'VALID', 'VIDEO',
  'VIRUS', 'VISIT', 'VITAL', 'WASTE', 'WATCH', 'WHEEL', 'WHERE', 'WHICH', 'WHILE', 'WHITE',
  'WHOLE', 'WHOSE', 'WOMAN', 'WOMEN', 'WORRY', 'WORSE', 'WORST', 'WORTH', 'WOULD', 'WOUND',
  'WRITE', 'WRONG', 'WROTE', 'YIELD', 'YOUNG',
];

export const VALID_WORD_SET = new Set<string>([...TARGET_WORDS, ...EXTRA_VALID_GUESSES]);

export function pickRandomWord(seed?: number): string {
  if (typeof seed === 'number') {
    const idx = Math.abs(Math.floor(seed)) % TARGET_WORDS.length;
    return TARGET_WORDS[idx];
  }
  return TARGET_WORDS[Math.floor(Math.random() * TARGET_WORDS.length)];
}

export function isValidGuessWord(word: string): boolean {
  const upper = word.toUpperCase();
  if (!/^[A-Z]{5}$/.test(upper)) return false;
  // Accept any curated word OR any plausible 5-letter English word with at least 1 vowel (A,E,I,O,U,Y)
  if (VALID_WORD_SET.has(upper)) return true;
  return /[AEIOUY]/.test(upper);
}

/**
 * Evaluates a 5-letter guess against the 5-letter target using standard Wordle duplicate-letter rules.
 */
export function evaluateGuess(guessRaw: string, targetRaw: string): LetterStatus[] {
  const guess = guessRaw.toUpperCase();
  const target = targetRaw.toUpperCase();
  const result: LetterStatus[] = Array(5).fill('absent');
  const remainingCounts: Record<string, number> = {};

  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      const ch = target[i];
      remainingCounts[ch] = (remainingCounts[ch] || 0) + 1;
    }
  }

  for (let i = 0; i < 5; i++) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remainingCounts[ch] && remainingCounts[ch] > 0) {
      result[i] = 'present';
      remainingCounts[ch]--;
    }
  }

  return result;
}

export function mergeKeyboardStatus(
  prev: Record<string, LetterStatus>,
  guessRaw: string,
  statuses: LetterStatus[],
): Record<string, LetterStatus> {
  const rank: Record<LetterStatus, number> = {
    empty: 0,
    tbd: 0,
    absent: 1,
    present: 2,
    correct: 3,
  };
  const next = { ...prev };
  const guess = guessRaw.toUpperCase();
  for (let i = 0; i < 5; i++) {
    const ch = guess[i];
    const curr = next[ch] || 'empty';
    if (rank[statuses[i]] > rank[curr]) {
      next[ch] = statuses[i];
    }
  }
  return next;
}

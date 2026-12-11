export const DRAW_PHONE_TOPICS: string[] = [
  'A sleepy dragon making pancakes',
  'An astronaut walking a tiny dog on the moon',
  'A submarine shaped like a banana',
  'A penguin riding a skateboard downhill',
  'Two cats running a busy pizza shop',
  'A wizard who forgot where they parked their broom',
  'A snowman sipping hot cocoa in summer',
  'A pirate searching for lost socks',
  'A dinosaur trying to play chess',
  'A frog conducting a woodland orchestra',
  'A toaster launching rockets into space',
  'A clumsy superhero tangled in spaghetti',
];

export function assignDerangementIndices(count: number, rng: () => number = Math.random): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const indices = Array.from({ length: count }, (_, i) => i);

  // Sattolo-style / random derangement loop guaranteed to produce no fixed points
  for (let attempt = 0; attempt < 40; attempt++) {
    const shuffled = [...indices];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.every((val, idx) => val !== idx)) {
      return shuffled;
    }
  }

  // Deterministic cyclic shift fallback guarantees zero self-assignments
  return indices.map((i) => (i + 1) % count);
}

export function pickDistinctTopics(count: number, rng: () => number = Math.random): string[] {
  const pool = [...DRAW_PHONE_TOPICS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return Array.from({ length: count }, (_, idx) => pool[idx % pool.length]);
}

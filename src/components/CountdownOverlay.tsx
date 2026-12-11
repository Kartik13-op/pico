import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '@/src/audio/soundEngine';

export type CountdownValue = '3' | '2' | '1' | 'GO!' | null;

export function useRoundCountdown(roundKey: number | string) {
  const [countLabel, setCountLabel] = useState<CountdownValue>('3');
  const [isCountingDown, setIsCountingDown] = useState(true);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setCountLabel('3');
    setIsCountingDown(true);
    soundEngine.play('countdown');

    timersRef.current.push(
      window.setTimeout(() => {
        setCountLabel('2');
        soundEngine.play('countdown');
      }, 420),
    );
    timersRef.current.push(
      window.setTimeout(() => {
        setCountLabel('1');
        soundEngine.play('countdown');
      }, 840),
    );
    timersRef.current.push(
      window.setTimeout(() => {
        setCountLabel('GO!');
        setIsCountingDown(false);
        soundEngine.play('pop');
      }, 1260),
    );
    timersRef.current.push(
      window.setTimeout(() => {
        setCountLabel(null);
      }, 1680),
    );

    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, [roundKey]);

  return { countLabel, isCountingDown };
}

export const CountdownOverlay: React.FC<{ countLabel: CountdownValue }> = ({ countLabel }) => {
  if (!countLabel) return null;

  const isGo = countLabel === 'GO!';

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center"
    >
      <div
        key={countLabel}
        className={`animate-pico-count px-9 py-5 rounded-3xl border-[3px] border-[#2B2825] shadow-xl flex items-center justify-center ${
          isGo ? 'bg-[#6CC49E]' : 'bg-[#FAF7F2]'
        }`}
      >
        <span className="font-display font-bold text-5xl sm:text-6xl tracking-tight text-[#2B2825] tabular-nums">
          {countLabel}
        </span>
      </div>
    </div>
  );
};

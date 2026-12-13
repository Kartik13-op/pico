import React from 'react';
import { PlayerColorTheme } from '@/src/types/pico';

interface SubmarineSvgProps {
  length: number;
  orientation: 'H' | 'V';
  theme: PlayerColorTheme;
  sunk?: boolean;
  ghost?: boolean;
  className?: string;
}

export const SubmarineSvg: React.FC<SubmarineSvgProps> = ({
  length,
  orientation,
  theme,
  sunk = false,
  ghost = false,
  className = '',
}) => {
  const cellUnit = 40;
  const span = length * cellUnit;
  const viewW = orientation === 'H' ? span : cellUnit;
  const viewH = orientation === 'V' ? span : cellUnit;

  const hullColor = sunk ? '#C86D6B' : theme.solid;
  const trimColor = sunk ? '#FCE8E6' : theme.soft;
  const strokeColor = '#2B2825';

  // Render horizontally in canonical coords (width = span, height = 40), then rotate for vertical
  const portholeCount = Math.max(2, length);
  const portholes = Array.from({ length: portholeCount }, (_, idx) => {
    const startX = 24;
    const endX = span - 20;
    const x =
      portholeCount === 1
        ? span / 2
        : startX + (idx / (portholeCount - 1)) * Math.max(8, endX - startX);
    return x;
  });

  const subBody = (
    <g opacity={ghost ? 0.68 : 1}>
      {/* Rear Propeller */}
      <path
        d={`M4 13 L10 20 L4 27 Z`}
        fill={trimColor}
        stroke={strokeColor}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <rect x="8" y="17" width="6" height="6" rx="2" fill={strokeColor} />

      {/* Dorsal Conning Tower & Periscope */}
      <path
        d={`M${span * 0.48} 7 L${span * 0.48} 3 L${span * 0.56} 3`}
        stroke={strokeColor}
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      <rect
        x={span * 0.36}
        y="7"
        width={Math.max(18, span * 0.24)}
        height="9"
        rx="4"
        fill={hullColor}
        stroke={strokeColor}
        strokeWidth="2.1"
      />

      {/* Main Hull */}
      <rect
        x="11"
        y="12"
        width={span - 16}
        height="21"
        rx="10.5"
        fill={hullColor}
        stroke={strokeColor}
        strokeWidth="2.4"
      />

      {/* Soft Belly Highlight */}
      <line
        x1="19"
        y1="16.5"
        x2={span - 13}
        y2="16.5"
        stroke="#FFFFFF"
        strokeOpacity="0.45"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Portholes */}
      {portholes.map((px, i) => (
        <circle
          key={i}
          cx={px}
          cy="22.5"
          r="3.8"
          fill={sunk ? '#2B2825' : '#FFFDF8'}
          stroke={strokeColor}
          strokeWidth="1.9"
        />
      ))}

      {/* Nose Cone Accent */}
      <circle
        cx={span - 10}
        cy="22.5"
        r="2"
        fill={trimColor}
      />
    </g>
  );

  return (
    <svg
      viewBox={`0 0 ${viewW} ${viewH}`}
      className={`w-full h-full pointer-events-none select-none ${className}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {orientation === 'H' ? (
        subBody
      ) : (
        <g transform={`translate(${cellUnit}, 0) rotate(90)`}>{subBody}</g>
      )}
    </svg>
  );
};

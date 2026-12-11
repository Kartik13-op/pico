import React from 'react';

interface DiceProps {
  value: number | null;
  accentColor: string;
  rolling?: boolean;
  size?: number;
}

const PIP_COORDS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

const FACE_TARGET_TRANSFORM: Record<number, string> = {
  1: 'rotateX(-10deg) rotateY(12deg)',
  2: 'rotateX(-10deg) rotateY(-78deg)',
  3: 'rotateX(-98deg) rotateY(12deg)',
  4: 'rotateX(82deg) rotateY(12deg)',
  5: 'rotateX(-10deg) rotateY(102deg)',
  6: 'rotateX(-10deg) rotateY(192deg)',
};

export const LudoDiceSvg: React.FC<DiceProps> = ({
  value,
  accentColor,
  rolling = false,
  size = 56,
}) => {
  const half = size / 2;
  const targetVal = value && value >= 1 && value <= 6 ? value : 1;
  const cubeTransform = FACE_TARGET_TRANSFORM[targetVal];

  const faces: { num: number; transform: string }[] = [
    { num: 1, transform: `rotateY(0deg) translateZ(${half}px)` },
    { num: 6, transform: `rotateY(180deg) translateZ(${half}px)` },
    { num: 2, transform: `rotateY(90deg) translateZ(${half}px)` },
    { num: 5, transform: `rotateY(-90deg) translateZ(${half}px)` },
    { num: 3, transform: `rotateX(90deg) translateZ(${half}px)` },
    { num: 4, transform: `rotateX(-90deg) translateZ(${half}px)` },
  ];

  return (
    <div
      style={{ width: size, height: size, perspective: `${size * 5.2}px` }}
      className="relative flex items-center justify-center select-none"
      aria-hidden="true"
    >
      <div
        className={`relative w-full h-full pico-preserve-3d transition-transform duration-300 ease-out ${
          rolling ? 'animate-pico-dice-tumble' : ''
        }`}
        style={{
          transform: rolling ? undefined : cubeTransform,
        }}
      >
        {faces.map((face) => (
          <div
            key={face.num}
            className="absolute inset-0 rounded-xl bg-[#FFFDF8] border-[2.5px] flex items-center justify-center shadow-inner"
            style={{
              transform: face.transform,
              borderColor: face.num === targetVal && value ? '#2B2825' : accentColor,
              backfaceVisibility: 'visible',
            }}
          >
            <svg width="100%" height="100%" viewBox="0 0 100 100">
              <rect
                x="6"
                y="6"
                width="88"
                height="88"
                rx="18"
                fill="none"
                stroke={accentColor}
                strokeWidth="6"
                strokeOpacity="0.45"
              />
              {!value && face.num === 1 ? (
                <circle cx="50" cy="50" r="11" fill={accentColor} />
              ) : (
                PIP_COORDS[face.num].map(([cx, cy], idx) => (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r="9.5"
                    fill={face.num === 6 || face.num === 1 ? '#2B2825' : '#3C3733'}
                  />
                ))
              )}
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
};

import React from 'react';
import { PieceColor, PieceType } from '@/src/game/chessLogic';

interface Props {
  type: PieceType;
  color: PieceColor;
  size?: number;
}

export const ChessPieceSvg: React.FC<Props> = ({ type, color, size = 40 }) => {
  const fill = color === 'w' ? '#FFFDF8' : '#3C3733';
  const stroke = color === 'w' ? '#2B2825' : '#1E1B18';
  const detail = color === 'w' ? '#2B2825' : '#EFE9E0';

  return (
    <svg width={size} height={size} viewBox="0 0 45 45" fill="none" aria-hidden="true">
      {type === 'p' && (
        <g stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="14" r="5" fill={fill} />
          <path d="M16.5 22C16.5 19.5 19 18 22.5 18C26 18 28.5 19.5 28.5 22C28.5 24 26.5 25.5 25.5 27C27.5 29.5 30 33 30.5 36.5H14.5C15 33 17.5 29.5 19.5 27C18.5 25.5 16.5 24 16.5 22Z" fill={fill} />
          <rect x="12.5" y="36.5" width="20" height="4" rx="1.5" fill={fill} />
        </g>
      )}
      {type === 'r' && (
        <g stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 10H17V13H20.5V10H24.5V13H28V10H32V16L29.5 19V31L32.5 34.5V37.5H12.5V34.5L15.5 31V19L13 16V10Z" fill={fill} />
          <line x1="15.5" y1="19" x2="29.5" y2="19" stroke={detail} strokeWidth="1.6" />
          <line x1="15.5" y1="31" x2="29.5" y2="31" stroke={detail} strokeWidth="1.6" />
          <rect x="11.5" y="37.5" width="22" height="3.5" rx="1.2" fill={fill} />
        </g>
      )}
      {type === 'n' && (
        <g stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M15 36.5C15 30 18 27 21 24C18 24.5 14 23 13 20C12 17 15 13 19 11L21 8L24.5 11C29.5 12 33 17 32.5 24.5C32 30 31.5 33.5 32 36.5H15Z"
            fill={fill}
          />
          <circle cx="19" cy="15.5" r="1.4" fill={detail} stroke="none" />
          <rect x="12" y="36.5" width="21" height="4" rx="1.5" fill={fill} />
        </g>
      )}
      {type === 'b' && (
        <g stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="8.5" r="2.5" fill={fill} />
          <path d="M15.5 33C14 26 16.5 17 22.5 12C28.5 17 31 26 29.5 33H15.5Z" fill={fill} />
          <path d="M19.5 21L25.5 25" stroke={detail} strokeWidth="1.8" />
          <path d="M22.5 19V27" stroke={detail} strokeWidth="1.8" />
          <path d="M13 36.5C16.5 34.5 28.5 34.5 32 36.5L30.5 33H14.5L13 36.5Z" fill={fill} />
          <rect x="12" y="36.5" width="21" height="3.8" rx="1.5" fill={fill} />
        </g>
      )}
      {type === 'q' && (
        <g stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="10" cy="14" r="2" fill={fill} />
          <circle cx="16" cy="10" r="2" fill={fill} />
          <circle cx="22.5" cy="8.5" r="2.2" fill={fill} />
          <circle cx="29" cy="10" r="2" fill={fill} />
          <circle cx="35" cy="14" r="2" fill={fill} />
          <path d="M11 16L15 32H30L34 16L27.5 23L22.5 12L17.5 23L11 16Z" fill={fill} />
          <rect x="13" y="32" width="19" height="4.5" rx="1.5" fill={fill} />
          <rect x="11.5" y="36.5" width="22" height="4" rx="1.5" fill={fill} />
        </g>
      )}
      {type === 'k' && (
        <g stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 6.5V13.5M19 9.5H26" stroke={stroke} strokeWidth="2.4" />
          <path d="M15 32C11.5 27 11 20 15.5 17C18.5 15 21.5 17 22.5 19.5C23.5 17 26.5 15 29.5 17C34 20 33.5 27 30 32H15Z" fill={fill} />
          <line x1="22.5" y1="19.5" x2="22.5" y2="32" stroke={detail} strokeWidth="1.6" />
          <rect x="13" y="32" width="19" height="4.5" rx="1.5" fill={fill} />
          <rect x="11.5" y="36.5" width="22" height="4" rx="1.5" fill={fill} />
        </g>
      )}
    </svg>
  );
};

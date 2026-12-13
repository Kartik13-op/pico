import React, { useId } from 'react';
import { AvatarProfile, AvatarShape, DEFAULT_SEAT_AVATARS, GameId } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';

interface BuddyProps {
  seat: number;
  avatar?: AvatarProfile;
  size?: number;
  happy?: boolean;
  isBot?: boolean;
  className?: string;
}

function renderShapePath(shape: AvatarShape, fill: string) {
  switch (shape) {
    case 'circle':
      return <circle cx="32" cy="33" r="21" fill={fill} stroke="#2B2825" strokeWidth="2.6" />;
    case 'square':
      return (
        <rect
          x="12"
          y="13"
          width="40"
          height="40"
          rx="10"
          fill={fill}
          stroke="#2B2825"
          strokeWidth="2.6"
        />
      );
    case 'triangle':
      return (
        <path
          d="M32 9 C34.5 9 36 11 37 13 L53 45 C54.5 48 52.5 52 48.5 52 L15.5 52 C11.5 52 9.5 48 11 45 L27 13 C28 11 29.5 9 32 9 Z"
          fill={fill}
          stroke="#2B2825"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      );
    case 'hexagon':
      return (
        <path
          d="M32 10 L51 20.5 L51 43.5 L32 54 L13 43.5 L13 20.5 Z"
          fill={fill}
          stroke="#2B2825"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      );
    case 'star':
      return (
        <path
          d="M32 7.5 L39.2 21.8 L55 24.1 L43.5 35.3 L46.2 51 L32 43.6 L17.8 51 L20.5 35.3 L9 24.1 L24.8 21.8 Z"
          fill={fill}
          stroke="#2B2825"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      );
  }
}

export const PicoBuddySvg: React.FC<BuddyProps> = ({
  seat,
  avatar,
  size = 48,
  happy = false,
  isBot = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const resolvedAvatar = avatar || DEFAULT_SEAT_AVATARS[seat % 4];
  const theme = getThemeForAvatar(resolvedAvatar, seat);
  const botActive = Boolean(isBot || resolvedAvatar.isBot);
  const shape: AvatarShape = botActive ? 'star' : resolvedAvatar.shape;
  const faceOffsetY = shape === 'triangle' ? 5 : shape === 'star' ? 1.5 : 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {botActive && (
        <defs>
          <radialGradient id={`bot-glow-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="30%" stopColor={theme.solid} stopOpacity="0.85" />
            <stop offset="72%" stopColor="#F2C14E" stopOpacity="0.45" />
            <stop offset="100%" stopColor={theme.solid} stopOpacity="0" />
          </radialGradient>
        </defs>
      )}

      {botActive && (
        <circle
          cx="32"
          cy="32"
          r="31"
          fill={`url(#bot-glow-${uid})`}
          className="animate-pulse"
        />
      )}

      <ellipse cx="32" cy="57" rx="16" ry="3.8" fill="#2B2825" fillOpacity="0.1" />

      {renderShapePath(shape, theme.solid)}

      <g transform={`translate(0, ${faceOffsetY})`}>
        {happy ? (
          <>
            <path d="M22 30C23.5 27 26.5 27 28 30" stroke="#2B2825" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M36 30C37.5 27 40.5 27 42 30" stroke="#2B2825" strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="25" cy="29.5" r="2.9" fill="#2B2825" />
            <circle cx="39" cy="29.5" r="2.9" fill="#2B2825" />
            <circle cx="24" cy="28.3" r="1" fill="#FFFFFF" />
            <circle cx="38" cy="28.3" r="1" fill="#FFFFFF" />
          </>
        )}
        <path
          d={happy ? 'M26.5 36C29 40.5 35 40.5 37.5 36' : 'M27.5 36.5C30 39.2 34 39.2 36.5 36.5'}
          stroke="#2B2825"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="20" cy="34" r="2.5" fill="#FFFFFF" fillOpacity="0.42" />
        <circle cx="44" cy="34" r="2.5" fill="#FFFFFF" fillOpacity="0.42" />
      </g>
    </svg>
  );
};

export const GameEmblemSvg: React.FC<{ gameId: GameId; size?: number }> = ({
  gameId,
  size = 56,
}) => {
  switch (gameId) {
    case 'wordy':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="6" y="18" width="16" height="16" rx="4" fill="#6CC49E" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="24" y="18" width="16" height="16" rx="4" fill="#F2C14E" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="42" y="18" width="16" height="16" rx="4" fill="#E6E0D6" stroke="#2B2825" strokeWidth="2.2" />
          <text x="14" y="30" textAnchor="middle" fontSize="11" fontWeight="700" fill="#2B2825">P</text>
          <text x="32" y="30" textAnchor="middle" fontSize="11" fontWeight="700" fill="#2B2825">I</text>
          <text x="50" y="30" textAnchor="middle" fontSize="11" fontWeight="700" fill="#2B2825">C</text>
          <rect x="15" y="38" width="16" height="10" rx="3" fill="#6CC49E" fillOpacity="0.45" />
          <rect x="33" y="38" width="16" height="10" rx="3" fill="#6CC49E" fillOpacity="0.45" />
        </svg>
      );
    case 'chess':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="10" y="10" width="22" height="22" rx="3" fill="#FAF7F2" stroke="#2B2825" strokeWidth="2" />
          <rect x="32" y="10" width="22" height="22" rx="3" fill="#B8D4C2" stroke="#2B2825" strokeWidth="2" />
          <rect x="10" y="32" width="22" height="22" rx="3" fill="#B8D4C2" stroke="#2B2825" strokeWidth="2" />
          <rect x="32" y="32" width="22" height="22" rx="3" fill="#FAF7F2" stroke="#2B2825" strokeWidth="2" />
          <circle cx="32" cy="24" r="6" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.2" />
          <path d="M23 44C24 36 27 32 32 32C37 32 40 36 41 44H23Z" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.2" />
        </svg>
      );
    case 'ludo':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="8" y="8" width="22" height="22" rx="5" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="34" y="8" width="22" height="22" rx="5" fill="#F2C14E" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="8" y="34" width="22" height="22" rx="5" fill="#F28482" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="34" y="34" width="22" height="22" rx="5" fill="#6CC49E" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="32" cy="32" r="9" fill="#FAF7F2" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="32" cy="32" r="3.5" fill="#2B2825" />
        </svg>
      );
    case 'carrom':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="8" y="8" width="48" height="48" rx="8" fill="#F7EBD5" stroke="#8C6239" strokeWidth="4" />
          <circle cx="15" cy="15" r="3.5" fill="#2B2825" />
          <circle cx="49" cy="15" r="3.5" fill="#2B2825" />
          <circle cx="15" cy="49" r="3.5" fill="#2B2825" />
          <circle cx="49" cy="49" r="3.5" fill="#2B2825" />
          <circle cx="32" cy="32" r="9" stroke="#C9645B" strokeWidth="1.8" />
          <circle cx="32" cy="32" r="4.5" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
          <circle cx="23" cy="43" r="5" fill="#6BA4E8" stroke="#2B2825" strokeWidth="1.8" />
        </svg>
      );
    case 'archery':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="38" cy="32" r="18" fill="#FAF7F2" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="38" cy="32" r="12" fill="#6BA4E8" stroke="#2B2825" strokeWidth="1.8" />
          <circle cx="38" cy="32" r="6" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
          <line x1="8" y1="32" x2="36" y2="32" stroke="#2B2825" strokeWidth="2.8" strokeLinecap="round" />
          <polygon points="38,32 30,28 30,36" fill="#2B2825" />
          <path d="M12 28L7 25V39L12 36" fill="#F2C14E" stroke="#2B2825" strokeWidth="1.8" />
        </svg>
      );
    case 'sumo':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="24" fill="#F1ECE3" stroke="#2B2825" strokeWidth="2.4" />
          <circle cx="32" cy="32" r="18" stroke="#E56B69" strokeWidth="2" strokeDasharray="4 4" />
          <circle cx="23" cy="32" r="8" fill="#F28482" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="33" y="24" width="15" height="15" rx="4" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.2" />
        </svg>
      );
    case 'splash':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="8" y="8" width="22" height="22" rx="6" fill="#F28482" />
          <rect x="34" y="8" width="22" height="22" rx="6" fill="#6CC49E" />
          <rect x="8" y="34" width="22" height="22" rx="6" fill="#F2C14E" />
          <rect x="34" y="34" width="22" height="22" rx="6" fill="#6BA4E8" />
          <circle cx="32" cy="32" r="11" fill="#FAF7F2" stroke="#2B2825" strokeWidth="2.4" />
          <circle cx="28" cy="30" r="2" fill="#2B2825" />
          <circle cx="36" cy="30" r="2" fill="#2B2825" />
        </svg>
      );
    case 'tanks':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="31" y="27" width="21" height="9" rx="4" fill="#3C3733" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="25" cy="32" r="14" fill="#F28482" stroke="#2B2825" strokeWidth="2.4" />
          <circle cx="22" cy="29" r="2.2" fill="#2B2825" />
          <circle cx="29" cy="29" r="2.2" fill="#2B2825" />
          <path d="M22 35C24 37.5 27 37.5 29 35" stroke="#2B2825" strokeWidth="2" strokeLinecap="round" />
          <circle cx="56" cy="20" r="4.5" fill="#F2C14E" stroke="#2B2825" strokeWidth="2" />
        </svg>
      );
    case 'memory':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="10" y="14" width="24" height="32" rx="6" fill="#F2C14E" stroke="#2B2825" strokeWidth="2.3" transform="rotate(-8 22 30)" />
          <rect x="28" y="14" width="24" height="32" rx="6" fill="#FFFDF8" stroke="#2B2825" strokeWidth="2.3" transform="rotate(6 40 30)" />
          <circle cx="40" cy="29" r="6" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
          <path d="M37 29C38.5 31 41.5 31 43 29" stroke="#2B2825" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'hockey':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="8" y="14" width="48" height="36" rx="10" fill="#FAF7F2" stroke="#2B2825" strokeWidth="2.4" />
          <line x1="32" y1="14" x2="32" y2="50" stroke="#2B2825" strokeWidth="2" strokeDasharray="3 3" />
          <circle cx="20" cy="32" r="7" fill="#F28482" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="37" y="25" width="14" height="14" rx="4" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="32" cy="24" r="4.5" fill="#F2C14E" stroke="#2B2825" strokeWidth="1.8" />
        </svg>
      );
    case 'pool':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="8" y="14" width="48" height="36" rx="8" fill="#BFE0CC" stroke="#8C6239" strokeWidth="4" />
          <circle cx="14" cy="20" r="2.8" fill="#2B2825" />
          <circle cx="50" cy="20" r="2.8" fill="#2B2825" />
          <circle cx="14" cy="44" r="2.8" fill="#2B2825" />
          <circle cx="50" cy="44" r="2.8" fill="#2B2825" />
          <circle cx="24" cy="34" r="6" fill="#FFFDF8" stroke="#2B2825" strokeWidth="2" />
          <circle cx="39" cy="28" r="6" fill="#F28482" stroke="#2B2825" strokeWidth="2" />
          <circle cx="44" cy="38" r="6" fill="#3C3733" stroke="#2B2825" strokeWidth="2" />
        </svg>
      );
    case 'flappy':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="38" y="8" width="12" height="16" rx="3" fill="#6CC49E" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="38" y="40" width="12" height="16" rx="3" fill="#6CC49E" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="22" cy="32" r="10" fill="#F2C14E" stroke="#2B2825" strokeWidth="2.3" />
          <circle cx="25.5" cy="29" r="2.2" fill="#2B2825" />
          <polygon points="31,32 37,30 37,35" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
        </svg>
      );
    case 'subhunt':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="8" y="10" width="48" height="44" rx="10" fill="#D7EBF7" stroke="#2B2825" strokeWidth="2.3" />
          <rect x="16" y="28" width="32" height="14" rx="7" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.2" />
          <rect x="26" y="20" width="10" height="8" rx="3" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="24" cy="35" r="2.3" fill="#FFFDF8" />
          <circle cx="32" cy="35" r="2.3" fill="#FFFDF8" />
          <circle cx="40" cy="35" r="2.3" fill="#FFFDF8" />
        </svg>
      );
    case 'drawphone':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="10" y="12" width="44" height="36" rx="8" fill="#FFFDF8" stroke="#2B2825" strokeWidth="2.3" />
          <path d="M18 36C22 28 28 40 34 30C38 24 44 28 46 34" stroke="#B392E8" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M40 16L50 8L55 13L45 21L38 23L40 16Z" fill="#F2C14E" stroke="#2B2825" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="22" cy="22" r="4" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
        </svg>
      );
    case 'crowntag':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="10" y="12" width="44" height="40" rx="12" fill="#FDF5DC" stroke="#2B2825" strokeWidth="2.3" />
          <path d="M16 42L14 23L25 32L32 19L39 32L50 23L48 42H16Z" fill="#F2C14E" stroke="#2B2825" strokeWidth="2.3" strokeLinejoin="round" />
          <circle cx="32" cy="17" r="3" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
          <circle cx="14" cy="22" r="2.6" fill="#6BA4E8" stroke="#2B2825" strokeWidth="1.6" />
          <circle cx="50" cy="22" r="2.6" fill="#6CC49E" stroke="#2B2825" strokeWidth="1.6" />
        </svg>
      );
    case 'berrydrop':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="26" cy="36" r="14" fill="#F28482" stroke="#2B2825" strokeWidth="2.3" />
          <path d="M21 23C24 17 29 17 31 23" fill="#6CC49E" stroke="#2B2825" strokeWidth="2" strokeLinecap="round" />
          <circle cx="21" cy="34" r="1.7" fill="#FFFDF8" />
          <circle cx="29" cy="38" r="1.7" fill="#FFFDF8" />
          <circle cx="24" cy="42" r="1.7" fill="#FFFDF8" />
          <circle cx="44" cy="24" r="9" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.2" />
          <path d="M41 15L44 12L47 15" stroke="#6CC49E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'tiledrop':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <polygon points="22,14 34,21 34,35 22,42 10,35 10,21" fill="#B392E8" stroke="#2B2825" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="42,14 54,21 54,35 42,42 30,35 30,21" fill="#6CC49E" stroke="#2B2825" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="32,32 44,39 44,53 32,60 20,53 20,39" fill="#F2C14E" stroke="#2B2825" strokeWidth="2.2" strokeDasharray="3 2" strokeLinejoin="round" />
        </svg>
      );
    case 'dots':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="14" y="14" width="18" height="18" fill="#6CC49E" fillOpacity="0.6" />
          <rect x="32" y="32" width="18" height="18" fill="#F28482" fillOpacity="0.6" />
          <path d="M14 14H50M14 32H50M14 50H32M14 14V50M32 14V50M50 32V50" stroke="#2B2825" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="14" cy="14" r="3.5" fill="#2B2825" />
          <circle cx="32" cy="14" r="3.5" fill="#2B2825" />
          <circle cx="50" cy="14" r="3.5" fill="#2B2825" />
          <circle cx="14" cy="32" r="3.5" fill="#2B2825" />
          <circle cx="32" cy="32" r="3.5" fill="#2B2825" />
          <circle cx="50" cy="32" r="3.5" fill="#2B2825" />
          <circle cx="14" cy="50" r="3.5" fill="#2B2825" />
          <circle cx="32" cy="50" r="3.5" fill="#2B2825" />
          <circle cx="50" cy="50" r="3.5" fill="#2B2825" />
        </svg>
      );
    case 'spyagent':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="#FEF0E6" stroke="#2B2825" strokeWidth="2.3" />
          <path d="M14 30C18 22 46 22 50 30L46 37C41 39 36 37 32 33C28 37 23 39 18 37L14 30Z" fill="#2B2825" />
          <circle cx="24" cy="32" r="3.5" fill="#F5A278" />
          <circle cx="40" cy="32" r="3.5" fill="#F5A278" />
          <path d="M22 19L32 12L42 19" stroke="#2B2825" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'quipclash':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M10 16C10 12.7 12.7 10 16 10H48C51.3 10 54 12.7 54 16V38C54 41.3 51.3 44 48 44H26L14 54V44H16C12.7 44 10 41.3 10 38V16Z" fill="#FCEAF2" stroke="#2B2825" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M22 25C24 22 28 22 30 25" stroke="#2B2825" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M35 25C37 22 41 22 43 25" stroke="#2B2825" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M23 32C27 37 37 37 41 32" stroke="#E58EB6" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'snake':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="16" cy="40" r="8" fill="#6CC49E" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="26" cy="30" r="9" fill="#6CC49E" stroke="#2B2825" strokeWidth="2.2" />
          <circle cx="40" cy="24" r="12" fill="#6CC49E" stroke="#2B2825" strokeWidth="2.4" />
          <circle cx="37" cy="22" r="2.2" fill="#2B2825" />
          <circle cx="44" cy="22" r="2.2" fill="#2B2825" />
          <path d="M37 27C39 29.5 42 29.5 44 27" stroke="#2B2825" strokeWidth="2" strokeLinecap="round" />
          <circle cx="51" cy="44" r="6" fill="#F28482" stroke="#2B2825" strokeWidth="2" />
        </svg>
      );
    case 'hotpotato':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="30" cy="36" r="18" fill="#3C3733" stroke="#2B2825" strokeWidth="2.4" />
          <path d="M36 18C38 12 44 10 49 12" stroke="#2B2825" strokeWidth="2.6" strokeLinecap="round" />
          <polygon points="50,6 52,11 57,12 52,14 50,19 48,14 43,12 48,11" fill="#F2C14E" stroke="#2B2825" strokeWidth="1.5" />
          <circle cx="24" cy="33" r="2.6" fill="#F5A278" />
          <circle cx="35" cy="33" r="2.6" fill="#F5A278" />
          <path d="M24 41C27 38 32 38 35 41" stroke="#F5A278" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'redlight':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="20" y="8" width="24" height="48" rx="10" fill="#3C3733" stroke="#2B2825" strokeWidth="2.4" />
          <circle cx="32" cy="21" r="7" fill="#F28482" stroke="#2B2825" strokeWidth="2" />
          <circle cx="32" cy="43" r="7" fill="#6CC49E" stroke="#2B2825" strokeWidth="2" />
        </svg>
      );
    case 'connect4':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="8" y="12" width="48" height="40" rx="8" fill="#6BA4E8" stroke="#2B2825" strokeWidth="2.4" />
          <circle cx="20" cy="25" r="5.5" fill="#FFFDF8" stroke="#2B2825" strokeWidth="1.8" />
          <circle cx="32" cy="25" r="5.5" fill="#F2C14E" stroke="#2B2825" strokeWidth="1.8" />
          <circle cx="44" cy="25" r="5.5" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
          <circle cx="20" cy="39" r="5.5" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
          <circle cx="32" cy="39" r="5.5" fill="#F28482" stroke="#2B2825" strokeWidth="1.8" />
          <circle cx="44" cy="39" r="5.5" fill="#F2C14E" stroke="#2B2825" strokeWidth="1.8" />
        </svg>
      );
    case 'reaction':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="#F1EBFC" stroke="#2B2825" strokeWidth="2.4" />
          <polygon points="34,12 20,34 31,34 27,52 44,29 33,29" fill="#F2C14E" stroke="#2B2825" strokeWidth="2.2" strokeLinejoin="round" />
        </svg>
      );
  }
};

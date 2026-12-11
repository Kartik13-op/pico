import React from 'react';
import { AvatarProfile } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';

export interface TurnCornerPlayer {
  seat: number;
  cornerSlot?: number;
  avatar: AvatarProfile;
  isBot?: boolean;
  detail?: string;
}

interface TurnCornerOverlayProps {
  players: TurnCornerPlayer[];
  activeSeat: number;
}

const CORNER_POS_CLASSES: Record<number, string> = {
  0: 'bottom-3 left-3',
  1: 'top-3 right-3',
  2: 'top-3 left-3',
  3: 'bottom-3 right-3',
};

export function getCornerTargetPercent(seat: number): { x: number; y: number } {
  switch (seat % 4) {
    case 0:
      return { x: 8, y: 90 };
    case 1:
      return { x: 92, y: 10 };
    case 2:
      return { x: 8, y: 10 };
    default:
      return { x: 92, y: 90 };
  }
}

export const TurnCornerOverlay: React.FC<TurnCornerOverlayProps> = ({ players, activeSeat }) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {players.map((p) => {
        const isActive = p.seat === activeSeat;
        const theme = getThemeForAvatar(p.avatar, p.seat);
        const slot = (p.cornerSlot ?? p.seat) % 4;
        const cornerClass = CORNER_POS_CLASSES[slot] || CORNER_POS_CLASSES[0];
        const alignRight = slot === 1 || slot === 3;

        return (
          <div
            key={p.seat}
            className={`fixed ${cornerClass} flex items-center gap-2 transition-all duration-300 ${
              alignRight ? 'flex-row-reverse text-right' : 'flex-row text-left'
            } ${isActive ? 'scale-105 opacity-100' : 'scale-90 opacity-65'}`}
          >
            <div
              className={`rounded-2xl border-2 flex items-center justify-center transition-all duration-300 ${
                isActive ? 'p-1.5 shadow-md animate-pico-bob' : 'p-1'
              }`}
              style={{
                backgroundColor: isActive ? theme.solid : '#FAF7F2',
                borderColor: '#2B2825',
              }}
            >
              <div className="rounded-xl bg-[#FAF7F2]/92 p-0.5 flex items-center justify-center">
                <PicoBuddySvg
                  seat={p.seat}
                  avatar={p.avatar}
                  isBot={p.isBot || p.avatar.isBot}
                  size={isActive ? 46 : 34}
                  happy={isActive}
                />
              </div>
            </div>

            <div
              className="px-2.5 py-1 rounded-xl border border-[#2B2825]/25 shadow-sm"
              style={{
                backgroundColor: isActive ? '#FAF7F2' : theme.soft,
              }}
            >
              <div className="font-display font-bold text-xs sm:text-sm leading-tight text-[#2B2825]">
                {p.avatar.name}
              </div>
              {p.detail && (
                <div className="text-[11px] font-semibold leading-tight" style={{ color: theme.ink }}>
                  {p.detail}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

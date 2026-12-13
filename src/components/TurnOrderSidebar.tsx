import React from 'react';
import { AvatarProfile } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';

export interface TurnOrderPlayer {
  seat: number;
  avatar: AvatarProfile;
  isBot?: boolean;
  detail?: string;
}

interface TurnOrderSidebarProps {
  players: TurnOrderPlayer[];
  activeSeat: number;
  mySeat?: number;
  turnLabel?: string;
  extraContent?: React.ReactNode;
}

export const TurnOrderSidebar: React.FC<TurnOrderSidebarProps> = ({
  players,
  activeSeat,
  mySeat,
  turnLabel,
  extraContent,
}) => {
  if (players.length === 0) return null;

  const activeIdx = Math.max(
    0,
    players.findIndex((p) => p.seat === activeSeat),
  );
  const activePlayer = players[activeIdx];
  const upcomingPlayers = [
    ...players.slice(activeIdx + 1),
    ...players.slice(0, activeIdx),
  ];

  const activeTheme = getThemeForAvatar(activePlayer.avatar, activePlayer.seat);
  const isMyTurn = typeof mySeat === 'number' && activePlayer.seat === mySeat;

  return (
    <aside
      aria-label="Player turn order"
      className="w-full lg:w-64 xl:w-72 shrink-0 flex flex-col gap-2.5"
    >
      {/* Enlarged Highlighted Active Player */}
      <div
        data-turn-avatar={activePlayer.seat}
        style={{
          backgroundColor: activeTheme.soft,
          borderColor: '#2B2825',
        }}
        className="rounded-3xl border-[3px] p-3.5 sm:p-4 shadow-md transition-all duration-200 flex items-center gap-3"
      >
        <div
          style={{ backgroundColor: activeTheme.solid }}
          className="w-16 h-16 rounded-2xl border-2 border-[#2B2825] flex items-center justify-center shrink-0 shadow-xs"
        >
          <PicoBuddySvg
            seat={activePlayer.seat}
            avatar={activePlayer.avatar}
            isBot={activePlayer.isBot || activePlayer.avatar.isBot}
            size={52}
            happy
            className="animate-pico-bob"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div
            style={{ color: activeTheme.ink }}
            className="text-[10px] font-extrabold uppercase tracking-wider"
          >
            {turnLabel || (isMyTurn ? 'Your Turn Now' : 'Active Turn')}
          </div>
          <div className="font-display font-bold text-xl sm:text-2xl leading-tight text-[#2B2825] truncate">
            {activePlayer.avatar.name}
          </div>
          {activePlayer.detail && (
            <div
              style={{ color: activeTheme.ink }}
              className="text-xs font-bold mt-0.5 truncate"
            >
              {activePlayer.detail}
            </div>
          )}
        </div>
      </div>

      {extraContent}

      {/* Stacked Upcoming Players */}
      {upcomingPlayers.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E685F] px-1">
            Up Next
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
            {upcomingPlayers.map((p, idx) => {
              const t = getThemeForAvatar(p.avatar, p.seat);
              return (
                <div
                  key={p.seat}
                  data-turn-avatar={p.seat}
                  style={{ backgroundColor: '#FFFDF8' }}
                  className="rounded-2xl border-2 border-[#2B2825]/25 px-3 py-2 flex items-center gap-2.5 opacity-90"
                >
                  <div
                    style={{ backgroundColor: t.soft }}
                    className="w-10 h-10 rounded-xl border border-[#2B2825]/40 flex items-center justify-center shrink-0"
                  >
                    <PicoBuddySvg
                      seat={p.seat}
                      avatar={p.avatar}
                      isBot={p.isBot || p.avatar.isBot}
                      size={32}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display font-bold text-sm text-[#2B2825] truncate">
                        {p.avatar.name}
                      </span>
                      <span className="text-[10px] font-bold text-[#6E685F] shrink-0">
                        #{idx + 2}
                      </span>
                    </div>
                    {p.detail && (
                      <div className="text-[11px] font-semibold text-[#6E685F] truncate">
                        {p.detail}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
};

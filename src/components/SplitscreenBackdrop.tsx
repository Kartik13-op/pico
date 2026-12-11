import React from 'react';
import { AvatarProfile } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';

interface SplitscreenBackdropProps {
  activeCount: number;
  avatars?: AvatarProfile[];
}

export const SplitscreenBackdrop: React.FC<SplitscreenBackdropProps> = ({
  activeCount,
  avatars,
}) => {
  const bg0 = getThemeForAvatar(avatars?.[0], 0).soft;
  const bg1 = getThemeForAvatar(avatars?.[1], 1).soft;
  const bg2 = getThemeForAvatar(avatars?.[2], 2).soft;
  const bg3 = getThemeForAvatar(avatars?.[3], 3).soft;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 grid grid-cols-2 grid-rows-2"
      aria-hidden="true"
    >
      <div
        style={{ backgroundColor: activeCount >= 3 ? bg2 : '#FAF7F2' }}
        className="w-full h-full transition-colors duration-200"
      />
      <div
        style={{ backgroundColor: activeCount >= 2 ? bg1 : '#FAF7F2' }}
        className="w-full h-full transition-colors duration-200"
      />
      <div
        style={{ backgroundColor: bg0 }}
        className="w-full h-full transition-colors duration-200"
      />
      <div
        style={{ backgroundColor: activeCount >= 4 ? bg3 : '#FAF7F2' }}
        className="w-full h-full transition-colors duration-200"
      />
    </div>
  );
};

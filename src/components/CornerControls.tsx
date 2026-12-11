import React, { useRef, useState } from 'react';
import { AvatarProfile } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';

export interface StickVec {
  x: number;
  y: number;
}

interface CornerPadProps {
  seat: number;
  avatar?: AvatarProfile;
  isBot?: boolean;
  position: 'bottom-left' | 'top-right' | 'top-left' | 'bottom-right';
  label: string;
  actionLabel?: string;
  rotated?: boolean;
  onVectorChange: (vec: StickVec) => void;
  onActionPress?: () => void;
  hideKeysHint?: boolean;
}

export const CornerTouchPad: React.FC<CornerPadProps> = ({
  seat,
  avatar,
  isBot = false,
  position,
  label,
  actionLabel,
  rotated = false,
  onVectorChange,
  onActionPress,
  hideKeysHint = false,
}) => {
  const theme = getThemeForAvatar(avatar, seat);
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<StickVec>({ x: 0, y: 0 });
  const maxRadius = 32;

  const posClasses: Record<CornerPadProps['position'], string> = {
    'bottom-left': 'bottom-3 left-3 items-end',
    'bottom-right': 'bottom-3 right-3 items-end flex-row-reverse',
    'top-left': 'top-14 left-3 items-start',
    'top-right': 'top-14 right-3 items-start flex-row-reverse',
  };

  const updateStick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    onVectorChange({
      x: Math.abs(dx) < 4 ? 0 : dx / maxRadius,
      y: Math.abs(dy) < 4 ? 0 : dy / maxRadius,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  };

  const resetStick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onVectorChange({ x: 0, y: 0 });
  };

  return (
    <div
      className={`fixed z-20 flex gap-2.5 pointer-events-none select-none ${posClasses[position]} ${
        rotated ? 'rotate-180' : ''
      }`}
    >
      <div className="flex flex-col items-center gap-1 pointer-events-auto">
        <div
          ref={baseRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={resetStick}
          onPointerCancel={resetStick}
          role="application"
          aria-label={`${label} movement stick`}
          style={{
            backgroundColor: theme.soft,
            borderColor: theme.solid,
            touchAction: 'none',
          }}
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-[3px] flex items-center justify-center shadow-sm cursor-grab active:cursor-grabbing"
        >
          {/* Crosshair guide */}
          <div
            className="w-10 h-10 rounded-full border border-dashed opacity-35"
            style={{ borderColor: theme.ink }}
          />
          {/* Draggable Avatar Thumb Knob */}
          <div
            style={{
              transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
            }}
            className="absolute w-12 h-12 rounded-full bg-[#FFFDF8] border-2 border-[#2B2825] shadow-sm pointer-events-none transition-transform duration-75 flex items-center justify-center"
          >
            <PicoBuddySvg
              seat={seat}
              avatar={avatar}
              isBot={isBot}
              size={40}
              happy={Math.hypot(knob.x, knob.y) > 8}
            />
          </div>
        </div>
        {!hideKeysHint && (
          <span
            style={{ color: theme.ink }}
            className="text-[11px] font-semibold tracking-tight whitespace-nowrap"
          >
            {label} · {theme.keysLabel}
          </span>
        )}
      </div>

      {actionLabel && onActionPress && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onActionPress();
          }}
          style={{
            backgroundColor: theme.solid,
            color: '#2B2825',
            touchAction: 'none',
          }}
          className="pointer-events-auto self-center w-14 h-14 sm:w-16 sm:h-16 rounded-full border-[2.5px] border-[#2B2825] font-display font-bold text-xs sm:text-sm shadow-sm active:scale-95 transition-transform flex items-center justify-center"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

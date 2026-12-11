import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  AvatarProfile,
  AvatarShape,
  DEFAULT_SEAT_AVATARS,
  PLAYER_COLORS,
} from '@/src/types/pico';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';

interface AvatarEditorModalProps {
  open: boolean;
  avatars: AvatarProfile[];
  onSave: (next: AvatarProfile[]) => void;
  onClose: () => void;
}

const SHAPES: Array<{ id: AvatarShape; label: string }> = [
  { id: 'circle', label: 'Circle' },
  { id: 'square', label: 'Square' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'star', label: 'Star' },
];

export const AvatarEditorModal: React.FC<AvatarEditorModalProps> = ({
  open,
  avatars,
  onSave,
  onClose,
}) => {
  const [drafts, setDrafts] = useState<AvatarProfile[]>(() => avatars.map((a) => ({ ...a })));
  const [activeSeat, setActiveSeat] = useState<number>(0);

  if (!open) return null;

  const current = drafts[activeSeat] || DEFAULT_SEAT_AVATARS[0];
  const updateCurrent = (patch: Partial<AvatarProfile>) => {
    setDrafts((prev) =>
      prev.map((a, idx) => (idx === activeSeat ? { ...a, ...patch } : a)),
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit Avatars"
      className="fixed inset-0 z-50 bg-[#2B2825]/40 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl p-6 shadow-xl flex flex-col gap-4 animate-pico-pop">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-2xl">Edit Avatars</h2>
            <p className="text-xs text-[#6E685F]">
              Customize Player 1 (used online) &amp; couch buddy avatars
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close avatar editor"
            className="w-9 h-9 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Seat Tabs */}
        <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#F1ECE3] rounded-2xl">
          {[0, 1, 2, 3].map((seat) => {
            const av = drafts[seat];
            const selected = seat === activeSeat;
            return (
              <button
                key={seat}
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  setActiveSeat(seat);
                }}
                className={`py-2 px-1 rounded-xl flex flex-col items-center gap-1 transition cursor-pointer ${
                  selected ? 'bg-[#FFFDF8] shadow-sm border border-[#2B2825]/25' : 'opacity-75'
                }`}
              >
                <PicoBuddySvg seat={seat} avatar={av} size={36} happy={selected} />
                <span className="text-[11px] font-bold truncate max-w-full px-1">
                  {seat === 0 ? `You · ${av.name}` : av.name}
                </span>
              </button>
            );
          })}
        </div>

        {/* Live Large Avatar Preview */}
        <div
          className="rounded-3xl border-2 border-[#2B2825]/15 py-4 px-5 flex items-center gap-4"
          style={{ backgroundColor: PLAYER_COLORS[current.colorIndex]?.soft || '#FCE8E6' }}
        >
          <PicoBuddySvg seat={activeSeat} avatar={current} size={84} happy className="animate-pico-bob shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5">
            <label htmlFor="avatar-name-input" className="text-xs font-semibold text-[#6E685F]">
              Avatar Name
            </label>
            <input
              id="avatar-name-input"
              type="text"
              maxLength={14}
              value={current.name}
              onChange={(e) => updateCurrent({ name: e.target.value })}
              placeholder={DEFAULT_SEAT_AVATARS[activeSeat].name}
              className="w-full px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 text-sm font-bold focus:outline-none focus:border-[#2B2825]"
            />
          </div>
        </div>

        {/* Color Swatches */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#6E685F]">Favorite Color</span>
          <div className="flex items-center gap-2 flex-wrap">
            {PLAYER_COLORS.map((c) => {
              const active = current.colorIndex === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    updateCurrent({ colorIndex: c.id });
                  }}
                  aria-label={`Color ${c.name}`}
                  style={{ backgroundColor: c.solid }}
                  className={`w-10 h-10 rounded-2xl border-2 transition cursor-pointer flex items-center justify-center ${
                    active ? 'border-[#2B2825] scale-110 shadow-sm' : 'border-[#2B2825]/25'
                  }`}
                >
                  {active && <span className="w-2.5 h-2.5 rounded-full bg-[#FFFDF8]" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Shape Selector */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#6E685F]">Avatar Shape</span>
          <div className="grid grid-cols-5 gap-1.5">
            {SHAPES.map((s) => {
              const active = current.shape === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    updateCurrent({ shape: s.id });
                  }}
                  className={`py-2 px-1 rounded-xl border text-[11px] font-bold flex flex-col items-center gap-1 transition cursor-pointer ${
                    active
                      ? 'bg-[#FFFDF8] border-[#2B2825] shadow-sm'
                      : 'bg-[#F1ECE3] border-transparent text-[#6E685F]'
                  }`}
                >
                  <PicoBuddySvg
                    seat={activeSeat}
                    avatar={{ ...current, shape: s.id, isBot: false }}
                    size={28}
                  />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              setDrafts(DEFAULT_SEAT_AVATARS.map((a) => ({ ...a })));
            }}
            className="px-3.5 py-3 rounded-2xl bg-[#F1ECE3] hover:bg-[#E7E0D3] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Defaults</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.play('pop');
              onSave(
                drafts.map((d, idx) => ({
                  ...d,
                  name: d.name.trim() || DEFAULT_SEAT_AVATARS[idx].name,
                })),
              );
            }}
            className="flex-1 py-3 px-4 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base text-[#2B2825] hover:brightness-95 cursor-pointer"
          >
            Save Avatars
          </button>
        </div>
      </div>
    </div>
  );
};

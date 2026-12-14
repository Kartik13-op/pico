import React, { useState } from 'react';
import { ArrowLeft, Check, Lock, RotateCcw } from 'lucide-react';
import { Button } from '@astryxdesign/core/Button';
import {
  AvatarProfile,
  AvatarShape,
  DEFAULT_SEAT_AVATARS,
  PLAYER_COLORS,
} from '@/src/types/pico';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';

interface AvatarStudioViewProps {
  avatars: AvatarProfile[];
  initialSeat?: number;
  takenColorIndices?: number[];
  onlineAvatarOverride?: AvatarProfile;
  singleOnlineSeatMode?: boolean;
  onSave: (next: AvatarProfile[]) => void;
  onBack: () => void;
}

const SHAPES: Array<{ id: AvatarShape; label: string; hint: string }> = [
  { id: 'circle', label: 'Circle', hint: 'Classic round buddy' },
  { id: 'square', label: 'Square', hint: 'Clean rounded block' },
  { id: 'triangle', label: 'Triangle', hint: 'Pointed peak' },
  { id: 'hexagon', label: 'Hexagon', hint: 'Six-sided gem' },
  { id: 'star', label: 'Star', hint: 'Five-point star' },
];

export const AvatarStudioView: React.FC<AvatarStudioViewProps> = ({
  avatars,
  initialSeat = 0,
  takenColorIndices = [],
  onlineAvatarOverride,
  singleOnlineSeatMode = false,
  onSave,
  onBack,
}) => {
  const [drafts, setDrafts] = useState<AvatarProfile[]>(() =>
    [0, 1, 2, 3].map((i) => ({
      ...(i === 0 && onlineAvatarOverride
        ? onlineAvatarOverride
        : avatars[i] || DEFAULT_SEAT_AVATARS[i]),
    })),
  );
  const [activeSeat, setActiveSeat] = useState<number>(
    singleOnlineSeatMode
      ? 0
      : initialSeat >= 0 && initialSeat < 4
        ? initialSeat
        : 0,
  );

  const takenSet = new Set(takenColorIndices);
  const current = drafts[activeSeat] || DEFAULT_SEAT_AVATARS[0];
  const activeColor = PLAYER_COLORS[current.colorIndex] || PLAYER_COLORS[0];

  const updateCurrent = (patch: Partial<AvatarProfile>) => {
    setDrafts((prev) =>
      prev.map((a, idx) => (idx === activeSeat ? { ...a, ...patch } : a)),
    );
  };

  const commitSave = () => {
    soundEngine.play('pop');
    onSave(
      drafts.map((d, idx) => ({
        ...d,
        name: d.name.trim() || DEFAULT_SEAT_AVATARS[idx].name,
        isBot: false,
      })),
    );
  };

  return (
    <div className="min-h-screen w-full bg-white text-[#14171A] flex flex-col overflow-x-hidden">
      {/* Studio Header */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-4 border-b border-[#E4E7EC] flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            onBack();
          }}
          className="console-btn console-btn-ghost h-10 px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
          {singleOnlineSeatMode ? 'Edit Online Avatar' : 'Avatar Studio'}
        </h1>

        <button
          type="button"
          onClick={commitSave}
          className="console-btn console-btn-emerald h-10 px-5 rounded-xl font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Check className="w-4 h-4" />
          <span>Save &amp; Done</span>
        </button>
      </header>

      {/* Studio Body */}
      <main className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 flex-1 flex flex-col gap-6">
        {!singleOnlineSeatMode && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((seat) => {
              const av = drafts[seat];
              const theme = PLAYER_COLORS[av.colorIndex] || PLAYER_COLORS[seat];
              const selected = seat === activeSeat;
              return (
                <button
                  key={seat}
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    setActiveSeat(seat);
                  }}
                  style={{ backgroundColor: selected ? theme.soft : '#F7F8FA' }}
                  className={`console-btn p-3 rounded-2xl flex items-center gap-3 cursor-pointer ${
                    selected
                      ? 'border-2 border-[#14171A]'
                      : 'console-btn-ghost opacity-85 hover:opacity-100'
                  }`}
                >
                  <PicoBuddySvg
                    seat={seat}
                    avatar={av}
                    size={40}
                    happy={selected}
                  />
                  <div className="text-left min-w-0">
                    <div className="text-[11px] font-medium text-[#5C6570]">
                      {seat === 0 ? 'P1 · Primary' : `Seat ${seat + 1}`}
                    </div>
                    <div className="font-display font-bold text-sm truncate text-[#14171A]">
                      {av.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Split Editor */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section
            style={{ backgroundColor: activeColor.soft }}
            className="lg:col-span-5 rounded-3xl border border-[#E4E7EC] p-6 sm:p-8 flex flex-col justify-between gap-6 transition-colors duration-200"
          >
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-40 h-40 rounded-3xl bg-white border border-[#E4E7EC] flex items-center justify-center shadow-xs">
                <PicoBuddySvg
                  seat={activeSeat}
                  avatar={current}
                  size={118}
                  happy
                  className="animate-pico-bob"
                />
              </div>
              <div className="text-xs font-medium text-[#5C6570]">
                {singleOnlineSeatMode
                  ? 'Pick an available color and shape for this online room'
                  : activeSeat === 0
                    ? 'Primary avatar for Couch Splitscreen and Online Rooms'
                    : `Local Couch Seat ${activeSeat + 1}`}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="studio-avatar-name"
                  className="text-xs font-bold text-[#14171A]"
                >
                  Avatar Name
                </label>
                <input
                  id="studio-avatar-name"
                  type="text"
                  maxLength={14}
                  value={current.name}
                  onChange={(e) => updateCurrent({ name: e.target.value })}
                  placeholder={DEFAULT_SEAT_AVATARS[activeSeat].name}
                  className="w-full px-4 py-3 rounded-2xl bg-white border border-[#D8DCE3] focus:border-[#14171A] text-base font-bold text-[#14171A] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-[#14171A]">
                  Palette Color
                </span>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {PLAYER_COLORS.map((c) => {
                    const active = current.colorIndex === c.id;
                    const isTaken =
                      (singleOnlineSeatMode || activeSeat === 0) &&
                      takenSet.has(c.id) &&
                      c.id !== current.colorIndex;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={isTaken}
                        onClick={() => {
                          if (isTaken) return;
                          soundEngine.play('click');
                          updateCurrent({ colorIndex: c.id });
                        }}
                        title={
                          isTaken
                            ? `${c.name} is already used in this room`
                            : c.name
                        }
                        aria-label={
                          isTaken ? `${c.name} taken` : `Color ${c.name}`
                        }
                        style={{ backgroundColor: c.solid }}
                        className={`w-11 h-11 rounded-2xl transition flex items-center justify-center ${
                          isTaken
                            ? 'opacity-35 border border-[#14171A]/20 cursor-not-allowed'
                            : active
                              ? 'border-2 border-[#14171A] scale-110 shadow-sm cursor-pointer'
                              : 'border border-black/15 hover:scale-105 cursor-pointer'
                        }`}
                      >
                        {isTaken ? (
                          <Lock className="w-4 h-4 text-[#14171A]" />
                        ) : active ? (
                          <Check className="w-4 h-4 text-[#14171A] stroke-[3]" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                {takenColorIndices.length > 0 && (
                  <p className="text-[11px] font-medium text-[#5C6570]">
                    Locked colors are reserved by other players currently in your online room.
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 bg-[#F7F8FA] rounded-3xl border border-[#E4E7EC] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="font-display font-bold text-2xl text-[#14171A]">
                  Character Silhouette
                </h2>
                <p className="text-xs text-[#5C6570] mt-0.5">
                  Choose any shape — action game hitboxes stay identical and fair.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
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
                      style={{
                        backgroundColor: active ? activeColor.soft : '#FFFFFF',
                      }}
                      className={`console-tile p-4 rounded-2xl flex flex-col items-center text-center gap-2 cursor-pointer border ${
                        active
                          ? 'border-[#14171A] ring-1 ring-[#14171A]'
                          : 'border-[#E4E7EC]'
                      }`}
                    >
                      <PicoBuddySvg
                        seat={activeSeat}
                        avatar={{ ...current, shape: s.id, isBot: false }}
                        size={62}
                        happy={active}
                      />
                      <div>
                        <div className="font-display font-bold text-base text-[#14171A]">
                          {s.label}
                        </div>
                        <div className="text-[11px] text-[#5C6570] leading-tight mt-0.5">
                          {s.hint}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E4E7EC]">
              <Button
                label="Reset Defaults"
                variant="secondary"
                icon={<RotateCcw className="w-4 h-4" />}
                onClick={() => {
                  soundEngine.play('click');
                  setDrafts(
                    DEFAULT_SEAT_AVATARS.slice(0, 4).map((a) => ({ ...a })),
                  );
                }}
              />

              <button
                type="button"
                onClick={commitSave}
                className="console-btn console-btn-emerald h-11 px-7 rounded-xl font-display font-bold text-sm cursor-pointer"
              >
                Save Avatars
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

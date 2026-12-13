import React, { useState } from 'react';
import { ArrowLeft, Check, Lock, RotateCcw } from 'lucide-react';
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
  { id: 'circle', label: 'Circle', hint: 'Classic bouncy buddy' },
  { id: 'square', label: 'Square', hint: 'Cozy rounded block' },
  { id: 'triangle', label: 'Triangle', hint: 'Pointy sunny peak' },
  { id: 'hexagon', label: 'Hexagon', hint: 'Six-sided gem buddy' },
  { id: 'star', label: 'Star', hint: 'Sparkling five-point star' },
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
      ...(i === 0 && onlineAvatarOverride ? onlineAvatarOverride : avatars[i] || DEFAULT_SEAT_AVATARS[i]),
    })),
  );
  const [activeSeat, setActiveSeat] = useState<number>(
    singleOnlineSeatMode ? 0 : initialSeat >= 0 && initialSeat < 4 ? initialSeat : 0,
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
    <div className="min-h-screen w-full bg-[#FAF7F2] text-[#2B2825] flex flex-col overflow-x-hidden">
      {/* Studio Header */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            onBack();
          }}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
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
          className="min-h-[42px] px-5 py-2 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-sm text-[#2B2825] hover:brightness-95 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Check className="w-4 h-4" />
          <span>Save &amp; Done</span>
        </button>
      </header>

      {/* Widened Studio Body */}
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-4 flex-1 flex flex-col gap-6">
        {/* Top Seat Switcher Strip */}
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
                  style={{ backgroundColor: selected ? theme.soft : '#F1ECE3' }}
                  className={`p-3 rounded-2xl border-2 flex items-center gap-3 transition cursor-pointer ${
                    selected ? 'border-[#2B2825] shadow-sm' : 'border-transparent hover:border-[#2B2825]/30'
                  }`}
                >
                  <PicoBuddySvg seat={seat} avatar={av} size={44} happy={selected} />
                  <div className="text-left min-w-0">
                    <div className="text-[11px] font-semibold text-[#6E685F]">
                      {seat === 0 ? 'Primary · Online' : `Player ${seat + 1}`}
                    </div>
                    <div className="font-display font-bold text-base truncate">{av.name}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Wide Split Studio: Live Stage + Name + Colors on Left, Shelf of Shapes on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section
            style={{ backgroundColor: activeColor.soft }}
            className="lg:col-span-5 rounded-3xl border-2 border-[#2B2825] p-6 sm:p-8 flex flex-col justify-between gap-6 transition-colors duration-200"
          >
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-40 h-40 rounded-3xl bg-[#FFFDF8] border-2 border-[#2B2825] flex items-center justify-center shadow-sm">
                <PicoBuddySvg
                  seat={activeSeat}
                  avatar={current}
                  size={122}
                  happy
                  className="animate-pico-bob"
                />
              </div>
              <div className="text-xs font-semibold text-[#6E685F]">
                {singleOnlineSeatMode
                  ? 'Pick any available color and shape for this online room'
                  : activeSeat === 0
                    ? 'Your primary avatar follows you into Online Rooms too'
                    : `Couch Player ${activeSeat + 1} Avatar`}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="studio-avatar-name" className="text-xs font-bold text-[#2B2825]">
                  Avatar Name
                </label>
                <input
                  id="studio-avatar-name"
                  type="text"
                  maxLength={14}
                  value={current.name}
                  onChange={(e) => updateCurrent({ name: e.target.value })}
                  placeholder={DEFAULT_SEAT_AVATARS[activeSeat].name}
                  className="w-full px-4 py-3 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] text-base font-bold focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-[#2B2825]">Cozy Colors</span>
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
                        title={isTaken ? `${c.name} is already used in this room` : c.name}
                        aria-label={isTaken ? `${c.name} taken` : `Color ${c.name}`}
                        style={{ backgroundColor: c.solid }}
                        className={`w-11 h-11 rounded-2xl border-2 transition flex items-center justify-center ${
                          isTaken
                            ? 'opacity-35 border-[#2B2825]/30 cursor-not-allowed'
                            : active
                              ? 'border-[#2B2825] scale-110 shadow-sm cursor-pointer'
                              : 'border-[#2B2825]/30 cursor-pointer'
                        }`}
                      >
                        {isTaken ? (
                          <Lock className="w-4 h-4 text-[#2B2825]" />
                        ) : active ? (
                          <Check className="w-4 h-4 text-[#2B2825] stroke-[3]" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                {takenColorIndices.length > 0 && (
                  <p className="text-[11px] font-semibold text-[#4C4740]">
                    Locked colors are already reserved by other players in your room.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Right: Shelf of Shapes */}
          <section className="lg:col-span-7 bg-[#F9F6EE] rounded-3xl border-2 border-[#2B2825] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="font-display font-bold text-2xl">Shelf of Shapes</h2>
                <p className="text-xs text-[#6E685F] mt-0.5">
                  Pick any cozy silhouette—hitboxes in action games remain fair across all shapes.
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
                        backgroundColor: active ? activeColor.soft : '#FFFDF8',
                      }}
                      className={`p-4 rounded-2xl border-2 flex flex-col items-center text-center gap-2 transition cursor-pointer ${
                        active
                          ? 'border-[#2B2825] shadow-sm -translate-y-0.5'
                          : 'border-[#2B2825]/20 hover:border-[#2B2825]/55'
                      }`}
                    >
                      <PicoBuddySvg
                        seat={activeSeat}
                        avatar={{ ...current, shape: s.id, isBot: false }}
                        size={64}
                        happy={active}
                      />
                      <div>
                        <div className="font-display font-bold text-base">{s.label}</div>
                        <div className="text-[11px] text-[#6E685F] leading-tight mt-0.5">
                          {s.hint}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2B2825]/10">
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  setDrafts(DEFAULT_SEAT_AVATARS.slice(0, 4).map((a) => ({ ...a })));
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Defaults</span>
              </button>

              <button
                type="button"
                onClick={commitSave}
                className="min-h-[46px] px-7 py-3 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base text-[#2B2825] hover:brightness-95 cursor-pointer"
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

import React, { useEffect, useState } from 'react';
import {
  Bot,
  Gamepad2,
  Globe,
  Info,
  Minus,
  Monitor,
  Music,
  Paintbrush,
  Plus,
  RotateCw,
  Smartphone,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import {
  Layout,
  LayoutContent,
  LayoutFooter,
} from '@astryxdesign/core/Layout';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { AvatarProfile, DEFAULT_SEAT_AVATARS } from '@/src/types/pico';
import {
  DashboardSquadPrefs,
  getThemeForAvatar,
  SeatRole,
} from '@/src/utils/avatarStore';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import { LegalTabId } from '@/src/data/legalDocs';

interface DashboardViewProps {
  savedAvatars: AvatarProfile[];
  squadPrefs: DashboardSquadPrefs;
  onUpdateSquadPrefs: (next: DashboardSquadPrefs) => void;
  onOpenAvatarStudio: (initialSeat?: number) => void;
  onOpenCoopLibrary: () => void;
  onOpenOnlineRoom: () => void;
  onOpenLegalDocs?: (tab?: LegalTabId) => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onlineRoomCode?: string;
}

const KEYBIND_SEATS = [
  {
    seat: 0,
    label: 'P1 · Coral',
    keys: ['W', 'A', 'S', 'D', 'Q'],
    summary: 'WASD move · Q action',
    tint: '#FCE8E6',
    ink: '#9E3331',
    border: '#F5C2C0',
  },
  {
    seat: 1,
    label: 'P2 · Sky',
    keys: ['T', 'F', 'G', 'H', 'R'],
    summary: 'TFGH move · R action',
    tint: '#E6F0FC',
    ink: '#214E84',
    border: '#BDD6F7',
  },
  {
    seat: 2,
    label: 'P3 · Butter',
    keys: ['I', 'J', 'K', 'L', 'U'],
    summary: 'IJKL move · U action',
    tint: '#FDF5DC',
    ink: '#7D5708',
    border: '#F6DF98',
  },
  {
    seat: 3,
    label: 'P4 · Mint',
    keys: ['←', '↑', '↓', '→', 'Ctrl'],
    summary: 'Arrows move · Right Ctrl action',
    tint: '#E5F7EE',
    ink: '#1E5E42',
    border: '#B3E5CC',
  },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  savedAvatars,
  squadPrefs,
  onUpdateSquadPrefs,
  onOpenAvatarStudio,
  onOpenCoopLibrary,
  onOpenOnlineRoom,
  onOpenLegalDocs,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
  onlineRoomCode,
}) => {
  const [squadModalOpen, setSquadModalOpen] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [isVertical, setIsVertical] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false,
  );

  useEffect(() => {
    const syncOrientation = () => {
      setIsVertical(window.innerHeight > window.innerWidth);
    };
    syncOrientation();
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
    };
  }, []);

  const primaryAvatar = savedAvatars[0] || DEFAULT_SEAT_AVATARS[0];
  const activeSeats = [0, 1, 2, 3].filter(
    (seat) => (squadPrefs.seatRoles[seat] || 'off') !== 'off',
  );
  const activeCount = activeSeats.length;

  const setSeatRole = (seat: number, role: SeatRole) => {
    if (seat === 0) return;
    soundEngine.play('click');
    const nextRoles = [...squadPrefs.seatRoles];
    nextRoles[seat] = role;
    onUpdateSquadPrefs({ ...squadPrefs, seatRoles: nextRoles });
  };

  const quickAddPlayer = () => {
    soundEngine.play('pop');
    const nextEmpty = [1, 2, 3].find((s) => squadPrefs.seatRoles[s] === 'off');
    if (nextEmpty !== undefined) {
      const nextRoles = [...squadPrefs.seatRoles];
      nextRoles[nextEmpty] = 'human';
      onUpdateSquadPrefs({ ...squadPrefs, seatRoles: nextRoles });
    }
  };

  const quickRemovePlayer = () => {
    soundEngine.play('click');
    const lastActive = [3, 2, 1].find((s) => squadPrefs.seatRoles[s] !== 'off');
    if (lastActive !== undefined) {
      const nextRoles = [...squadPrefs.seatRoles];
      nextRoles[lastActive] = 'off';
      onUpdateSquadPrefs({ ...squadPrefs, seatRoles: nextRoles });
    }
  };

  if (isVertical) {
    return (
      <div
        role="region"
        aria-label="Horizontal orientation required"
        className="fixed inset-0 z-50 bg-white text-[#14171A] flex flex-col items-center justify-center p-8 text-center select-none"
      >
        <div className="max-w-sm flex flex-col items-center gap-6 animate-pico-pop">
          <div className="w-24 h-24 rounded-3xl bg-[#F5F7FA] border border-[#E4E7EC] flex items-center justify-center relative">
            <Smartphone className="w-10 h-10 text-[#14171A] -rotate-90 transition-transform" />
            <RotateCw className="w-5 h-5 text-[#29B377] absolute top-3 right-3 animate-spin" style={{ animationDuration: '5s' }} />
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="font-display font-bold text-2xl tracking-tight text-[#14171A]">
              Switch to Horizontal View
            </h1>
            <p className="text-sm text-[#5C6570] leading-relaxed">
              Pico&apos;s console home runs in landscape orientation. Rotate your phone sideways, or maximize your desktop browser window.
            </p>
          </div>

          <div className="w-full pt-2 flex flex-col gap-2.5 text-xs text-[#5C6570] border-t border-[#E4E7EC]">
            <div className="flex items-center justify-center gap-2 pt-2">
              <Smartphone className="w-4 h-4 text-[#14171A]" />
              <span>Mobile: Rotate device horizontally</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Monitor className="w-4 h-4 text-[#14171A]" />
              <span>Desktop: Maximize or widen window</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const avatarSize =
    activeCount >= 4 ? 114 : activeCount === 3 ? 128 : 142;

  return (
    <div className="h-dvh w-full bg-white text-[#14171A] flex flex-col justify-between overflow-hidden select-none">
      {/* Minimal Top Console Header */}
      <header className="w-full max-w-6xl mx-auto px-6 sm:px-10 pt-5 pb-2 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F5F7FA] border border-[#E4E7EC] flex items-center justify-center">
            <PicoBuddySvg seat={0} avatar={primaryAvatar} size={26} happy />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display font-bold text-2xl tracking-tight text-[#14171A]">
              Pico
            </span>
            <span className="text-xs font-medium text-[#5C6570] hidden sm:inline">
              Couch &amp; Online Console
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            label={musicOn ? 'Music On' : 'Music Off'}
            variant="secondary"
            size="sm"
            icon={<Music className="w-4 h-4" />}
            onClick={onToggleMusic}
          >
            {musicOn ? 'Music On' : 'Music Off'}
          </Button>
          <Button
            label={sfxOn ? 'Sound effects on' : 'Sound effects muted'}
            variant={sfxOn ? 'secondary' : 'ghost'}
            size="sm"
            isIconOnly
            icon={sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            onClick={onToggleSfx}
          />
        </div>
      </header>

      {/* Center Stage: Plain White Background + Horizontal Sequence of Large Avatars + Small (+) Trigger */}
      <main
        aria-label="Player stage"
        className="flex-1 w-full max-w-6xl mx-auto px-6 sm:px-10 flex flex-col items-center justify-center min-h-0"
      >
        <div className="flex items-center justify-center gap-4 sm:gap-7 md:gap-10 flex-nowrap">
          {activeSeats.map((seat, idx) => {
            const role = squadPrefs.seatRoles[seat] || 'off';
            const base = savedAvatars[seat] || DEFAULT_SEAT_AVATARS[seat];
            const theme = getThemeForAvatar(base, seat);
            const displayAvatar: AvatarProfile =
              role === 'bot'
                ? {
                    name: `${theme.name} Bot`,
                    colorIndex: base.colorIndex,
                    shape: 'star',
                    isBot: true,
                  }
                : { ...base, isBot: false };

            return (
              <button
                key={seat}
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onOpenAvatarStudio(seat);
                }}
                aria-label={`Customize ${displayAvatar.name} (Player ${seat + 1})`}
                className="console-avatar-node group flex flex-col items-center gap-2.5 cursor-pointer focus:outline-none"
                style={{
                  animationDelay: `${idx * 60}ms`,
                }}
              >
                <div className="relative flex items-center justify-center p-2">
                  {/* Soft ambient ground floor shadow */}
                  <div
                    className="absolute bottom-1 w-24 h-4 rounded-full blur-md opacity-35 transition-opacity group-hover:opacity-55"
                    style={{ backgroundColor: theme.solid }}
                  />
                  <PicoBuddySvg
                    seat={seat}
                    avatar={displayAvatar}
                    isBot={role === 'bot'}
                    happy
                    size={avatarSize}
                    className="animate-pico-bob relative z-10"
                  />
                </div>

                <div className="flex flex-col items-center leading-tight">
                  <span className="font-display font-bold text-base sm:text-lg text-[#14171A] tracking-tight">
                    {displayAvatar.name}
                  </span>
                  <span className="text-[11px] font-medium text-[#5C6570]">
                    {seat === 0
                      ? 'P1 · Primary'
                      : role === 'bot'
                        ? `P${seat + 1} · Star Bot`
                        : `P${seat + 1} · Human`}
                  </span>
                </div>
              </button>
            );
          })}

          {/* Small (+) button beside stacked horizontal avatars to add/subtract players or toggle bots */}
          <div className="flex flex-col items-center gap-2 pl-1 sm:pl-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                setSquadModalOpen(true);
              }}
              aria-label="Add or remove players and bots"
              className="console-btn console-btn-ghost w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-5 h-5 text-[#14171A] stroke-[2.5]" />
            </button>
            <span className="text-[11px] font-semibold text-[#5C6570] whitespace-nowrap">
              {activeCount}/4 · {squadPrefs.teamMode === 'teams' ? '2v2' : 'FFA'}
            </span>
          </div>
        </div>
      </main>

      {/* Bottom Action Console Bar */}
      <footer className="w-full max-w-6xl mx-auto px-6 sm:px-10 pb-6 sm:pb-8 pt-2 flex items-center justify-center gap-3 sm:gap-4 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            onOpenAvatarStudio(0);
          }}
          className="console-btn console-btn-ghost h-12 sm:h-13 px-5 rounded-2xl font-display font-bold text-sm sm:text-base flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Paintbrush className="w-4 h-4 text-[#5C6570]" />
          <span>Edit Avatar</span>
        </button>

        <button
          type="button"
          data-start="true"
          onClick={() => {
            soundEngine.unlock();
            soundEngine.play('pop');
            onOpenCoopLibrary();
          }}
          className="console-btn console-btn-emerald h-12 sm:h-13 px-6 sm:px-7 rounded-2xl font-display font-bold text-sm sm:text-base flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
        >
          <Gamepad2 className="w-5 h-5" />
          <span>Offline Splitscreen</span>
          <span className="text-xs font-sans font-semibold opacity-90 hidden md:inline">
            · {activeCount}P
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.unlock();
            soundEngine.play('pop');
            onOpenOnlineRoom();
          }}
          className="console-btn console-btn-sky h-12 sm:h-13 px-6 sm:px-7 rounded-2xl font-display font-bold text-sm sm:text-base flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
        >
          <Globe className="w-5 h-5" />
          <span>{onlineRoomCode ? `Online · ${onlineRoomCode}` : 'Online Room'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            setInfoModalOpen(true);
          }}
          aria-label="Keyboard controls and touch guide"
          className="console-btn console-btn-ghost w-12 h-12 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center cursor-pointer shrink-0"
        >
          <Info className="w-5 h-5 text-[#14171A]" />
        </button>
      </footer>

      {/* Popup: Add / Remove Players & Bots */}
      <Dialog
        isOpen={squadModalOpen}
        onOpenChange={(open) => {
          if (!open) soundEngine.play('click');
          setSquadModalOpen(open);
        }}
        width={520}
      >
        <Layout
          header={
            <DialogHeader
              title="Manage Couch Squad"
              subtitle="Add or remove local seats, assign Star Bots, and set team mode"
              onOpenChange={setSquadModalOpen}
            />
          }
          content={
            <LayoutContent>
              <div className="flex flex-col gap-4 py-1">
                {/* Quick +/- Counter Row */}
                <div className="flex items-center justify-between bg-[#F7F8FA] border border-[#E4E7EC] rounded-2xl px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-[#5C6570]" />
                    <div>
                      <div className="text-sm font-bold text-[#14171A]">
                        Active Couch Seats ({activeCount}/4)
                      </div>
                      <div className="text-xs text-[#5C6570]">
                        Seat 1 stays active as your primary avatar
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={activeCount <= 1}
                      onClick={quickRemovePlayer}
                      aria-label="Remove last player"
                      className="console-btn console-btn-ghost w-9 h-9 rounded-xl flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={activeCount >= 4}
                      onClick={quickAddPlayer}
                      aria-label="Add player"
                      className="console-btn console-btn-ghost w-9 h-9 rounded-xl flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Seat Rows */}
                <div className="flex flex-col gap-2.5">
                  {[0, 1, 2, 3].map((seat) => {
                    const role = squadPrefs.seatRoles[seat] || 'off';
                    const base = savedAvatars[seat] || DEFAULT_SEAT_AVATARS[seat];
                    const theme = getThemeForAvatar(base, seat);
                    const av: AvatarProfile =
                      role === 'bot'
                        ? {
                            name: `${theme.name} Bot`,
                            colorIndex: base.colorIndex,
                            shape: 'star',
                            isBot: true,
                          }
                        : { ...base, isBot: false };

                    return (
                      <div
                        key={seat}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border border-[#E4E7EC] bg-white"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PicoBuddySvg
                            seat={seat}
                            avatar={av}
                            isBot={role === 'bot'}
                            happy={role !== 'off'}
                            size={36}
                          />
                          <div className="min-w-0">
                            <div className="font-display font-bold text-sm text-[#14171A] truncate">
                              {av.name}
                            </div>
                            <div className="text-[11px] text-[#5C6570]">
                              {seat === 0
                                ? 'Primary · Always Ready'
                                : `Seat ${seat + 1}`}
                            </div>
                          </div>
                        </div>

                        {seat === 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSquadModalOpen(false);
                              onOpenAvatarStudio(0);
                            }}
                            className="console-btn console-btn-ghost px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                          >
                            Edit
                          </button>
                        ) : (
                          <SegmentedControl
                            label={`Seat ${seat + 1} role`}
                            size="sm"
                            value={role}
                            onChange={(val) => setSeatRole(seat, val as SeatRole)}
                          >
                            <SegmentedControlItem value="human" label="Human" />
                            <SegmentedControlItem
                              value="bot"
                              label="Bot"
                              icon={<Bot className="w-3.5 h-3.5" />}
                            />
                            <SegmentedControlItem value="off" label="Off" />
                          </SegmentedControl>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Team Mode */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div>
                    <div className="text-xs font-bold text-[#14171A]">
                      Match Format
                    </div>
                    <div className="text-[11px] text-[#5C6570]">
                      Applies to team-supported couch games
                    </div>
                  </div>
                  <SegmentedControl
                    label="Match team mode"
                    size="sm"
                    value={squadPrefs.teamMode}
                    onChange={(val) => {
                      soundEngine.play('click');
                      onUpdateSquadPrefs({
                        ...squadPrefs,
                        teamMode: val as 'ffa' | 'teams',
                      });
                    }}
                  >
                    <SegmentedControlItem value="ffa" label="Free-For-All" />
                    <SegmentedControlItem value="teams" label="2v2 Teams" />
                  </SegmentedControl>
                </div>
              </div>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <div className="w-full flex justify-end">
                <Button
                  label="Done"
                  variant="primary"
                  onClick={() => {
                    soundEngine.play('pop');
                    setSquadModalOpen(false);
                  }}
                />
              </div>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* Popup: Info — Keyboard Controls, Touch Guide & Legal Docs */}
      <Dialog
        isOpen={infoModalOpen}
        onOpenChange={(open) => {
          if (!open) soundEngine.play('click');
          setInfoModalOpen(open);
        }}
        width={600}
      >
        <Layout
          header={
            <DialogHeader
              title="Controls & Console Guide"
              subtitle="Keyboard assignments, touch stick setup, and guidelines"
              onOpenChange={setInfoModalOpen}
            />
          }
          content={
            <LayoutContent>
              <div className="flex flex-col gap-5 py-1">
                {/* Input Mode Toggle */}
                <div className="flex items-center justify-between gap-3 bg-[#F7F8FA] border border-[#E4E7EC] rounded-2xl px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-[#14171A]">
                      Preferred Couch Controls
                    </div>
                    <div className="text-[11px] text-[#5C6570]">
                      Switch between shared keyboard keys or on-screen virtual sticks
                    </div>
                  </div>
                  <SegmentedControl
                    label="Couch input mode"
                    size="sm"
                    value={squadPrefs.inputMode}
                    onChange={(val) => {
                      soundEngine.play('click');
                      onUpdateSquadPrefs({
                        ...squadPrefs,
                        inputMode: val as 'keyboard' | 'touch',
                      });
                    }}
                  >
                    <SegmentedControlItem value="keyboard" label="Keyboard" />
                    <SegmentedControlItem value="touch" label="Touch Sticks" />
                  </SegmentedControl>
                </div>

                {/* Keyboard Keybinds 2x2 */}
                <div className="flex flex-col gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C6570]">
                    Keyboard Controls (Up to 4 Players on 1 Keyboard)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {KEYBIND_SEATS.map((item) => {
                      const av = savedAvatars[item.seat] || DEFAULT_SEAT_AVATARS[item.seat];
                      return (
                        <div
                          key={item.seat}
                          style={{
                            backgroundColor: item.tint,
                            borderColor: item.border,
                          }}
                          className="rounded-2xl border p-3 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PicoBuddySvg
                              seat={item.seat}
                              avatar={av}
                              size={28}
                              happy
                            />
                            <div className="min-w-0">
                              <div
                                className="font-display font-bold text-xs truncate"
                                style={{ color: item.ink }}
                              >
                                {item.label}
                              </div>
                              <div className="text-[11px] text-[#374151]">
                                {item.summary}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0 font-mono text-[10px] font-bold">
                            {item.keys.map((k) => (
                              <kbd
                                key={k}
                                className="px-1.5 h-5 min-w-[20px] rounded-md bg-white border border-[#D1D5DB] shadow-[0_1px_0_#D1D5DB] flex items-center justify-center text-[#14171A]"
                              >
                                {k}
                              </kbd>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Touch & Online Guide */}
                <div className="rounded-2xl border border-[#E4E7EC] bg-[#F7F8FA] p-4 flex flex-col gap-1.5">
                  <h3 className="text-xs font-bold text-[#14171A]">
                    Touch &amp; Online Guide
                  </h3>
                  <p className="text-xs text-[#5C6570] leading-relaxed">
                    In Touch Sticks mode or on mobile/online play, each player gets an on-screen directional stick (snapped to clean 8-way angles in arena games for fair cross-device play) and an action button. Turn-based board &amp; word games accept direct tap or mouse clicks.
                  </p>
                </div>

                {/* Legal Links */}
                <div className="flex items-center justify-between flex-wrap gap-2 pt-1 text-xs text-[#5C6570]">
                  <span>Pico · Terms &amp; Guidelines</span>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setInfoModalOpen(false);
                        onOpenLegalDocs?.('toc');
                      }}
                      className="hover:text-[#14171A] underline underline-offset-4 cursor-pointer"
                    >
                      Terms of Use
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInfoModalOpen(false);
                        onOpenLegalDocs?.('eula');
                      }}
                      className="hover:text-[#14171A] underline underline-offset-4 cursor-pointer"
                    >
                      EULA
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInfoModalOpen(false);
                        onOpenLegalDocs?.('privacy');
                      }}
                      className="hover:text-[#14171A] underline underline-offset-4 cursor-pointer"
                    >
                      Privacy
                    </button>
                  </div>
                </div>
              </div>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <div className="w-full flex justify-end">
                <Button
                  label="Got It"
                  variant="primary"
                  onClick={() => {
                    soundEngine.play('click');
                    setInfoModalOpen(false);
                  }}
                />
              </div>
            </LayoutFooter>
          }
        />
      </Dialog>
    </div>
  );
};

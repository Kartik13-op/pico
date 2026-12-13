import React, { useState } from 'react';
import { Bot, Check, Gamepad2, Globe, Music, Paintbrush, Users, Volume2, VolumeX } from 'lucide-react';
import { AvatarProfile, DEFAULT_SEAT_AVATARS } from '@/src/types/pico';
import { DashboardSquadPrefs, getThemeForAvatar, SeatRole } from '@/src/utils/avatarStore';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import { LegalTabId } from '@/src/data/legalDocs';

const HERO_ART_URL = '/src/assets/images/hero_pico_tabletop_1796998460725.jpg';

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
  const [selectedTabSeat, setSelectedTabSeat] = useState<number>(0);

  const primaryAvatar = savedAvatars[0] || DEFAULT_SEAT_AVATARS[0];
  const inspectedRole = squadPrefs.seatRoles[selectedTabSeat] || 'off';
  const inspectedBase = savedAvatars[selectedTabSeat] || DEFAULT_SEAT_AVATARS[selectedTabSeat];
  const inspectedTheme = getThemeForAvatar(inspectedBase, selectedTabSeat);
  const inspectedDisplayAvatar: AvatarProfile =
    inspectedRole === 'bot'
      ? {
          name: `${inspectedTheme.name} Bot`,
          colorIndex: inspectedBase.colorIndex,
          shape: 'star',
          isBot: true,
        }
      : { ...inspectedBase, isBot: false };

  const activeCount = squadPrefs.seatRoles.filter((r) => r !== 'off').length;

  const toggleSeatCheckbox = (seat: number) => {
    if (seat === 0) return; // Primary player stays active
    soundEngine.play('click');
    const nextRoles = [...squadPrefs.seatRoles];
    nextRoles[seat] = nextRoles[seat] === 'off' ? 'human' : 'off';
    onUpdateSquadPrefs({ ...squadPrefs, seatRoles: nextRoles });
  };

  const setSeatRole = (seat: number, role: SeatRole) => {
    if (seat === 0) return;
    soundEngine.play('click');
    const nextRoles = [...squadPrefs.seatRoles];
    nextRoles[seat] = role;
    onUpdateSquadPrefs({ ...squadPrefs, seatRoles: nextRoles });
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF7F2] text-[#2B2825] flex flex-col overflow-x-hidden">
      {/* Clean Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <PicoBuddySvg seat={0} avatar={primaryAvatar} size={36} happy />
          <span className="font-display font-bold text-2xl tracking-tight whitespace-nowrap">
            Pico
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMusic}
            aria-label={musicOn ? 'Mute cozy music' : 'Play cozy music'}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              musicOn
                ? 'bg-[#E5F7EE] text-[#1E5E42] border border-[#6CC49E]'
                : 'bg-[#F1ECE3] text-[#6E685F] hover:text-[#2B2825]'
            }`}
          >
            <Music className="w-4 h-4" />
            <span className="hidden sm:inline">{musicOn ? 'Cozy Music On' : 'Music Off'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSfx}
            aria-label={sfxOn ? 'Mute sound effects' : 'Enable sound effects'}
            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
              sfxOn ? 'bg-[#E6F0FC] text-[#214E84]' : 'bg-[#F1ECE3] text-[#6E685F]'
            }`}
          >
            {sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Dashboard Workspace */}
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-4 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Primary Player Avatar Panel + Top Avatar Switcher Tabs + Available Checkboxes */}
        <section
          aria-label="Player squad dashboard"
          className="lg:col-span-7 bg-[#F9F6EE] border-2 border-[#2B2825] rounded-3xl p-5 sm:p-7 flex flex-col justify-between gap-5 shadow-sm"
        >


          {/* Top Avatar Tabs */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="font-display font-bold text-lg text-[#2B2825]">
                Your Couch Squad ({activeCount} active)
              </h2>
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onOpenAvatarStudio(selectedTabSeat);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FFFDF8] border-2 border-[#2B2825] hover:bg-[#F1ECE3] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Paintbrush className="w-3.5 h-3.5" />
                <span>Edit Avatar</span>
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 p-1.5 bg-[#EFE9DD] rounded-2xl">
              {[0, 1, 2, 3].map((seat) => {
                const role = squadPrefs.seatRoles[seat] || 'off';
                const base = savedAvatars[seat] || DEFAULT_SEAT_AVATARS[seat];
                const t = getThemeForAvatar(base, seat);
                const av: AvatarProfile =
                  role === 'bot'
                    ? { name: `${t.name} Bot`, colorIndex: base.colorIndex, shape: 'star', isBot: true }
                    : { ...base, isBot: false };
                const isSelected = selectedTabSeat === seat;

                return (
                  <button
                    key={seat}
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setSelectedTabSeat(seat);
                    }}
                    className={`py-2 px-2 rounded-xl flex flex-col items-center gap-1 transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFFDF8] border-2 border-[#2B2825] shadow-sm'
                        : 'bg-transparent border-2 border-transparent hover:bg-[#FFFDF8]/60'
                    }`}
                  >
                    <PicoBuddySvg
                      seat={seat}
                      avatar={av}
                      isBot={role === 'bot'}
                      happy={role !== 'off'}
                      size={36}
                    />
                    <span className="text-xs font-bold truncate max-w-full">
                      {seat === 0 ? `P1 · ${av.name}` : `P${seat + 1} · ${av.name}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Large Featured Avatar Stage */}
          <div
            className="rounded-3xl border-2 border-[#2B2825]/20 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 transition-colors duration-200"
            style={{
              backgroundColor: inspectedRole === 'off' ? '#EFE9DD' : inspectedTheme.soft,
            }}
          >
            <div className="w-32 h-32 rounded-3xl bg-[#FFFDF8] border-2 border-[#2B2825] flex items-center justify-center shrink-0 shadow-sm">
              <PicoBuddySvg
                seat={selectedTabSeat}
                avatar={inspectedDisplayAvatar}
                isBot={inspectedRole === 'bot'}
                happy={inspectedRole !== 'off'}
                size={96}
                className={inspectedRole !== 'off' ? 'animate-pico-bob' : 'opacity-50'}
              />
            </div>

            <div className="flex-1 flex flex-col items-center sm:items-start text-center sm:text-left gap-2">
              <span className="text-xs font-semibold text-[#6E685F]">
                {selectedTabSeat === 0
                  ? 'Primary Player (Used in Co-op & Online)'
                  : `Couch Seat ${selectedTabSeat + 1}`}
              </span>
              <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight">
                {inspectedDisplayAvatar.name}
              </h1>
              <p className="text-xs font-semibold text-[#6E685F]">
                {inspectedTheme.name} · {inspectedDisplayAvatar.shape.toUpperCase()}
                {selectedTabSeat === 0 || inspectedRole === 'human'
                  ? ` · ${inspectedTheme.keysLabel}`
                  : inspectedRole === 'bot'
                    ? ' · Star Bot AI'
                    : ' · Sitting Out'}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onOpenAvatarStudio(selectedTabSeat);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FFFDF8] border-2 border-[#2B2825] text-xs font-bold hover:bg-[#F1ECE3] transition cursor-pointer whitespace-nowrap"
                >
                  Customize Shape &amp; Color
                </button>
                {selectedTabSeat > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSeatRole(selectedTabSeat, inspectedRole === 'bot' ? 'human' : 'bot')
                    }
                    className={`px-3.5 py-2 rounded-xl border-2 border-[#2B2825] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      inspectedRole === 'bot' ? 'bg-[#F2C14E]' : 'bg-[#FFFDF8]'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>{inspectedRole === 'bot' ? 'Star Bot On' : 'Switch to Star Bot'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Available Players with Direct Checkboxes */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#6E685F]">
                Available Players (Checked seats join every Co-op game automatically)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[0, 1, 2, 3].map((seat) => {
                const role = squadPrefs.seatRoles[seat] || 'off';
                const isActive = role !== 'off';
                const base = savedAvatars[seat] || DEFAULT_SEAT_AVATARS[seat];
                const t = getThemeForAvatar(base, seat);
                const av: AvatarProfile =
                  role === 'bot'
                    ? { name: `${t.name} Bot`, colorIndex: base.colorIndex, shape: 'star', isBot: true }
                    : { ...base, isBot: false };

                return (
                  <div
                    key={seat}
                    style={{ backgroundColor: isActive ? t.soft : '#EFE9DD' }}
                    className={`rounded-2xl border-2 p-2.5 flex flex-col gap-2 transition ${
                      isActive ? 'border-[#2B2825]' : 'border-[#2B2825]/15 opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedTabSeat(seat)}
                        className="flex items-center gap-1.5 min-w-0 cursor-pointer"
                      >
                        <PicoBuddySvg seat={seat} avatar={av} isBot={role === 'bot'} size={28} happy={isActive} />
                        <span className="text-xs font-bold truncate">{av.name}</span>
                      </button>

                      <label
                        className="flex items-center cursor-pointer shrink-0"
                        aria-label={`Toggle player ${seat + 1} ${av.name}`}
                      >
                        <input
                          type="checkbox"
                          checked={isActive}
                          disabled={seat === 0}
                          onChange={() => toggleSeatCheckbox(seat)}
                          className="sr-only"
                        />
                        <span
                          className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition ${
                            isActive
                              ? 'bg-[#6CC49E] border-[#2B2825] text-[#2B2825]'
                              : 'bg-[#FFFDF8] border-[#2B2825]/35 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      </label>
                    </div>

                    {seat > 0 && isActive && (
                      <button
                        type="button"
                        onClick={() => setSeatRole(seat, role === 'bot' ? 'human' : 'bot')}
                        className={`w-full py-1 px-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                          role === 'bot'
                            ? 'bg-[#F2C14E] border-[#2B2825]'
                            : 'bg-[#FFFDF8]/90 border-[#2B2825]/20 text-[#6E685F]'
                        }`}
                      >
                        <Bot className="w-3 h-3" />
                        <span>{role === 'bot' ? 'Star Bot' : 'Human'}</span>
                      </button>
                    )}

                    {seat === 0 && (
                      <span className="text-[11px] font-semibold text-[#6E685F] text-center">
                        Primary · Always In
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Team Mode Bar */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs font-semibold text-[#6E685F]">Match Team Mode:</span>
              <div className="flex items-center gap-1 p-1 bg-[#EFE9DD] rounded-xl">
                <button
                  type="button"
                  onClick={() => onUpdateSquadPrefs({ ...squadPrefs, teamMode: 'ffa' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                    squadPrefs.teamMode === 'ffa' ? 'bg-[#FFFDF8] shadow-sm' : 'text-[#6E685F]'
                  }`}
                >
                  Free-For-All
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSquadPrefs({ ...squadPrefs, teamMode: 'teams' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                    squadPrefs.teamMode === 'teams' ? 'bg-[#FFFDF8] shadow-sm' : 'text-[#6E685F]'
                  }`}
                >
                  2v2 Teams
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Keybinds Panel + Play Mode Launchers (Co-op Library vs Online Room) */}
        <section className="lg:col-span-5 flex flex-col gap-4 justify-between">
          {/* Top-Right Keyboard Keybinds Panel with Input Mode Slider */}
          <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="font-display font-bold text-base text-[#2B2825]">Keyboard Keybinds</h2>
                <p className="text-xs text-[#6E685F]">
                  Color-coded movement &amp; action keys for each couch seat
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#EFE9DD] rounded-xl">
                <button
                  type="button"
                  onClick={() => onUpdateSquadPrefs({ ...squadPrefs, inputMode: 'keyboard' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition ${
                    squadPrefs.inputMode === 'keyboard' ? 'bg-[#FFFDF8] shadow-sm' : 'text-[#6E685F]'
                  }`}
                >
                  Keyboard
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSquadPrefs({ ...squadPrefs, inputMode: 'touch' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition ${
                    squadPrefs.inputMode === 'touch' ? 'bg-[#FFFDF8] shadow-sm' : 'text-[#6E685F]'
                  }`}
                >
                  Touch Sticks
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {/* P1 Coral */}
              <div className="px-3 py-2 rounded-xl bg-[#FCE8E6] border border-[#F28482] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PicoBuddySvg seat={0} avatar={savedAvatars[0] || DEFAULT_SEAT_AVATARS[0]} size={24} happy />
                  <div>
                    <div className="font-display font-bold text-xs text-[#9E3331]">P1 · Coral</div>
                    <div className="text-[10px] font-mono font-bold text-[#2B2825]">WASD + Q</div>
                  </div>
                </div>
                <div className="flex gap-0.5 font-mono text-[10px] font-bold">
                  {['W', 'A', 'S', 'D', 'Q'].map((k) => (
                    <span key={k} className="w-4 h-4 rounded bg-[#FFFDF8] border border-[#2B2825] flex items-center justify-center text-[9px]">
                      {k}
                    </span>
                  ))}
                </div>
              </div>

              {/* P2 Sky */}
              <div className="px-3 py-2 rounded-xl bg-[#E6F0FC] border border-[#6BA4E8] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PicoBuddySvg seat={1} avatar={savedAvatars[1] || DEFAULT_SEAT_AVATARS[1]} size={24} happy />
                  <div>
                    <div className="font-display font-bold text-xs text-[#214E84]">P2 · Sky</div>
                    <div className="text-[10px] font-mono font-bold text-[#2B2825]">TFGH + R</div>
                  </div>
                </div>
                <div className="flex gap-0.5 font-mono text-[10px] font-bold">
                  {['T', 'F', 'G', 'H', 'R'].map((k) => (
                    <span key={k} className="w-4 h-4 rounded bg-[#FFFDF8] border border-[#2B2825] flex items-center justify-center text-[9px]">
                      {k}
                    </span>
                  ))}
                </div>
              </div>

              {/* P3 Butter */}
              <div className="px-3 py-2 rounded-xl bg-[#FDF5DC] border border-[#F2C14E] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PicoBuddySvg seat={2} avatar={savedAvatars[2] || DEFAULT_SEAT_AVATARS[2]} size={24} happy />
                  <div>
                    <div className="font-display font-bold text-xs text-[#7D5708]">P3 · Butter</div>
                    <div className="text-[10px] font-mono font-bold text-[#2B2825]">IJKL + U</div>
                  </div>
                </div>
                <div className="flex gap-0.5 font-mono text-[10px] font-bold">
                  {['I', 'J', 'K', 'L', 'U'].map((k) => (
                    <span key={k} className="w-4 h-4 rounded bg-[#FFFDF8] border border-[#2B2825] flex items-center justify-center text-[9px]">
                      {k}
                    </span>
                  ))}
                </div>
              </div>

              {/* P4 Mint */}
              <div className="px-3 py-2 rounded-xl bg-[#E5F7EE] border border-[#6CC49E] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PicoBuddySvg seat={3} avatar={savedAvatars[3] || DEFAULT_SEAT_AVATARS[3]} size={24} happy />
                  <div>
                    <div className="font-display font-bold text-xs text-[#1E5E42]">P4 · Mint</div>
                    <div className="text-[10px] font-mono font-bold text-[#2B2825]">Arrows + R-Ctrl</div>
                  </div>
                </div>
                <div className="flex gap-0.5 font-mono text-[10px] font-bold">
                  {['←', '↑', '↓', '→', 'Ctrl'].map((k) => (
                    <span key={k} className="px-1 h-4 rounded bg-[#FFFDF8] border border-[#2B2825] flex items-center justify-center text-[8px]">
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border-2 border-[#2B2825] bg-[#F9F6EE] overflow-hidden flex-1 flex flex-col">
            <div className="h-44 sm:h-52 bg-[#F1ECE3] overflow-hidden">
              <img
                src={HERO_ART_URL}
                alt="Pastel tabletop game pieces arranged beside a wooden die and pawn"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 flex-1 flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-display font-bold text-2xl sm:text-3xl leading-tight text-balance">
                  Pick how you want to play.
                </h2>
                <p className="text-sm text-[#6E685F] mt-1.5 leading-relaxed">
                  Launch local couch games instantly with your checked squad, or open an online room for up to 7 players.
                </p>
              </div>

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  data-start="true"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.play('click');
                    onOpenCoopLibrary();
                  }}
                  className="w-full min-h-[58px] px-6 py-4 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-lg text-[#2B2825] hover:brightness-95 active:scale-[0.99] transition flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Gamepad2 className="w-5 h-5" />
                    <span>Co-op Game Library</span>
                  </span>
                  <span className="text-xs font-sans font-bold opacity-80">
                    {activeCount} {activeCount === 1 ? 'Player' : 'Players'} Ready
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.play('click');
                    onOpenOnlineRoom();
                  }}
                  className="w-full min-h-[58px] px-6 py-4 rounded-2xl bg-[#F2C14E] border-2 border-[#2B2825] font-display font-bold text-lg text-[#2B2825] hover:brightness-95 active:scale-[0.99] transition flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Globe className="w-5 h-5" />
                    <span>{onlineRoomCode ? `Online Room (${onlineRoomCode})` : 'Online Room'}</span>
                  </span>
                  <span className="text-xs font-sans font-bold opacity-80 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>Up to 7</span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-8 pb-5 pt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E685F]">
        <span>Pico · Cozy Couch &amp; Online Party Games</span>
        <nav aria-label="Legal documentation" className="flex items-center gap-4 flex-wrap">
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onOpenLegalDocs?.('toc');
            }}
            className="hover:text-[#2B2825] underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            Terms of Use (TOC)
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onOpenLegalDocs?.('eula');
            }}
            className="hover:text-[#2B2825] underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            EULA
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onOpenLegalDocs?.('privacy');
            }}
            className="hover:text-[#2B2825] underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            Privacy &amp; Fair Play
          </button>
        </nav>
      </footer>
    </div>
  );
};

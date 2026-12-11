import React, { useEffect, useState } from 'react';
import { Bot, Check, Paintbrush, Play, X } from 'lucide-react';
import {
  AvatarProfile,
  DEFAULT_SEAT_AVATARS,
  GameCatalogItem,
  MatchSeatConfig,
  MatchSetupConfig,
} from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';
import { GameEmblemSvg, PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';

interface MatchSetupModalProps {
  game: GameCatalogItem | null;
  savedAvatars: AvatarProfile[];
  onOpenAvatarEditor: () => void;
  onClose: () => void;
  onStart: (config: MatchSetupConfig) => void;
}

type SeatMode = 'off' | 'human' | 'bot';

function buildInitialSeatModes(game: GameCatalogItem): SeatMode[] {
  const defaultHumans = game.supportedPlayerCounts.includes(2)
    ? 2
    : game.supportedPlayerCounts[0];
  return [0, 1, 2, 3].map((idx) => {
    if (idx >= game.maxPlayers) return 'off';
    return idx < defaultHumans ? 'human' : 'off';
  });
}

export const MatchSetupModal: React.FC<MatchSetupModalProps> = ({
  game,
  savedAvatars,
  onOpenAvatarEditor,
  onClose,
  onStart,
}) => {
  const [seatModes, setSeatModes] = useState<SeatMode[]>(() =>
    game ? buildInitialSeatModes(game) : ['human', 'human', 'off', 'off'],
  );
  const [teamMode, setTeamMode] = useState<'ffa' | 'teams'>(
    game?.id === 'hockey' ? 'teams' : 'ffa',
  );
  const [inputMode, setInputMode] = useState<'touch' | 'keyboard'>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      return 'touch';
    }
    return 'keyboard';
  });

  useEffect(() => {
    if (!game) return;
    setSeatModes(buildInitialSeatModes(game));
    setTeamMode(game.id === 'hockey' ? 'teams' : 'ffa');
  }, [game]);

  if (!game) return null;

  const needsOpponent = game.id !== 'wordy' && game.id !== 'memory' && game.id !== 'flappy';
  const maxSeats = Math.min(4, game.maxPlayers);

  const toggleSeatCheckbox = (seat: number) => {
    soundEngine.play('click');
    setSeatModes((prev) => {
      const next = [...prev];
      const current = next[seat];
      if (current === 'off') {
        next[seat] = 'human';
      } else {
        // Must keep at least 1 human seat overall
        const otherHumans = next.filter((m, idx) => idx !== seat && m === 'human').length;
        if (otherHumans === 0 && current === 'human') return prev;
        next[seat] = 'off';
      }

      // If single human remains in a game requiring >=2 opponents and bots are allowed, auto-feature a bot
      const totalActive = next.slice(0, maxSeats).filter((m) => m !== 'off').length;
      if (needsOpponent && totalActive < 2 && game.supportsBots) {
        const botTarget = next.findIndex((m, idx) => idx < maxSeats && idx !== seat && m === 'off');
        if (botTarget >= 0) next[botTarget] = 'bot';
      }

      // Air Hockey supports 2 or 4 active players nicely
      if (game.id === 'hockey') {
        const activeCount = next.slice(0, maxSeats).filter((m) => m !== 'off').length;
        if (activeCount === 4) setTeamMode('teams');
      }
      return next;
    });
  };

  const toggleSeatBot = (seat: number) => {
    if (!game.supportsBots || seat === 0) return;
    soundEngine.play('click');
    setSeatModes((prev) => {
      const next = [...prev];
      if (next[seat] === 'bot') {
        next[seat] = 'human';
      } else {
        next[seat] = 'bot';
      }
      return next;
    });
  };

  const seatConfigs: MatchSeatConfig[] = [];
  for (let i = 0; i < maxSeats; i++) {
    const mode = seatModes[i] || 'off';
    const baseAvatar = savedAvatars[i] || DEFAULT_SEAT_AVATARS[i];
    const theme = getThemeForAvatar(baseAvatar, i);
    const avatar: AvatarProfile =
      mode === 'bot'
        ? {
            name: `${theme.name} Bot`,
            colorIndex: baseAvatar.colorIndex,
            shape: 'star',
            isBot: true,
          }
        : { ...baseAvatar, isBot: false };

    seatConfigs.push({
      seat: i,
      active: mode !== 'off',
      isBot: mode === 'bot',
      avatar,
    });
  }

  const activeSeats = seatConfigs.filter((s) => s.active);
  const humanSeats = activeSeats.filter((s) => !s.isBot);
  const botSeats = activeSeats.filter((s) => s.isBot);
  const canStart = activeSeats.length >= (needsOpponent ? 2 : 1) && humanSeats.length >= 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Set up ${game.title}`}
      className="fixed inset-0 z-50 bg-[#2B2825]/40 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col gap-4 animate-pico-pop max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div
              className="w-14 h-14 rounded-2xl border-2 border-[#2B2825] flex items-center justify-center shrink-0"
              style={{ backgroundColor: game.surfaceTint }}
            >
              <GameEmblemSvg gameId={game.id} size={42} />
            </div>
            <div>
              <h2 className="font-display font-bold text-2xl leading-tight">{game.title}</h2>
              <p className="text-xs text-[#6E685F] mt-0.5">{game.tagline}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onOpenAvatarEditor();
              }}
              className="px-2.5 h-9 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] border border-[#2B2825]/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span>Edit Avatars</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cancel game setup"
              className="w-9 h-9 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Lobby Avatar Series with Direct Checkboxes & Inline Bot Toggles */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6E685F]">
            <span>Lobby Players ({activeSeats.length}/{maxSeats})</span>
            <span>Check players or add Star Bots</span>
          </div>

          <div
            className={`grid gap-2.5 ${
              maxSeats === 1 ? 'grid-cols-1' : maxSeats === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {seatConfigs.map((seatCfg) => {
              const theme = getThemeForAvatar(seatCfg.avatar, seatCfg.seat);
              const isOff = !seatCfg.active;
              return (
                <div
                  key={seatCfg.seat}
                  className={`relative rounded-2xl border-2 p-2.5 flex flex-col items-center gap-1.5 transition ${
                    isOff
                      ? 'bg-[#F1ECE3]/70 border-[#2B2825]/15 opacity-55'
                      : 'border-[#2B2825] shadow-sm'
                  }`}
                  style={{
                    backgroundColor: isOff ? undefined : theme.soft,
                  }}
                >
                  {/* Direct Checkbox on top-right */}
                  {maxSeats > 1 && (
                    <label
                      className="absolute top-2 right-2 flex items-center cursor-pointer"
                      aria-label={`Include ${seatCfg.avatar.name}`}
                    >
                      <input
                        type="checkbox"
                        checked={seatCfg.active}
                        onChange={() => toggleSeatCheckbox(seatCfg.seat)}
                        className="sr-only peer"
                      />
                      <span
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition ${
                          seatCfg.active
                            ? 'bg-[#6CC49E] border-[#2B2825] text-[#2B2825]'
                            : 'bg-[#FFFDF8] border-[#2B2825]/40 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    </label>
                  )}

                  <button
                    type="button"
                    onClick={() => maxSeats > 1 && toggleSeatCheckbox(seatCfg.seat)}
                    className="pt-1 flex flex-col items-center gap-1 cursor-pointer"
                  >
                    <PicoBuddySvg
                      seat={seatCfg.seat}
                      avatar={seatCfg.avatar}
                      isBot={seatCfg.isBot}
                      happy={seatCfg.active}
                      size={58}
                    />
                    <span className="font-display font-bold text-sm leading-tight text-[#2B2825] truncate max-w-[96px]">
                      {seatCfg.avatar.name}
                    </span>
                  </button>

                  {game.supportsBots && seatCfg.seat > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleSeatBot(seatCfg.seat)}
                      className={`w-full py-1 px-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                        seatCfg.isBot
                          ? 'bg-[#F2C14E] border-[#2B2825] text-[#2B2825]'
                          : 'bg-[#FFFDF8]/90 border-[#2B2825]/20 text-[#6E685F] hover:text-[#2B2825]'
                      }`}
                    >
                      <Bot className="w-3 h-3" />
                      <span>{seatCfg.isBot ? 'Star Bot' : 'Make Bot'}</span>
                    </button>
                  )}

                  {seatCfg.seat === 0 && (
                    <span className="text-[11px] font-semibold text-[#6E685F]">
                      {game.hasControlModeToggle && inputMode === 'keyboard'
                        ? theme.keysLabel
                        : 'Player 1'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Teaming (when 4 active seats) */}
        {game.supportsTeams && activeSeats.length === 4 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#6E685F]">Teaming</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1ECE3] rounded-xl">
              <button
                type="button"
                onClick={() => setTeamMode('ffa')}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  teamMode === 'ffa' ? 'bg-[#FFFDF8] text-[#2B2825] shadow-sm' : 'text-[#6E685F]'
                }`}
              >
                Free-For-All
              </button>
              <button
                type="button"
                onClick={() => setTeamMode('teams')}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  teamMode === 'teams' ? 'bg-[#FFFDF8] text-[#2B2825] shadow-sm' : 'text-[#6E685F]'
                }`}
              >
                2v2 Teams
              </button>
            </div>
          </div>
        )}

        {/* Controls Mode (Hide touch joysticks in Keyboard mode) */}
        {game.hasControlModeToggle && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#6E685F]">Controls Display</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1ECE3] rounded-xl">
              <button
                type="button"
                onClick={() => setInputMode('touch')}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  inputMode === 'touch' ? 'bg-[#FFFDF8] text-[#2B2825] shadow-sm' : 'text-[#6E685F]'
                }`}
              >
                Touch Sticks
              </button>
              <button
                type="button"
                onClick={() => setInputMode('keyboard')}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  inputMode === 'keyboard'
                    ? 'bg-[#FFFDF8] text-[#2B2825] shadow-sm'
                    : 'text-[#6E685F]'
                }`}
              >
                Keyboard Only
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          data-start="true"
          disabled={!canStart}
          onClick={() => {
            soundEngine.play('click');
            // Compact active seats cleanly into 0..N-1 order while keeping seat avatars
            const orderedActive = seatConfigs.filter((s) => s.active);
            const compacted: MatchSeatConfig[] = [
              ...orderedActive.filter((s) => !s.isBot),
              ...orderedActive.filter((s) => s.isBot),
            ].map((s, newIdx) => ({
              ...s,
              seat: newIdx,
            }));

            onStart({
              humanCount: humanSeats.length,
              botCount: botSeats.length,
              teamMode: activeSeats.length === 4 ? teamMode : 'ffa',
              inputMode,
              seats: compacted,
            });
          }}
          className="w-full py-3.5 px-5 rounded-2xl bg-[#6CC49E] disabled:opacity-50 border-2 border-[#2B2825] font-display font-bold text-base text-[#2B2825] hover:brightness-95 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{canStart ? 'Start Match' : 'Select at least 2 players'}</span>
        </button>
      </div>
    </div>
  );
};

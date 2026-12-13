import React, { useMemo, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import {
  AvatarProfile,
  DEFAULT_SEAT_AVATARS,
  DeviceCategory,
  GAMES_CATALOG,
  GameCatalogItem,
  GameMatchConfig,
  GenreCategory,
  PlayerCountCategory,
  SkillLevel,
} from '@/src/types/pico';
import { DashboardSquadPrefs, getThemeForAvatar } from '@/src/utils/avatarStore';
import { GameEmblemSvg, PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { GameInfoConfigModal } from '@/src/components/GameInfoConfigModal';
import { soundEngine } from '@/src/audio/soundEngine';

interface CoopLibraryViewProps {
  savedAvatars: AvatarProfile[];
  squadPrefs: DashboardSquadPrefs;
  onBack: () => void;
  onLaunchGame: (game: GameCatalogItem, config?: GameMatchConfig) => void;
}

export const CoopLibraryView: React.FC<CoopLibraryViewProps> = ({
  savedAvatars,
  squadPrefs,
  onBack,
  onLaunchGame,
}) => {
  const [playerFilter, setPlayerFilter] = useState<PlayerCountCategory>('all');
  const [genreFilter, setGenreFilter] = useState<GenreCategory>('all');
  const [deviceFilter, setDeviceFilter] = useState<DeviceCategory>('all');
  const [skillFilter, setSkillFilter] = useState<SkillLevel>('all');
  const [inspectingGame, setInspectingGame] = useState<GameCatalogItem | null>(null);

  const coopGames = useMemo(() => GAMES_CATALOG.filter((g) => !g.onlineOnly), []);

  const filteredGames = useMemo(() => {
    return coopGames.filter((g) => {
      if (playerFilter !== 'all' && !g.playerCategory.includes(playerFilter)) return false;
      if (genreFilter !== 'all' && g.genre !== genreFilter) return false;
      if (deviceFilter !== 'all' && !g.devices.includes(deviceFilter)) return false;
      if (skillFilter !== 'all' && g.skill !== skillFilter) return false;
      return true;
    });
  }, [coopGames, deviceFilter, genreFilter, playerFilter, skillFilter]);

  const activeMembers = useMemo(() => {
    return [0, 1, 2, 3]
      .filter((seat) => squadPrefs.seatRoles[seat] !== 'off')
      .map((seat) => {
        const role = squadPrefs.seatRoles[seat];
        const base = savedAvatars[seat] || DEFAULT_SEAT_AVATARS[seat];
        const theme = getThemeForAvatar(base, seat);
        const av: AvatarProfile =
          role === 'bot'
            ? { name: `${theme.name} Bot`, colorIndex: base.colorIndex, shape: 'star', isBot: true }
            : { ...base, isBot: false };
        return { seat, role, av, theme };
      });
  }, [savedAvatars, squadPrefs.seatRoles]);

  return (
    <div className="min-h-screen w-full bg-[#FAF7F2] text-[#2B2825] flex flex-col overflow-x-hidden">
      {/* Header + Squad Summary Strip */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-5 pb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onBack();
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </button>
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl leading-tight">
              Co-op Library
            </h1>
            <p className="text-xs text-[#6E685F]">
              Tap any game card to view rules, choose modes, and play with your squad
            </p>
          </div>
        </div>

        {/* Squad Preview Strip */}
        <div className="flex items-center gap-2 flex-wrap">
          {activeMembers.map((m) => (
            <div
              key={m.seat}
              style={{ backgroundColor: m.theme.soft }}
              className="px-2.5 py-1.5 rounded-xl border border-[#2B2825]/25 flex items-center gap-1.5"
            >
              <PicoBuddySvg seat={m.seat} avatar={m.av} isBot={m.role === 'bot'} size={24} happy />
              <span className="text-xs font-bold">{m.av.name}</span>
            </div>
          ))}
        </div>
      </header>

      {/* Filters + Cards Grid */}
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-8 pb-16 pt-2 flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#F1ECE3] rounded-xl overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All Levels' },
                { id: 'kids', label: 'Little Kids' },
                { id: 'casual', label: 'Casual' },
                { id: 'gamer', label: 'Pro / Gamers' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSkillFilter(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  skillFilter === item.id ? 'bg-[#FFFDF8] text-[#2B2825] shadow-sm' : 'text-[#6E685F]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F1ECE3] rounded-xl overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Any Players' },
                { id: 'solo', label: 'Solo' },
                { id: '2p', label: '2 Players' },
                { id: '2-4p', label: '2–4 Players' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPlayerFilter(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  playerFilter === item.id ? 'bg-[#FFFDF8] text-[#2B2825] shadow-sm' : 'text-[#6E685F]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by genre"
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value as GenreCategory)}
            className="px-3 py-2 rounded-xl bg-[#F1ECE3] text-xs font-semibold text-[#2B2825] cursor-pointer focus:outline-none"
          >
            <option value="all">All Genres</option>
            <option value="board">Board &amp; Classic</option>
            <option value="word">Word &amp; Puzzle</option>
            <option value="party">Party Reflex</option>
            <option value="action">Action &amp; Duel</option>
          </select>

          <select
            aria-label="Filter by controls or device"
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value as DeviceCategory)}
            className="px-3 py-2 rounded-xl bg-[#F1ECE3] text-xs font-semibold text-[#2B2825] cursor-pointer focus:outline-none"
          >
            <option value="all">All Controls</option>
            <option value="touch">Tap &amp; Mouse</option>
            <option value="joystick">One-Finger Stick</option>
            <option value="keyboard">Keyboard</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-9 pt-5">
          {filteredGames.map((game) => (
            <button
              key={game.id}
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.play('click');
                setInspectingGame(game);
              }}
              style={{ backgroundColor: game.surfaceTint }}
              className="group relative text-left rounded-3xl border-2 border-[#2B2825]/18 hover:border-[#2B2825] px-5 pt-4 pb-4 flex flex-col justify-between gap-3 transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer min-h-[140px]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-4">
                  <div className="-mt-10 w-[76px] h-[76px] rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] shadow-sm flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                    <GameEmblemSvg gameId={game.id} size={58} />
                  </div>
                  <div className="pt-0.5">
                    <h2 className="font-display font-bold text-xl text-[#2B2825] leading-tight">
                      {game.title}
                    </h2>
                    <p className="text-xs text-[#6E685F] leading-snug mt-1 line-clamp-2">
                      {game.tagline}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-[#6E685F] whitespace-nowrap shrink-0 pt-0.5">
                  {game.skillLabel}
                </span>
              </div>

              <div className="pt-2.5 border-t border-[#2B2825]/10 text-[11px] font-semibold text-[#2B2825]/80 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 flex-wrap">
                  <span>{game.playerLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{game.genreLabel}</span>
                </span>
                <span className="flex items-center gap-1 text-[#1E5E42] font-bold shrink-0">
                  <Play className="w-3 h-3 fill-current" />
                  <span>Info &amp; Play</span>
                </span>
              </div>
            </button>
          ))}
        </div>
      </main>

      <GameInfoConfigModal
        game={inspectingGame}
        mode="coop"
        playerCount={activeMembers.length}
        initialConfig={{ teamMode: squadPrefs.teamMode }}
        onClose={() => setInspectingGame(null)}
        onStart={(config) => {
          const target = inspectingGame;
          setInspectingGame(null);
          if (target) onLaunchGame(target, config);
        }}
      />
    </div>
  );
};

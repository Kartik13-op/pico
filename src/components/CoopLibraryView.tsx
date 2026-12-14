import React, { useMemo, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { EmptyState } from '@astryxdesign/core/EmptyState';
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
            ? {
                name: `${theme.name} Bot`,
                colorIndex: base.colorIndex,
                shape: 'star',
                isBot: true,
              }
            : { ...base, isBot: false };
        return { seat, role, av, theme };
      });
  }, [savedAvatars, squadPrefs.seatRoles]);

  return (
    <div className="min-h-screen w-full bg-white text-[#14171A] flex flex-col overflow-x-hidden">
      {/* Crisp Console Header */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onBack();
            }}
            className="console-btn console-btn-ghost h-10 px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </button>
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight leading-none">
              Offline Splitscreen
            </h1>
            <p className="text-xs text-[#5C6570] mt-1">
              {filteredGames.length} games · Select any tile to configure rules and start
            </p>
          </div>
        </div>

        {/* Clean Unboxed Active Squad Strip */}
        <div className="flex items-center gap-4">
          {activeMembers.map((m) => (
            <div key={m.seat} className="flex items-center gap-2">
              <PicoBuddySvg
                seat={m.seat}
                avatar={m.av}
                isBot={m.role === 'bot'}
                size={28}
                happy
              />
              <span className="text-xs font-semibold text-[#14171A]">
                {m.av.name}
              </span>
            </div>
          ))}
        </div>
      </header>

      {/* Filters + Minimal Console Tile Grid */}
      <main className="w-full max-w-6xl mx-auto px-5 sm:px-8 pb-16 pt-5 flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label="Filter by difficulty level"
            size="sm"
            value={skillFilter}
            onChange={(val) => {
              soundEngine.play('click');
              setSkillFilter(val as SkillLevel);
            }}
          >
            <SegmentedControlItem value="all" label="All Levels" />
            <SegmentedControlItem value="kids" label="Little Kids" />
            <SegmentedControlItem value="casual" label="Casual" />
            <SegmentedControlItem value="gamer" label="Gamers" />
          </SegmentedControl>

          <SegmentedControl
            label="Filter by player count"
            size="sm"
            value={playerFilter}
            onChange={(val) => {
              soundEngine.play('click');
              setPlayerFilter(val as PlayerCountCategory);
            }}
          >
            <SegmentedControlItem value="all" label="Any Players" />
            <SegmentedControlItem value="solo" label="Solo" />
            <SegmentedControlItem value="2p" label="2P" />
            <SegmentedControlItem value="2-4p" label="2–4P" />
          </SegmentedControl>

          <div className="flex items-center gap-2 ml-auto">
            <select
              aria-label="Filter by genre"
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value as GenreCategory)}
              className="h-9 px-3 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] text-xs font-semibold text-[#14171A] cursor-pointer focus:outline-none focus:border-[#14171A]"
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
              className="h-9 px-3 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] text-xs font-semibold text-[#14171A] cursor-pointer focus:outline-none focus:border-[#14171A]"
            >
              <option value="all">All Controls</option>
              <option value="touch">Tap &amp; Mouse</option>
              <option value="joystick">One-Finger Stick</option>
              <option value="keyboard">Keyboard</option>
            </select>
          </div>
        </div>

        {filteredGames.length === 0 ? (
          <div className="py-12">
            <EmptyState
              title="No matching games"
              description="Try clearing one of your filters to browse all local couch games."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredGames.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.play('click');
                  setInspectingGame(game);
                }}
                className="console-tile group text-left rounded-2xl bg-white border border-[#E4E7EC] hover:border-[#CBD2DC] p-4 flex flex-col justify-between gap-3.5 cursor-pointer"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    style={{ backgroundColor: game.surfaceTint }}
                    className="w-14 h-14 rounded-2xl border border-[#E4E7EC]/80 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105"
                  >
                    <GameEmblemSvg gameId={game.id} size={42} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display font-bold text-lg text-[#14171A] leading-tight truncate">
                        {game.title}
                      </h2>
                      <span className="text-[11px] font-medium text-[#5C6570] shrink-0">
                        {game.skillLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C6570] leading-snug mt-1 line-clamp-2">
                      {game.tagline}
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#F0F2F5] text-xs font-medium text-[#5C6570] flex items-center justify-between gap-2">
                  <span>
                    {game.playerLabel} · {game.genreLabel}
                  </span>
                  <span className="flex items-center gap-1 text-[#1E8E5A] font-bold opacity-85 group-hover:opacity-100 transition-opacity shrink-0">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play</span>
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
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

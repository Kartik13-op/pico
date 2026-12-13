import React, { useEffect, useState } from 'react';
import { Bot, Gamepad2, Info, Play, Sparkles, Users, X } from 'lucide-react';
import {
  DotsGridSize,
  GameCatalogItem,
  GameMatchConfig,
  MemoryDifficulty,
  SubHuntGridSize,
} from '@/src/types/pico';
import { GameEmblemSvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';

interface GameInfoConfigModalProps {
  game: GameCatalogItem | null;
  mode: 'coop' | 'online';
  initialConfig?: GameMatchConfig;
  playerCount?: number;
  initialFillBots?: boolean;
  onClose: () => void;
  onStart: (config: GameMatchConfig, fillBots?: boolean) => void;
}

export const GameInfoConfigModal: React.FC<GameInfoConfigModalProps> = ({
  game,
  mode,
  initialConfig,
  playerCount = 2,
  initialFillBots = false,
  onClose,
  onStart,
}) => {
  const [memoryDifficulty, setMemoryDifficulty] = useState<MemoryDifficulty>(
    initialConfig?.memoryDifficulty || 'medium',
  );
  const [subHuntGridSize, setSubHuntGridSize] = useState<SubHuntGridSize>(
    initialConfig?.subHuntGridSize || 8,
  );
  const [dotsGridSize, setDotsGridSize] = useState<DotsGridSize>(
    initialConfig?.dotsGridSize || 4,
  );
  const [teamMode, setTeamMode] = useState<'ffa' | 'teams'>(
    initialConfig?.teamMode || 'ffa',
  );
  const [fillBots, setFillBots] = useState<boolean>(initialFillBots);

  useEffect(() => {
    if (!game) return;
    setMemoryDifficulty(initialConfig?.memoryDifficulty || 'medium');
    setSubHuntGridSize(initialConfig?.subHuntGridSize || 8);
    setDotsGridSize(initialConfig?.dotsGridSize || 4);
    setTeamMode(initialConfig?.teamMode || 'ffa');
    setFillBots(initialFillBots);
  }, [game, initialConfig, initialFillBots]);

  if (!game) return null;

  const gameOnlineMax = game.onlineMaxPlayers ?? game.maxPlayers;

  const handleConfirmStart = () => {
    soundEngine.play('pop');
    const cfg: GameMatchConfig = {};
    if (game.id === 'memory') cfg.memoryDifficulty = memoryDifficulty;
    if (game.id === 'subhunt') cfg.subHuntGridSize = subHuntGridSize;
    if (game.id === 'dots') cfg.dotsGridSize = dotsGridSize;
    if (game.supportsTeams && mode === 'coop') cfg.teamMode = teamMode;
    onStart(cfg, fillBots);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${game.title} details and options`}
      className="fixed inset-0 z-50 bg-[#2B2825]/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg max-h-[90dvh] bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl shadow-xl flex flex-col overflow-hidden animate-pico-pop">
        {/* Colored Header */}
        <div
          style={{ backgroundColor: game.surfaceTint }}
          className="px-6 py-5 border-b-2 border-[#2B2825]/15 flex items-start justify-between gap-4"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-[72px] h-[72px] rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] shadow-sm flex items-center justify-center shrink-0">
              <GameEmblemSvg gameId={game.id} size={56} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-bold text-2xl text-[#2B2825] leading-tight">
                  {game.title}
                </h2>
                {game.onlineOnly && (
                  <span className="px-2 py-0.5 rounded-md bg-[#B392E8]/35 border border-[#2B2825]/25 text-[10px] font-bold">
                    Online Exclusive
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-[#4C4740] mt-1 leading-snug">
                {game.tagline}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onClose();
            }}
            aria-label="Close game info"
            className="w-9 h-9 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 flex items-center justify-center cursor-pointer shrink-0 hover:bg-[#F1ECE3]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
          {/* Quick Specs */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-[#FFFDF8] border border-[#2B2825]/15 rounded-2xl p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#6E685F]">Players</div>
              <div className="text-xs font-display font-bold mt-0.5">{game.playerLabel}</div>
            </div>
            <div className="bg-[#FFFDF8] border border-[#2B2825]/15 rounded-2xl p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#6E685F]">Style</div>
              <div className="text-xs font-display font-bold mt-0.5">{game.genreLabel}</div>
            </div>
            <div className="bg-[#FFFDF8] border border-[#2B2825]/15 rounded-2xl p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#6E685F]">Level</div>
              <div className="text-xs font-display font-bold mt-0.5">{game.skillLabel}</div>
            </div>
          </div>

          {/* How to Play */}
          <div className="bg-[#FFFDF8] border-2 border-[#2B2825]/15 rounded-2xl p-4 flex flex-col gap-2">
            <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#1E5E42]" />
              <span>How to Play</span>
            </h3>
            <ul className="flex flex-col gap-1.5 text-xs text-[#4C4740] leading-relaxed">
              {game.howToPlay.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-[#E5F7EE] border border-[#2B2825]/25 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Controls Hint */}
          <div className="bg-[#F9F6EE] border border-[#2B2825]/15 rounded-2xl px-4 py-3 flex items-start gap-2.5">
            <Gamepad2 className="w-4 h-4 text-[#2B2825] shrink-0 mt-0.5" />
            <div>
              <div className="text-[11px] font-bold text-[#2B2825]">Controls</div>
              <p className="text-xs text-[#6E685F] leading-snug mt-0.5">{game.controlsHint}</p>
            </div>
          </div>

          {/* Per-Game Difficulty & Grid Modes */}
          {game.id === 'memory' && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#7D5708]" />
                <span>Difficulty &amp; Card Count</span>
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'easy', title: 'Easy', sub: '12 Cards · 4×3' },
                    { id: 'medium', title: 'Medium', sub: '16 Cards · 4×4' },
                    { id: 'hard', title: 'Hard', sub: '24 Cards · 6×4' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setMemoryDifficulty(opt.id);
                    }}
                    className={`p-3 rounded-2xl border-2 text-center transition cursor-pointer ${
                      memoryDifficulty === opt.id
                        ? 'bg-[#FDF5DC] border-[#2B2825] shadow-xs'
                        : 'bg-[#FFFDF8] border-[#2B2825]/15 hover:border-[#2B2825]/45'
                    }`}
                  >
                    <div className="font-display font-bold text-sm">{opt.title}</div>
                    <div className="text-[11px] font-semibold text-[#6E685F] mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {game.id === 'subhunt' && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#214E84]" />
                <span>Ocean Grid Size</span>
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 6, title: '6×6 Quick', sub: 'Fast battles' },
                    { id: 8, title: '8×8 Classic', sub: 'Balanced sea' },
                    { id: 10, title: '10×10 Deep', sub: 'Wide ocean' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setSubHuntGridSize(opt.id);
                    }}
                    className={`p-3 rounded-2xl border-2 text-center transition cursor-pointer ${
                      subHuntGridSize === opt.id
                        ? 'bg-[#E6F0FC] border-[#2B2825] shadow-xs'
                        : 'bg-[#FFFDF8] border-[#2B2825]/15 hover:border-[#2B2825]/45'
                    }`}
                  >
                    <div className="font-display font-bold text-sm">{opt.title}</div>
                    <div className="text-[11px] font-semibold text-[#6E685F] mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {game.id === 'dots' && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#1E5E42]" />
                <span>Board Grid Size</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 4, title: '4×4 Quick', sub: '16 Cozy Boxes' },
                    { id: 5, title: '5×5 Classic', sub: '25 Cozy Boxes' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setDotsGridSize(opt.id);
                    }}
                    className={`p-3 rounded-2xl border-2 text-center transition cursor-pointer ${
                      dotsGridSize === opt.id
                        ? 'bg-[#E5F7EE] border-[#2B2825] shadow-xs'
                        : 'bg-[#FFFDF8] border-[#2B2825]/15 hover:border-[#2B2825]/45'
                    }`}
                  >
                    <div className="font-display font-bold text-sm">{opt.title}</div>
                    <div className="text-[11px] font-semibold text-[#6E685F] mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {game.supportsTeams && mode === 'coop' && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Match Mode (4P Active)</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTeamMode('ffa')}
                  className={`py-2.5 px-3 rounded-xl border-2 text-xs font-bold cursor-pointer ${
                    teamMode === 'ffa'
                      ? 'bg-[#FDF5DC] border-[#2B2825]'
                      : 'bg-[#FFFDF8] border-[#2B2825]/15 text-[#6E685F]'
                  }`}
                >
                  Free For All
                </button>
                <button
                  type="button"
                  onClick={() => setTeamMode('teams')}
                  className={`py-2.5 px-3 rounded-xl border-2 text-xs font-bold cursor-pointer ${
                    teamMode === 'teams'
                      ? 'bg-[#E5F7EE] border-[#2B2825]'
                      : 'bg-[#FFFDF8] border-[#2B2825]/15 text-[#6E685F]'
                  }`}
                >
                  2v2 Teams (Coral+Sky vs Butter+Mint)
                </button>
              </div>
            </div>
          )}

          {mode === 'online' && game.supportsBots && playerCount < gameOnlineMax && (
            <label className="bg-[#FFFDF8] border border-[#2B2825]/20 rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={fillBots}
                onChange={(e) => setFillBots(e.target.checked)}
                className="w-4 h-4 accent-[#6CC49E]"
              />
              <Bot className="w-4 h-4" />
              <span>Add Star Bot if needed for quick opponent</span>
            </label>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-6 py-4 bg-[#F9F6EE] border-t border-[#2B2825]/15 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onClose();
            }}
            className="px-5 py-3 rounded-2xl bg-[#F1ECE3] hover:bg-[#E7E0D3] font-display font-bold text-sm cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            onClick={handleConfirmStart}
            className="flex-1 min-h-[48px] py-3 px-6 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base text-[#2B2825] hover:brightness-95 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {mode === 'online' && playerCount > gameOnlineMax
                ? `Continue (${gameOnlineMax}P Cutoff)`
                : `Start ${game.title}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Bot, Gamepad2, Info, Play, Sparkles, Users } from 'lucide-react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import {
  Layout,
  LayoutContent,
  LayoutFooter,
} from '@astryxdesign/core/Layout';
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
    <Dialog
      isOpen={Boolean(game)}
      onOpenChange={(open) => {
        if (!open) {
          soundEngine.play('click');
          onClose();
        }
      }}
      width={540}
      maxHeight="88dvh"
    >
      <Layout
        header={
          <DialogHeader
            startContent={
              <div
                style={{ backgroundColor: game.surfaceTint }}
                className="w-12 h-12 rounded-2xl border border-[#E4E7EC] flex items-center justify-center shrink-0"
              >
                <GameEmblemSvg gameId={game.id} size={36} />
              </div>
            }
            title={game.title}
            subtitle={`${game.playerLabel} · ${game.genreLabel} · ${game.skillLabel}${game.onlineOnly ? ' · Online Exclusive' : ''}`}
            onOpenChange={(open) => {
              if (!open) {
                soundEngine.play('click');
                onClose();
              }
            }}
            hasDivider
          />
        }
        content={
          <LayoutContent>
            <div className="flex flex-col gap-5 py-1">
              <p className="text-sm text-[#374151] leading-relaxed">
                {game.tagline}
              </p>

              {/* How to Play */}
              <div className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-2xl p-4 flex flex-col gap-2.5">
                <h3 className="font-display font-bold text-sm text-[#14171A] flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-[#29B377]" />
                  <span>How to Play</span>
                </h3>
                <ol className="flex flex-col gap-2 text-xs text-[#374151] leading-relaxed">
                  {game.howToPlay.map((step, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-white border border-[#D8DCE3] text-[10px] font-bold text-[#14171A] flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Controls */}
              <div className="flex items-start gap-2.5 text-xs text-[#5C6570] px-1">
                <Gamepad2 className="w-4 h-4 text-[#14171A] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#14171A]">Controls: </span>
                  <span>{game.controlsHint}</span>
                </div>
              </div>

              {/* Per-Game Difficulty & Grid Modes */}
              {game.id === 'memory' && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-[#14171A] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>Difficulty &amp; Card Count</span>
                  </span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 'easy', title: 'Easy', sub: '12 Cards · 4×3' },
                        { id: 'medium', title: 'Medium', sub: '16 Cards · 4×4' },
                        { id: 'hard', title: 'Hard', sub: '24 Cards · 6×4' },
                      ] as const
                    ).map((opt) => {
                      const active = memoryDifficulty === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.play('click');
                            setMemoryDifficulty(opt.id);
                          }}
                          className={`console-btn p-3 rounded-2xl text-center cursor-pointer ${
                            active
                              ? 'console-btn-dark'
                              : 'console-btn-ghost'
                          }`}
                        >
                          <div className="font-display font-bold text-sm">
                            {opt.title}
                          </div>
                          <div className="text-[11px] opacity-80 mt-0.5">
                            {opt.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {game.id === 'subhunt' && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-[#14171A] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
                    <span>Ocean Grid Size</span>
                  </span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 6, title: '6×6 Quick', sub: 'Fast battles' },
                        { id: 8, title: '8×8 Classic', sub: 'Balanced sea' },
                        { id: 10, title: '10×10 Deep', sub: 'Wide ocean' },
                      ] as const
                    ).map((opt) => {
                      const active = subHuntGridSize === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.play('click');
                            setSubHuntGridSize(opt.id);
                          }}
                          className={`console-btn p-3 rounded-2xl text-center cursor-pointer ${
                            active
                              ? 'console-btn-dark'
                              : 'console-btn-ghost'
                          }`}
                        >
                          <div className="font-display font-bold text-sm">
                            {opt.title}
                          </div>
                          <div className="text-[11px] opacity-80 mt-0.5">
                            {opt.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {game.id === 'dots' && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-[#14171A] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#29B377]" />
                    <span>Board Grid Size</span>
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 4, title: '4×4 Quick', sub: '16 Cozy Boxes' },
                        { id: 5, title: '5×5 Classic', sub: '25 Cozy Boxes' },
                      ] as const
                    ).map((opt) => {
                      const active = dotsGridSize === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.play('click');
                            setDotsGridSize(opt.id);
                          }}
                          className={`console-btn p-3 rounded-2xl text-center cursor-pointer ${
                            active
                              ? 'console-btn-dark'
                              : 'console-btn-ghost'
                          }`}
                        >
                          <div className="font-display font-bold text-sm">
                            {opt.title}
                          </div>
                          <div className="text-[11px] opacity-80 mt-0.5">
                            {opt.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {game.supportsTeams && mode === 'coop' && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-[#14171A] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#5C6570]" />
                    <span>Match Format</span>
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setTeamMode('ffa');
                      }}
                      className={`console-btn py-2.5 px-3 rounded-2xl text-xs font-bold cursor-pointer ${
                        teamMode === 'ffa'
                          ? 'console-btn-dark'
                          : 'console-btn-ghost'
                      }`}
                    >
                      Free For All
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setTeamMode('teams');
                      }}
                      className={`console-btn py-2.5 px-3 rounded-2xl text-xs font-bold cursor-pointer ${
                        teamMode === 'teams'
                          ? 'console-btn-dark'
                          : 'console-btn-ghost'
                      }`}
                    >
                      2v2 Teams (Coral+Sky vs Butter+Mint)
                    </button>
                  </div>
                </div>
              )}

              {mode === 'online' &&
                game.supportsBots &&
                playerCount < gameOnlineMax && (
                  <label className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-[#14171A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fillBots}
                      onChange={(e) => setFillBots(e.target.checked)}
                      className="w-4 h-4 accent-[#29B377]"
                    />
                    <Bot className="w-4 h-4 text-[#5C6570]" />
                    <span>Add Star Bot if needed for quick opponent</span>
                  </label>
                )}
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <div className="w-full flex items-center justify-end gap-2.5">
              <Button
                label="Cancel"
                variant="secondary"
                onClick={() => {
                  soundEngine.play('click');
                  onClose();
                }}
              />
              <button
                type="button"
                onClick={handleConfirmStart}
                className="console-btn console-btn-emerald h-11 px-6 rounded-xl font-display font-bold text-sm flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {mode === 'online' && playerCount > gameOnlineMax
                    ? `Continue (${gameOnlineMax}P Cutoff)`
                    : `Start ${game.title}`}
                </span>
              </button>
            </div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
};

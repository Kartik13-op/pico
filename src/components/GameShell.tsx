import React, { useEffect } from 'react';
import { Music, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { soundEngine } from '@/src/audio/soundEngine';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { AvatarProfile } from '@/src/types/pico';

export type ShellStatus = 'playing' | 'paused' | 'gameover';

interface StatRow {
  label: string;
  value: string | number;
}

interface GameShellProps {
  title: string;
  status: ShellStatus;
  onPauseToggle: () => void;
  onRestart: () => void;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  winnerSeat?: number | null;
  winnerAvatar?: AvatarProfile;
  stageBg?: string;
  outcomeTitle?: string;
  outcomeSubtitle?: string;
  stats?: StatRow[];
  children: React.ReactNode;
}

export const GameShell: React.FC<GameShellProps> = ({
  title,
  status,
  onPauseToggle,
  onRestart,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
  winnerSeat,
  winnerAvatar,
  stageBg = '#FAF7F2',
  outcomeTitle,
  outcomeSubtitle,
  stats = [],
  children,
}) => {
  useEffect(() => {
    document.body.dataset.state = status;
  }, [status]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (status === 'playing' || status === 'paused') {
          e.preventDefault();
          onPauseToggle();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, onPauseToggle]);

  return (
    <div
      className="relative w-screen h-dvh text-[#2B2825] flex flex-col items-center justify-center overflow-hidden select-none transition-colors duration-300"
      style={{ backgroundColor: stageBg }}
    >
      {/* Zero-Clutter Single Top-Middle Cross Button */}
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur();
          soundEngine.play('click');
          onPauseToggle();
        }}
        aria-label="Pause or exit game"
        className="fixed top-2.5 left-1/2 -translate-x-1/2 z-40 w-9 h-9 rounded-full bg-[#FAF7F2]/90 hover:bg-[#FFFDF8] border-2 border-[#2B2825]/35 hover:border-[#2B2825] text-[#2B2825] flex items-center justify-center shadow-sm transition cursor-pointer"
      >
        <X className="w-4 h-4 stroke-[2.5]" />
      </button>

      {/* Edge-to-Edge Play Stage */}
      <main className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden">
        {children}
      </main>

      {/* Pause / Menu Dialog */}
      {status === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game paused"
          className="fixed inset-0 z-50 bg-[#2B2825]/35 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl p-6 shadow-xl flex flex-col items-center text-center gap-4">
            <h2 className="font-display font-bold text-2xl">{title}</h2>

            {/* Audio controls inside Pause menu so gameplay screen has zero navbar clutter */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleMusic}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  musicOn ? 'bg-[#E5F7EE] text-[#1E5E42]' : 'bg-[#F1ECE3] text-[#6E685F]'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                <span>{musicOn ? 'Music On' : 'Music Off'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleSfx}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  sfxOn ? 'bg-[#E6F0FC] text-[#214E84]' : 'bg-[#F1ECE3] text-[#6E685F]'
                }`}
              >
                {sfxOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{sfxOn ? 'SFX On' : 'SFX Off'}</span>
              </button>
            </div>

            <div className="w-full flex flex-col gap-2.5 mt-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onPauseToggle();
                }}
                className="w-full py-3 px-4 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base text-[#2B2825] hover:brightness-95 transition cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onRestart();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#F1ECE3] border border-[#2B2825]/20 font-semibold text-sm text-[#2B2825] hover:bg-[#E7E0D3] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Round</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onExit();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FCE8E6] hover:bg-[#F7D7D4] font-semibold text-sm text-[#9E3331] transition cursor-pointer"
              >
                Back to Arcade
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Game Over Modal */}
      {status === 'gameover' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Match finished"
          className="fixed inset-0 z-50 bg-[#2B2825]/40 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl p-6 sm:p-7 shadow-xl flex flex-col items-center text-center gap-4 animate-pico-pop">
            {typeof winnerSeat === 'number' && (
              <PicoBuddySvg
                seat={winnerSeat}
                avatar={winnerAvatar}
                isBot={winnerAvatar?.isBot}
                size={74}
                happy
                className="animate-pico-bob"
              />
            )}
            <div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl">
                {outcomeTitle || 'Round Complete'}
              </h2>
              {outcomeSubtitle && (
                <p className="text-sm text-[#6E685F] mt-1">{outcomeSubtitle}</p>
              )}
            </div>

            {stats.length > 0 && (
              <div className="w-full grid grid-cols-2 gap-2.5 my-1">
                {stats.map((s, idx) => (
                  <div
                    key={idx}
                    className="bg-[#F1ECE3] rounded-2xl px-3.5 py-2.5 flex flex-col items-center"
                  >
                    <span className="text-xs text-[#6E685F]">{s.label}</span>
                    <span className="font-display font-bold text-xl tabular-nums mt-0.5">
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="w-full flex flex-col sm:flex-row gap-2.5 mt-1">
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  soundEngine.play('click');
                  onRestart();
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base text-[#2B2825] hover:brightness-95 transition cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onExit();
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-[#F1ECE3] border border-[#2B2825]/20 font-semibold text-sm text-[#2B2825] hover:bg-[#E7E0D3] transition cursor-pointer"
              >
                Back to Arcade
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

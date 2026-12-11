import React, { useEffect, useState } from 'react';
import { X, Copy, Check, Paintbrush } from 'lucide-react';
import { AvatarProfile, GAMES_CATALOG, GameId, OnlineRoom } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';

interface OnlineRoomModalProps {
  open: boolean;
  onClose: () => void;
  room: OnlineRoom | null;
  error: string;
  isHost: boolean;
  myAvatar: AvatarProfile;
  onOpenAvatarEditor: () => void;
  onCreate: (name: string, gameId: GameId, avatar?: AvatarProfile) => void;
  onJoin: (code: string, name: string, avatar?: AvatarProfile) => void;
  onSelectGame: (gameId: GameId) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

export const OnlineRoomModal: React.FC<OnlineRoomModalProps> = ({
  open,
  onClose,
  room,
  error,
  isHost,
  myAvatar,
  onOpenAvatarEditor,
  onCreate,
  onJoin,
  onSelectGame,
  onStartGame,
  onLeave,
}) => {
  const [name, setName] = useState(myAvatar.name || 'Coral');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (myAvatar?.name) setName(myAvatar.name);
  }, [myAvatar]);

  if (!open) return null;

  const onlineGames = GAMES_CATALOG.filter((g) => g.onlineSupported);

  const handleCopy = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const activeAvatar: AvatarProfile = {
    ...myAvatar,
    name: name.trim() || myAvatar.name,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Online Coop Room"
      className="fixed inset-0 z-50 bg-[#2B2825]/35 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl p-6 shadow-xl flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-2xl">Online Room</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close online room dialog"
            className="w-10 h-10 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-[#9E3331] bg-[#FCE8E6] px-3 py-2 rounded-xl">
            {error}
          </p>
        )}

        {!room ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#F1ECE3] border border-[#2B2825]/15">
              <PicoBuddySvg seat={0} avatar={activeAvatar} size={52} happy />
              <div className="flex-1 min-w-0">
                <label htmlFor="pico-player-name" className="text-[11px] font-semibold text-[#6E685F]">
                  Your Online Avatar
                </label>
                <input
                  id="pico-player-name"
                  type="text"
                  maxLength={14}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Player"
                  className="w-full mt-0.5 px-3 py-1.5 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 text-sm font-bold focus:outline-none focus:border-[#2B2825]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onOpenAvatarEditor();
                }}
                className="px-2.5 py-2 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/20 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Paintbrush className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onCreate(activeAvatar.name, 'ludo', activeAvatar);
              }}
              className="w-full py-3 px-4 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base hover:brightness-95 transition cursor-pointer"
            >
              Create New Room
            </button>

            <div className="flex items-center gap-3 text-xs text-[#6E685F]">
              <div className="flex-1 h-px bg-[#2B2825]/10" />
              <span>or join with code</span>
              <div className="flex-1 h-px bg-[#2B2825]/10" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!joinCode.trim()) return;
                soundEngine.play('click');
                onJoin(joinCode, activeAvatar.name, activeAvatar);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                aria-label="Room code"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 font-mono font-bold text-sm tracking-widest uppercase focus:outline-none focus:border-[#2B2825]"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#F2C14E] border-2 border-[#2B2825] font-display font-bold text-sm cursor-pointer"
              >
                Join
              </button>
            </form>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="bg-[#F1ECE3] rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <div className="text-xs text-[#6E685F] font-medium">Share Room Code</div>
                <div className="font-mono font-bold text-2xl tracking-widest">{room.code}</div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-2 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/20 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#1E5E42]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6E685F]">
                <span>Connected Buddies ({room.members.length}/4)</span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onOpenAvatarEditor();
                  }}
                  className="text-[11px] font-bold text-[#2B2825] underline cursor-pointer"
                >
                  Edit Avatar
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {room.members.map((m) => {
                  const theme = getThemeForAvatar(m.avatar, m.seat);
                  return (
                    <div
                      key={m.id}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#2B2825]/20"
                      style={{ backgroundColor: theme.soft }}
                    >
                      <PicoBuddySvg seat={m.seat} avatar={m.avatar} size={34} happy />
                      <span className="text-xs font-bold truncate">{m.avatar?.name || m.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="text-xs font-semibold text-[#6E685F]">Online Game</div>
              <div className="grid grid-cols-2 gap-1.5">
                {onlineGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onSelectGame(g.id)}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold text-left transition cursor-pointer ${
                      room.gameId === g.id
                        ? 'bg-[#2B2825] text-[#FAF7F2] border-[#2B2825]'
                        : 'bg-[#FFFDF8] text-[#2B2825] border-[#2B2825]/15'
                    }`}
                  >
                    {g.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              {isHost ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onStartGame();
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-sm cursor-pointer"
                >
                  Start Online Match
                </button>
              ) : (
                <div className="flex-1 py-3 px-4 rounded-xl bg-[#F1ECE3] text-center text-xs font-semibold text-[#6E685F]">
                  Waiting for host to start...
                </div>
              )}
              <button
                type="button"
                onClick={onLeave}
                className="px-4 py-3 rounded-xl bg-[#FCE8E6] text-[#9E3331] text-xs font-bold cursor-pointer"
              >
                Leave
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

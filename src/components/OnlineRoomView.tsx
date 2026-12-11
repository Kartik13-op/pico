import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Crown,
  MessageSquare,
  Paintbrush,
  Play,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  AvatarProfile,
  GAMES_CATALOG,
  GameCatalogItem,
  GameId,
  OnlineRoom,
} from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';
import { GameEmblemSvg, PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';

interface OnlineRoomViewProps {
  room: OnlineRoom | null;
  clientId: string;
  error: string;
  isHost: boolean;
  myAvatar: AvatarProfile;
  onBack: () => void;
  onOpenAvatarStudio: () => void;
  onCreate: (
    name: string,
    gameId: GameId,
    avatar?: AvatarProfile,
    isPrivate?: boolean,
    password?: string,
  ) => void;
  onJoin: (code: string, name: string, avatar?: AvatarProfile, password?: string) => void;
  onToggleReady: () => void;
  onTogglePrivate?: (isPrivate: boolean, password?: string) => void;
  onSendChat: (text: string) => void;
  onSelectGame: (gameId: GameId) => void;
  onStartGame: (selectedPlayerIds?: string[], fillBots?: boolean) => void;
  onLeave: () => void;
}

export const OnlineRoomView: React.FC<OnlineRoomViewProps> = ({
  room,
  clientId,
  error,
  isHost,
  myAvatar,
  onBack,
  onOpenAvatarStudio,
  onCreate,
  onJoin,
  onToggleReady,
  onTogglePrivate,
  onSendChat,
  onSelectGame,
  onStartGame,
  onLeave,
}) => {
  const [name, setName] = useState(myAvatar.name || 'Coral');
  const [joinCode, setJoinCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [roomPassword, setRoomPassword] = useState('');
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');
  const [cutoffModalOpen, setCutoffModalOpen] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [fillBots, setFillBots] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (myAvatar?.name) setName(myAvatar.name);
  }, [myAvatar]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room?.chat?.length]);

  const onlineGames = useMemo(
    () => GAMES_CATALOG.filter((g) => g.onlineSupported),
    [],
  );

  const selectedGame: GameCatalogItem =
    onlineGames.find((g) => g.id === room?.gameId) || onlineGames[0];
  const gameOnlineMax = selectedGame.onlineMaxPlayers ?? selectedGame.maxPlayers;
  const gameOnlineMin = selectedGame.onlineMinPlayers ?? selectedGame.minPlayers;

  const myMember = room?.members.find((m) => m.id === clientId);
  const activeAvatar: AvatarProfile = {
    ...myAvatar,
    name: name.trim() || myAvatar.name,
  };

  const handleCopy = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleHostStartClick = () => {
    if (!room) return;
    soundEngine.play('click');

    if (room.members.length > gameOnlineMax) {
      // Cutoff needed! Preselect up to gameOnlineMax ready players (host first)
      const sorted = [...room.members].sort((a, b) => {
        if (a.id === room.hostId) return -1;
        if (b.id === room.hostId) return 1;
        return Number(b.ready) - Number(a.ready);
      });
      setCheckedIds(sorted.slice(0, gameOnlineMax).map((m) => m.id));
      setCutoffModalOpen(true);
      return;
    }

    const shouldFillBots =
      selectedGame.supportsBots &&
      room.members.length < Math.max(2, gameOnlineMin) &&
      !selectedGame.onlineOnly;
    onStartGame(
      room.members.map((m) => m.id),
      shouldFillBots || fillBots,
    );
  };

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    soundEngine.play('click');
    onSendChat(trimmed);
    setChatText('');
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF7F2] text-[#2B2825] flex flex-col overflow-x-hidden">
      {/* Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-3">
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

        <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
          Online Room
        </h1>

        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            onOpenAvatarStudio();
          }}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FFFDF8] border-2 border-[#2B2825] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <PicoBuddySvg seat={0} avatar={activeAvatar} size={22} happy />
          <Paintbrush className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Edit Avatar</span>
        </button>
      </header>

      <main className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-4 flex-1 flex flex-col gap-5">
        {error && (
          <p
            role="alert"
            className="text-xs font-semibold text-[#9E3331] bg-[#FCE8E6] border border-[#F28482] px-4 py-2.5 rounded-2xl"
          >
            {error}
          </p>
        )}

        {!room ? (
          /* Host or Join Screen (Default Player 1 Avatar) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch my-auto pb-8">
            <section className="lg:col-span-5 bg-[#F9F6EE] border-2 border-[#2B2825] rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="flex flex-col items-center text-center gap-3">
                <div
                  style={{ backgroundColor: getThemeForAvatar(activeAvatar, 0).soft }}
                  className="w-32 h-32 rounded-3xl border-2 border-[#2B2825] flex items-center justify-center shadow-sm"
                >
                  <PicoBuddySvg seat={0} avatar={activeAvatar} size={94} happy className="animate-pico-bob" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-[#6E685F]">
                    Joining with Primary Avatar
                  </span>
                  <h2 className="font-display font-bold text-2xl mt-0.5">{activeAvatar.name}</h2>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="online-nickname" className="text-xs font-bold">
                  Display Name in Room
                </label>
                <input
                  id="online-nickname"
                  type="text"
                  maxLength={14}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Player 1"
                  className="w-full px-4 py-3 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825]/25 focus:border-[#2B2825] text-base font-bold focus:outline-none"
                />
              </div>
            </section>

            <section className="lg:col-span-7 flex flex-col gap-5">
              <div className="bg-[#E5F7EE] border-2 border-[#2B2825] rounded-3xl p-6 sm:p-8 flex flex-col gap-4">
                <div>
                  <h2 className="font-display font-bold text-2xl">Host a Room</h2>
                  <p className="text-xs sm:text-sm text-[#1E5E42] mt-1">
                    Invite up to 7 friends with a 4-letter code. Choose Draw &amp; Tell, Online Wordy, 7P Blaster Maze, 7P Sub Hunt, and more.
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <label className="flex items-center gap-2.5 text-xs font-bold text-[#1E5E42] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPrivate}
                      onChange={(e) => setIsPrivate(e.target.checked)}
                      className="w-4 h-4 accent-[#6CC49E]"
                    />
                    <span>Private / Whitelisted Room (Require Password)</span>
                  </label>
                  {isPrivate && (
                    <input
                      type="text"
                      maxLength={20}
                      value={roomPassword}
                      onChange={(e) => setRoomPassword(e.target.value)}
                      placeholder="Enter Room Password"
                      aria-label="Room password"
                      className="px-4 py-2.5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825]/30 text-xs font-bold focus:outline-none"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onCreate(activeAvatar.name, 'drawphone', activeAvatar, isPrivate, roomPassword);
                  }}
                  className="min-h-[52px] px-6 py-3.5 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-lg text-[#2B2825] hover:brightness-95 transition cursor-pointer"
                >
                  Create New Room (Up to 7 Players)
                </button>
              </div>

              <div className="bg-[#FDF5DC] border-2 border-[#2B2825] rounded-3xl p-6 sm:p-8 flex flex-col gap-4">
                <div>
                  <h2 className="font-display font-bold text-2xl">Join a Friend</h2>
                  <p className="text-xs sm:text-sm text-[#7D5708] mt-1">
                    Enter the 4-letter room code shared by the host.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!joinCode.trim()) return;
                    soundEngine.play('click');
                    onJoin(joinCode, activeAvatar.name, activeAvatar, joinPassword);
                  }}
                  className="flex flex-col gap-3"
                >
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ROOM CODE"
                      aria-label="Room code"
                      className="flex-1 px-4 py-3.5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] font-mono font-bold text-lg tracking-widest uppercase focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[52px] px-7 py-3.5 rounded-2xl bg-[#F2C14E] border-2 border-[#2B2825] font-display font-bold text-lg cursor-pointer hover:brightness-95"
                    >
                      Join Room
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={20}
                    value={joinPassword}
                    onChange={(e) => setJoinPassword(e.target.value)}
                    placeholder="Room Password (if private)"
                    aria-label="Room password if private"
                    className="px-4 py-2.5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825]/30 text-xs font-bold focus:outline-none"
                  />
                </form>
              </div>
            </section>
          </div>
        ) : (
          /* Active Room Lobby: Players Grid + Game Selector + Live Text Chat */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pb-10">
            {/* Left/Center: Room Header, 7-Player Roster with Ready Status, & Game Picker */}
            <div className="lg:col-span-8 flex flex-col gap-5">
              {/* Room Code & My Ready Banner */}
              <div className="bg-[#F9F6EE] border-2 border-[#2B2825] rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#6E685F]">Room Code</div>
                    <div className="font-mono font-bold text-3xl tracking-widest leading-none mt-1">
                      {room.code}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3.5 py-2 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#1E5E42]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      onToggleReady();
                    }}
                    className={`min-h-[42px] px-4 py-2 rounded-xl border-2 border-[#2B2825] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                      myMember?.ready ? 'bg-[#6CC49E] text-[#2B2825]' : 'bg-[#FFFDF8] text-[#6E685F]'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{myMember?.ready ? 'Ready!' : 'Mark Ready'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      onLeave();
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FCE8E6] border border-[#F28482] text-[#9E3331] text-xs font-bold cursor-pointer"
                  >
                    Leave Room
                  </button>
                </div>

                {isHost && onTogglePrivate && (
                  <div className="w-full flex items-center justify-between gap-3 pt-3 border-t border-[#2B2825]/10">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={room.isPrivate}
                        onChange={(e) => onTogglePrivate(e.target.checked, room.password || '')}
                        className="w-4 h-4 accent-[#6CC49E]"
                      />
                      <span>Private / Whitelisted Room Mode</span>
                    </label>
                    {room.isPrivate && (
                      <span className="text-xs font-mono font-bold bg-[#FFFDF8] px-2 py-1 rounded border border-[#2B2825]/20">
                        Password: {room.password || '(none)'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Connected Players Grid (up to 7) */}
              <div className="bg-[#F9F6EE] border-2 border-[#2B2825] rounded-3xl p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs font-bold text-[#6E685F]">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    <span>Connected Players ({room.members.length}/7)</span>
                  </span>
                  <span>
                    {room.members.filter((m) => m.ready).length}/{room.members.length} Ready
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {room.members.map((m) => {
                    const theme = getThemeForAvatar(m.avatar, m.seat);
                    const memberIsHost = m.id === room.hostId;
                    return (
                      <div
                        key={m.id}
                        style={{ backgroundColor: theme.soft }}
                        className="rounded-2xl border-2 border-[#2B2825] p-3 flex flex-col items-center text-center gap-1.5 relative"
                      >
                        {memberIsHost && (
                          <span
                            title="Host"
                            className="absolute top-2 left-2 text-[#7D5708]"
                          >
                            <Crown className="w-4 h-4 fill-[#F2C14E]" />
                          </span>
                        )}
                        <PicoBuddySvg seat={m.seat} avatar={m.avatar} size={50} happy={m.ready} />
                        <span className="font-display font-bold text-sm truncate max-w-full">
                          {m.avatar?.name || m.name}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            m.ready
                              ? 'bg-[#6CC49E] text-[#2B2825]'
                              : 'bg-[#FFFDF8]/80 text-[#6E685F]'
                          }`}
                        >
                          {m.ready ? 'Ready' : 'Not Ready'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Online Games Selector (Host controls) */}
              <div className="bg-[#F9F6EE] border-2 border-[#2B2825] rounded-3xl p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h2 className="font-display font-bold text-xl">Choose Online Game</h2>
                    <p className="text-xs text-[#6E685F]">
                      {isHost
                        ? 'Select a game and press Start Match when your friends are ready.'
                        : 'Waiting for host to start the selected game.'}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#6E685F]">
                    Max {gameOnlineMax} players · {selectedGame.title}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {onlineGames.map((g) => {
                    const active = room.gameId === g.id;
                    const maxP = g.onlineMaxPlayers ?? g.maxPlayers;
                    const exceeds = room.members.length > maxP;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => {
                          soundEngine.play('click');
                          onSelectGame(g.id);
                        }}
                        style={{
                          backgroundColor: active ? g.surfaceTint : '#FFFDF8',
                        }}
                        className={`p-3 rounded-2xl border-2 text-left flex items-center gap-2.5 transition ${
                          active
                            ? 'border-[#2B2825] shadow-sm'
                            : 'border-[#2B2825]/15 hover:border-[#2B2825]/45'
                        } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <GameEmblemSvg gameId={g.id} size={36} />
                        <div className="min-w-0 flex-1">
                          <div className="font-display font-bold text-sm leading-tight truncate">
                            {g.title}
                          </div>
                          <div className="text-[11px] font-semibold text-[#6E685F] mt-0.5">
                            Up to {maxP}P {exceeds ? '· Cutoff' : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {isHost && selectedGame.supportsBots && room.members.length < gameOnlineMax && (
                  <label className="flex items-center gap-2 text-xs font-bold text-[#2B2825] pt-1 cursor-pointer">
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

                <div className="pt-1">
                  {isHost ? (
                    <button
                      type="button"
                      onClick={handleHostStartClick}
                      className="w-full min-h-[50px] py-3.5 px-6 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-lg text-[#2B2825] hover:brightness-95 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      <span>Start {selectedGame.title}</span>
                    </button>
                  ) : (
                    <div className="w-full py-3.5 px-6 rounded-2xl bg-[#EFE9DD] text-center text-sm font-bold text-[#6E685F]">
                      Waiting for host to start {selectedGame.title}...
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Live Room Text Chat */}
            <aside className="lg:col-span-4 bg-[#F9F6EE] border-2 border-[#2B2825] rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3 min-h-[380px] max-h-[680px]">
              <div className="flex items-center justify-between pb-2 border-b border-[#2B2825]/10">
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <MessageSquare className="w-4 h-4" />
                  <span>Room Chat</span>
                </h2>
                <span className="text-[11px] font-semibold text-[#6E685F]">
                  {room.chat?.length || 0} messages
                </span>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
                {(!room.chat || room.chat.length === 0) ? (
                  <p className="text-xs text-[#6E685F] my-auto text-center px-4">
                    Say hello to your friends while everyone gets ready!
                  </p>
                ) : (
                  room.chat.map((c) => {
                    const t = getThemeForAvatar(c.avatar, c.seat);
                    const isMine = c.senderId === clientId;
                    return (
                      <div
                        key={c.id}
                        style={{ backgroundColor: isMine ? t.soft : '#FFFDF8' }}
                        className="rounded-2xl border border-[#2B2825]/15 px-3 py-2 flex items-start gap-2"
                      >
                        <PicoBuddySvg seat={c.seat} avatar={c.avatar} size={24} />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold" style={{ color: t.ink }}>
                            {c.senderName}
                          </div>
                          <p className="text-xs text-[#2B2825] break-words leading-snug">
                            {c.text}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={submitChat} className="flex gap-2 pt-2 border-t border-[#2B2825]/10">
                <input
                  type="text"
                  maxLength={240}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write a message..."
                  aria-label="Chat message"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 text-xs font-medium focus:outline-none focus:border-[#2B2825]"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="px-3.5 py-2.5 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] flex items-center justify-center cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </aside>
          </div>
        )}
      </main>

      {/* Cutoff Selection Modal when Room Players > Selected Game Max */}
      {cutoffModalOpen && room && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select active players for match"
          className="fixed inset-0 z-50 bg-[#2B2825]/45 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl p-6 shadow-xl flex flex-col gap-4 animate-pico-pop">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-xl">
                  Player Cutoff ({checkedIds.length}/{gameOnlineMax})
                </h2>
                <p className="text-xs text-[#6E685F] mt-1">
                  {selectedGame.title} fits up to {gameOnlineMax} players. Unchecked friends will spectate live in the spectator panel!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCutoffModalOpen(false)}
                aria-label="Close cutoff modal"
                className="w-9 h-9 rounded-xl bg-[#F1ECE3] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2 max-h-[50dvh] overflow-y-auto">
              {room.members.map((m) => {
                const isSelected = checkedIds.includes(m.id);
                const theme = getThemeForAvatar(m.avatar, m.seat);
                return (
                  <label
                    key={m.id}
                    style={{ backgroundColor: isSelected ? theme.soft : '#F1ECE3' }}
                    className={`px-3.5 py-2.5 rounded-2xl border-2 flex items-center justify-between gap-3 cursor-pointer transition ${
                      isSelected ? 'border-[#2B2825]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PicoBuddySvg seat={m.seat} avatar={m.avatar} size={32} happy={isSelected} />
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">
                          {m.avatar?.name || m.name}
                        </div>
                        <div className="text-[11px] font-semibold text-[#6E685F]">
                          {isSelected ? 'Playing' : 'Spectating'}
                        </div>
                      </div>
                    </div>

                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {
                        soundEngine.play('click');
                        setCheckedIds((prev) => {
                          if (prev.includes(m.id)) {
                            if (prev.length <= 1) return prev;
                            return prev.filter((id) => id !== m.id);
                          }
                          if (prev.length >= gameOnlineMax) return prev;
                          return [...prev, m.id];
                        });
                      }}
                      className="w-5 h-5 accent-[#6CC49E]"
                    />
                  </label>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.play('pop');
                setCutoffModalOpen(false);
                onStartGame(checkedIds, false);
              }}
              className="w-full py-3.5 px-5 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base cursor-pointer"
            >
              Launch with {checkedIds.length} Players &amp; {room.members.length - checkedIds.length} Spectators
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

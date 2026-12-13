import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  Copy,
  Crown,
  FileText,
  Gamepad2,
  Globe,
  Lock,
  MessageSquare,
  Paintbrush,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  AvatarProfile,
  GAMES_CATALOG,
  GameCatalogItem,
  GameId,
  GameMatchConfig,
  OnlineRoom,
  OpenRoomSummary,
} from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';
import { GameEmblemSvg, PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { GameInfoConfigModal } from '@/src/components/GameInfoConfigModal';
import { soundEngine } from '@/src/audio/soundEngine';

interface OnlineRoomViewProps {
  room: OnlineRoom | null;
  clientId: string;
  error: string;
  isHost: boolean;
  myAvatar: AvatarProfile;
  openRooms: OpenRoomSummary[];
  loadingOpenRooms: boolean;
  onRefreshOpenRooms: () => void;
  onOpenLegalDocs: () => void;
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
  onSelectGame: (gameId: GameId, gameConfig?: GameMatchConfig) => void;
  onStartGame: (
    selectedPlayerIds?: string[],
    fillBots?: boolean,
    gameConfig?: GameMatchConfig,
    gameId?: GameId,
  ) => void;
  onLeave: () => void;
}

function formatConfigSummary(gameId: GameId, cfg?: GameMatchConfig): string | null {
  if (!cfg) return null;
  if (gameId === 'memory' && cfg.memoryDifficulty) {
    return cfg.memoryDifficulty === 'easy'
      ? 'Easy (12 cards)'
      : cfg.memoryDifficulty === 'hard'
        ? 'Hard (24 cards)'
        : 'Medium (16 cards)';
  }
  if (gameId === 'subhunt' && cfg.subHuntGridSize) {
    return `${cfg.subHuntGridSize}×${cfg.subHuntGridSize} Ocean`;
  }
  if (gameId === 'dots' && cfg.dotsGridSize) {
    return `${cfg.dotsGridSize}×${cfg.dotsGridSize} Grid`;
  }
  return null;
}

export const OnlineRoomView: React.FC<OnlineRoomViewProps> = ({
  room,
  clientId,
  error,
  isHost,
  myAvatar,
  openRooms,
  loadingOpenRooms,
  onRefreshOpenRooms,
  onOpenLegalDocs,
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

  // Modals
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'exclusive' | 'party' | 'board' | 'word' | 'action'>('all');
  const [inspectingGame, setInspectingGame] = useState<GameCatalogItem | null>(null);
  const [cutoffModal, setCutoffModal] = useState<{
    open: boolean;
    game: GameCatalogItem;
    config?: GameMatchConfig;
  } | null>(null);
  const [discoverModalOpen, setDiscoverModalOpen] = useState(false);
  const [promptPasswordRoom, setPromptPasswordRoom] = useState<string | null>(null);
  const [discoverPassword, setDiscoverPassword] = useState('');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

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

  const filteredLibraryGames = useMemo(() => {
    return onlineGames.filter((g) => {
      if (libraryFilter === 'all') return true;
      if (libraryFilter === 'exclusive') return Boolean(g.onlineOnly);
      return g.genre === libraryFilter;
    });
  }, [libraryFilter, onlineGames]);

  const selectedGame: GameCatalogItem =
    onlineGames.find((g) => g.id === room?.gameId) || onlineGames[0];
  const gameOnlineMax = selectedGame.onlineMaxPlayers ?? selectedGame.maxPlayers;

  const myMember = room?.members.find((m) => m.id === clientId);
  const activeAvatar: AvatarProfile = {
    ...myAvatar,
    name: name.trim() || myAvatar.name,
  };
  const displayedAvatar: AvatarProfile = myMember?.avatar || activeAvatar;

  const handleCopy = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const launchOnlineSelection = (
    targetGame: GameCatalogItem,
    config: GameMatchConfig | undefined,
    wantsBot: boolean,
  ) => {
    if (!room) return;
    const maxAllowed = targetGame.onlineMaxPlayers ?? targetGame.maxPlayers;
    const minNeeded = targetGame.onlineMinPlayers ?? targetGame.minPlayers;

    onSelectGame(targetGame.id, config);

    if (room.members.length > maxAllowed) {
      const sorted = [...room.members].sort((a, b) => {
        if (a.id === room.hostId) return -1;
        if (b.id === room.hostId) return 1;
        return Number(b.ready) - Number(a.ready);
      });
      setCheckedIds(sorted.slice(0, maxAllowed).map((m) => m.id));
      setCutoffModal({ open: true, game: targetGame, config });
      return;
    }

    const autoBot =
      targetGame.supportsBots &&
      room.members.length < Math.max(2, minNeeded) &&
      !targetGame.onlineOnly;

    onStartGame(
      room.members.map((m) => m.id),
      wantsBot || autoBot,
      config,
      targetGame.id,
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

  const currentCfgSummary = room ? formatConfigSummary(selectedGame.id, room.gameConfig) : null;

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

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onOpenLegalDocs();
            }}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Terms &amp; EULA</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onOpenAvatarStudio();
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FFFDF8] border-2 border-[#2B2825] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <PicoBuddySvg seat={myMember?.seat ?? 0} avatar={displayedAvatar} size={22} happy />
            <Paintbrush className="w-3.5 h-3.5" />
            <span>Edit Avatar</span>
          </button>
        </div>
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
                    Invite up to 7 players. Play Draw &amp; Tell, Secret Spy, Caption Clash, Online Wordy, 7P Sub Hunt, and more!
                  </p>
                </div>

                {/* Room Visibility Selector */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-[#1E5E42]">Room Visibility</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-[#FFFDF8]/80 border border-[#2B2825]/20 rounded-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setIsPrivate(false);
                      }}
                      className={`px-3.5 py-2.5 rounded-xl text-left transition cursor-pointer flex items-start gap-2.5 ${
                        !isPrivate
                          ? 'bg-[#6CC49E] border-2 border-[#2B2825] text-[#2B2825] shadow-xs'
                          : 'border-2 border-transparent text-[#6E685F] hover:text-[#2B2825]'
                      }`}
                    >
                      <Globe className="w-4 h-4 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold">Whitelisted (Open)</div>
                        <div className="text-[11px] opacity-85 leading-snug">
                          Listed in Discover Open Rooms for anyone to join.
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setIsPrivate(true);
                      }}
                      className={`px-3.5 py-2.5 rounded-xl text-left transition cursor-pointer flex items-start gap-2.5 ${
                        isPrivate
                          ? 'bg-[#F2C14E] border-2 border-[#2B2825] text-[#2B2825] shadow-xs'
                          : 'border-2 border-transparent text-[#6E685F] hover:text-[#2B2825]'
                      }`}
                    >
                      <Lock className="w-4 h-4 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold">Private (Code Only)</div>
                        <div className="text-[11px] opacity-85 leading-snug">
                          Hidden from discovery; only joinable by Room Code.
                        </div>
                      </div>
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={20}
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    placeholder="Optional Room Password (leave blank for none)"
                    aria-label="Optional room password"
                    className="px-4 py-2.5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825]/25 focus:border-[#2B2825] text-xs font-bold focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onCreate(activeAvatar.name, 'drawphone', activeAvatar, isPrivate, roomPassword);
                  }}
                  className="min-h-[52px] px-6 py-3.5 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-lg text-[#2B2825] hover:brightness-95 transition cursor-pointer"
                >
                  Create {isPrivate ? 'Private' : 'Whitelisted'} Room (Up to 7 Players)
                </button>
              </div>

              <div className="bg-[#FDF5DC] border-2 border-[#2B2825] rounded-3xl p-6 sm:p-8 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-2xl">Join or Discover</h2>
                    <p className="text-xs sm:text-sm text-[#7D5708] mt-1">
                      Enter a friend&apos;s Room Code, or browse public Whitelisted rooms online.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setDiscoverModalOpen(true);
                      onRefreshOpenRooms();
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] font-display font-bold text-sm text-[#2B2825] hover:bg-[#F1ECE3] transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Compass className="w-4 h-4 text-[#1E5E42]" />
                    <span>Discover Open Rooms</span>
                  </button>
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
                    placeholder="Room Password (if required)"
                    aria-label="Room password if required"
                    className="px-4 py-2.5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825]/25 focus:border-[#2B2825] text-xs font-bold focus:outline-none"
                  />
                </form>
              </div>
            </section>
          </div>
        ) : (
          /* Active Room Lobby */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pb-10">
            <div className="lg:col-span-8 flex flex-col gap-5">
              {/* Room Code & Visibility Banner */}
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

                <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#2B2825]/10">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#6E685F]">
                    {room.isPrivate ? (
                      <>
                        <Lock className="w-3.5 h-3.5 text-[#7D5708]" />
                        <span>Private · Joinable by Room Code only</span>
                      </>
                    ) : (
                      <>
                        <Globe className="w-3.5 h-3.5 text-[#1E5E42]" />
                        <span>Whitelisted · Listed in Discover Open Rooms</span>
                      </>
                    )}
                    {room.hasPassword && <span>· Password Protected</span>}
                  </div>

                  {isHost && onTogglePrivate && (
                    <div className="flex items-center gap-1 p-1 bg-[#EFE9DD] rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.play('click');
                          onTogglePrivate(false);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                          !room.isPrivate
                            ? 'bg-[#6CC49E] text-[#2B2825] shadow-xs'
                            : 'text-[#6E685F] hover:text-[#2B2825]'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>Whitelisted</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.play('click');
                          onTogglePrivate(true);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                          room.isPrivate
                            ? 'bg-[#F2C14E] text-[#2B2825] shadow-xs'
                            : 'text-[#6E685F] hover:text-[#2B2825]'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Private</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Connected Players Grid (up to 7) */}
              <div className="bg-[#F9F6EE] border-2 border-[#2B2825] rounded-3xl p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#6E685F]">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    <span>Connected Players ({room.members.length}/7)</span>
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span>
                      {room.members.filter((m) => m.ready).length}/{room.members.length} Ready
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        onOpenAvatarStudio();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#FFFDF8] border border-[#2B2825]/30 text-[#2B2825] text-[11px] font-bold flex items-center gap-1 hover:bg-[#F1ECE3] cursor-pointer"
                    >
                      <Paintbrush className="w-3 h-3" />
                      <span>Change Color / Shape</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {room.members.map((m) => {
                    const theme = getThemeForAvatar(m.avatar, m.seat);
                    const memberIsHost = m.id === room.hostId;
                    const isMe = m.id === clientId;
                    return (
                      <div
                        key={m.id}
                        style={{ backgroundColor: theme.soft }}
                        className={`rounded-2xl border-2 p-3 flex flex-col items-center text-center gap-1.5 relative ${
                          isMe ? 'border-[#2B2825] shadow-xs' : 'border-[#2B2825]/60'
                        }`}
                      >
                        {memberIsHost && (
                          <span title="Host" className="absolute top-2 left-2 text-[#7D5708]">
                            <Crown className="w-4 h-4 fill-[#F2C14E]" />
                          </span>
                        )}
                        {isMe && (
                          <span className="absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FFFDF8] border border-[#2B2825]/25 text-[#2B2825]">
                            You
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

              {/* Play Launch Card — Host taps Play to browse full Game Library */}
              <div
                style={{ backgroundColor: selectedGame.surfaceTint }}
                className="border-2 border-[#2B2825] rounded-3xl p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-16 h-16 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] flex items-center justify-center shrink-0 shadow-xs">
                      <GameEmblemSvg gameId={selectedGame.id} size={48} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#6E685F]">
                        Selected Game {currentCfgSummary ? `· ${currentCfgSummary}` : ''}
                      </div>
                      <h2 className="font-display font-bold text-2xl text-[#2B2825] leading-tight">
                        {selectedGame.title}
                      </h2>
                      <p className="text-xs text-[#4C4740] mt-0.5">
                        {selectedGame.playerLabel} · Max {gameOnlineMax} players
                      </p>
                    </div>
                  </div>
                </div>

                {isHost ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setLibraryOpen(true);
                      }}
                      className="min-h-[54px] py-3.5 px-5 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base text-[#2B2825] hover:brightness-95 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Gamepad2 className="w-5 h-5" />
                      <span>Play · Choose Any Game</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setInspectingGame(selectedGame);
                      }}
                      className="min-h-[54px] py-3.5 px-5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] font-display font-bold text-base text-[#2B2825] hover:bg-[#F1ECE3] transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Start {selectedGame.title}</span>
                    </button>
                  </div>
                ) : (
                  <div className="w-full py-3.5 px-6 rounded-2xl bg-[#FFFDF8]/85 border border-[#2B2825]/20 text-center text-sm font-bold text-[#4C4740]">
                    Waiting for host to pick a game and start the match...
                  </div>
                )}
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
                {!room.chat || room.chat.length === 0 ? (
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

      {/* Host Full Online Game Library Modal */}
      {libraryOpen && room && isHost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Online Game Library"
          className="fixed inset-0 z-40 bg-[#2B2825]/45 flex items-center justify-center p-3 sm:p-5"
        >
          <div className="w-full max-w-5xl max-h-[90dvh] bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-pico-pop">
            <div className="px-6 py-4 bg-[#F9F6EE] border-b border-[#2B2825]/15 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-2xl">Online Game Library</h2>
                <p className="text-xs text-[#6E685F]">
                  Pick any game to read rules, customize difficulty/grid, and launch for your {room.members.length} connected players
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  setLibraryOpen(false);
                }}
                aria-label="Close online game library"
                className="w-10 h-10 rounded-xl bg-[#F1ECE3] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 pt-3 pb-2 flex items-center gap-1.5 overflow-x-auto border-b border-[#2B2825]/10">
              {(
                [
                  { id: 'all', label: 'All Online Games' },
                  { id: 'exclusive', label: 'Online Exclusives' },
                  { id: 'party', label: 'Party & Comedy' },
                  { id: 'board', label: 'Board & Strategy' },
                  { id: 'word', label: 'Word & Deduction' },
                  { id: 'action', label: 'Action' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLibraryFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    libraryFilter === tab.id
                      ? 'bg-[#6CC49E] border border-[#2B2825] text-[#2B2825]'
                      : 'bg-[#F1ECE3] text-[#6E685F] hover:text-[#2B2825]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-6 pt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-8">
              {filteredLibraryGames.map((g) => {
                const maxP = g.onlineMaxPlayers ?? g.maxPlayers;
                const exceeds = room.members.length > maxP;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      onSelectGame(g.id, room.gameConfig);
                      setInspectingGame(g);
                    }}
                    style={{ backgroundColor: g.surfaceTint }}
                    className="group relative text-left rounded-3xl border-2 border-[#2B2825]/20 hover:border-[#2B2825] px-4 pt-4 pb-3.5 flex flex-col justify-between gap-2.5 transition hover:-translate-y-0.5 cursor-pointer"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="-mt-8 w-16 h-16 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] shadow-sm flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                        <GameEmblemSvg gameId={g.id} size={46} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-display font-bold text-lg leading-tight truncate">
                            {g.title}
                          </h3>
                          {g.onlineOnly && (
                            <Sparkles className="w-3.5 h-3.5 text-[#4D2F84] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#6E685F] line-clamp-2 mt-0.5">
                          {g.tagline}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#2B2825]/10 text-[11px] font-bold flex items-center justify-between gap-2">
                      <span>
                        Up to {maxP}P {exceeds ? '· Cutoff' : g.onlineOnly ? '· Exclusive' : ''}
                      </span>
                      <span className="text-[#1E5E42] flex items-center gap-1">
                        <Play className="w-3 h-3 fill-current" />
                        <span>Info &amp; Play</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Info & Mode Configuration Modal (Synced to Online Room!) */}
      <GameInfoConfigModal
        game={inspectingGame}
        mode="online"
        playerCount={room?.members.length ?? 1}
        initialConfig={room?.gameConfig}
        onClose={() => setInspectingGame(null)}
        onStart={(config, wantsBot) => {
          const target = inspectingGame;
          setInspectingGame(null);
          setLibraryOpen(false);
          if (target) {
            launchOnlineSelection(target, config, Boolean(wantsBot));
          }
        }}
      />

      {/* Cutoff Selection Modal when Room Players > Selected Game Max */}
      {cutoffModal?.open && room && (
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
                  Player Cutoff ({checkedIds.length}/{cutoffModal.game.onlineMaxPlayers ?? cutoffModal.game.maxPlayers})
                </h2>
                <p className="text-xs text-[#6E685F] mt-1">
                  {cutoffModal.game.title} fits up to {cutoffModal.game.onlineMaxPlayers ?? cutoffModal.game.maxPlayers} players. Unchecked friends will spectate live in the spectator panel!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCutoffModal(null)}
                aria-label="Close cutoff modal"
                className="w-9 h-9 rounded-xl bg-[#F1ECE3] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2 max-h-[50dvh] overflow-y-auto">
              {room.members.map((m) => {
                const maxAllowed = cutoffModal.game.onlineMaxPlayers ?? cutoffModal.game.maxPlayers;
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
                          if (prev.length >= maxAllowed) return prev;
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
                const target = cutoffModal;
                setCutoffModal(null);
                onStartGame(checkedIds, false, target.config, target.game.id);
              }}
              className="w-full py-3.5 px-5 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-base cursor-pointer"
            >
              Launch with {checkedIds.length} Players &amp; {room.members.length - checkedIds.length} Spectators
            </button>
          </div>
        </div>
      )}

      {/* Discover Open (Whitelisted) Rooms Modal */}
      {discoverModalOpen && !room && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Discover Open Rooms"
          className="fixed inset-0 z-50 bg-[#2B2825]/45 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[85dvh] bg-[#FAF7F2] border-2 border-[#2B2825] rounded-3xl shadow-xl flex flex-col overflow-hidden animate-pico-pop">
            <div className="px-6 py-4 bg-[#F9F6EE] border-b border-[#2B2825]/15 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E5F7EE] border border-[#2B2825] flex items-center justify-center">
                  <Compass className="w-5 h-5 text-[#1E5E42]" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-xl">Discover Open Rooms</h2>
                  <p className="text-xs text-[#6E685F]">
                    Public whitelisted rooms hosted by players online right now
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onRefreshOpenRooms();
                  }}
                  disabled={loadingOpenRooms}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#F1ECE3]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingOpenRooms ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    setDiscoverModalOpen(false);
                    setPromptPasswordRoom(null);
                  }}
                  aria-label="Close open rooms"
                  className="w-9 h-9 rounded-xl bg-[#F1ECE3] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
              {loadingOpenRooms && openRooms.length === 0 ? (
                <div className="py-12 text-center text-sm font-semibold text-[#6E685F]">
                  Looking for open rooms...
                </div>
              ) : openRooms.length === 0 ? (
                <div className="py-10 px-4 text-center bg-[#F9F6EE] border border-[#2B2825]/15 rounded-2xl flex flex-col items-center gap-2">
                  <Globe className="w-8 h-8 text-[#6E685F]" />
                  <h3 className="font-display font-bold text-base">No Open Rooms Yet</h3>
                  <p className="text-xs text-[#6E685F] max-w-sm leading-relaxed">
                    Create a room with Whitelisted (Open) selected to show up here so players from anywhere can join!
                  </p>
                </div>
              ) : (
                openRooms.map((openRoom) => {
                  const gameInfo =
                    GAMES_CATALOG.find((g) => g.id === openRoom.gameId) || GAMES_CATALOG[0];
                  const hostTheme = getThemeForAvatar(openRoom.hostAvatar, 0);
                  const isPromptingPass = promptPasswordRoom === openRoom.code;

                  return (
                    <div
                      key={openRoom.code}
                      style={{ backgroundColor: hostTheme.soft }}
                      className="rounded-2xl border-2 border-[#2B2825] p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3 min-w-0">
                          <PicoBuddySvg
                            seat={0}
                            avatar={openRoom.hostAvatar}
                            size={42}
                            happy
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display font-bold text-base truncate">
                                {openRoom.hostName}&apos;s Room
                              </span>
                              <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-[#FFFDF8] border border-[#2B2825]/25">
                                {openRoom.code}
                              </span>
                              {openRoom.hasPassword && (
                                <span className="text-[11px] font-bold text-[#7D5708] flex items-center gap-1">
                                  <Lock className="w-3 h-3" />
                                  Password
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-[#6E685F] mt-0.5">
                              <GameEmblemSvg gameId={gameInfo.id} size={18} />
                              <span className="font-semibold text-[#2B2825]">
                                {gameInfo.title}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {openRoom.memberCount}/{openRoom.maxPlayers} Players
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{openRoom.started ? 'In Match' : 'In Lobby'}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={openRoom.memberCount >= openRoom.maxPlayers}
                          onClick={() => {
                            soundEngine.play('click');
                            if (openRoom.hasPassword && !isPromptingPass) {
                              setPromptPasswordRoom(openRoom.code);
                              setDiscoverPassword('');
                              return;
                            }
                            setDiscoverModalOpen(false);
                            onJoin(openRoom.code, activeAvatar.name, activeAvatar);
                          }}
                          className={`min-h-[42px] px-5 py-2 rounded-xl border-2 border-[#2B2825] font-display font-bold text-sm transition whitespace-nowrap ${
                            openRoom.memberCount >= openRoom.maxPlayers
                              ? 'bg-[#EFE9DD] text-[#6E685F] cursor-not-allowed'
                              : 'bg-[#6CC49E] text-[#2B2825] hover:brightness-95 cursor-pointer'
                          }`}
                        >
                          {openRoom.memberCount >= openRoom.maxPlayers
                            ? 'Full'
                            : openRoom.started
                              ? 'Spectate / Join'
                              : 'Join'}
                        </button>
                      </div>

                      {isPromptingPass && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            soundEngine.play('click');
                            setDiscoverModalOpen(false);
                            setPromptPasswordRoom(null);
                            onJoin(
                              openRoom.code,
                              activeAvatar.name,
                              activeAvatar,
                              discoverPassword,
                            );
                          }}
                          className="flex gap-2 pt-2 border-t border-[#2B2825]/15"
                        >
                          <input
                            type="text"
                            maxLength={20}
                            value={discoverPassword}
                            onChange={(e) => setDiscoverPassword(e.target.value)}
                            placeholder="Enter room password..."
                            aria-label="Password for selected room"
                            className="flex-1 px-3.5 py-2 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/30 text-xs font-bold focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 rounded-xl bg-[#F2C14E] border-2 border-[#2B2825] text-xs font-bold cursor-pointer"
                          >
                            Enter
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

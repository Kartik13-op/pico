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
} from 'lucide-react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import {
  Layout,
  LayoutContent,
  LayoutFooter,
} from '@astryxdesign/core/Layout';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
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
  onJoin: (
    code: string,
    name: string,
    avatar?: AvatarProfile,
    password?: string,
  ) => void;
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

function formatConfigSummary(
  gameId: GameId,
  cfg?: GameMatchConfig,
): string | null {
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
  const [libraryFilter, setLibraryFilter] = useState<
    'all' | 'exclusive' | 'party' | 'board' | 'word' | 'action'
  >('all');
  const [inspectingGame, setInspectingGame] = useState<GameCatalogItem | null>(
    null,
  );
  const [cutoffModal, setCutoffModal] = useState<{
    open: boolean;
    game: GameCatalogItem;
    config?: GameMatchConfig;
  } | null>(null);
  const [discoverModalOpen, setDiscoverModalOpen] = useState(false);
  const [promptPasswordRoom, setPromptPasswordRoom] = useState<string | null>(
    null,
  );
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

  const currentCfgSummary = room
    ? formatConfigSummary(selectedGame.id, room.gameConfig)
    : null;

  return (
    <div className="min-h-screen w-full bg-white text-[#14171A] flex flex-col overflow-x-hidden">
      {/* Minimal Console Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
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

          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            Online Room
          </h1>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            label="Terms & EULA"
            variant="ghost"
            size="sm"
            icon={<FileText className="w-4 h-4" />}
            onClick={() => {
              soundEngine.play('click');
              onOpenLegalDocs();
            }}
          />

          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onOpenAvatarStudio();
            }}
            className="console-btn console-btn-ghost h-10 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <PicoBuddySvg
              seat={myMember?.seat ?? 0}
              avatar={displayedAvatar}
              size={22}
              happy
            />
            <Paintbrush className="w-3.5 h-3.5 text-[#5C6570]" />
            <span>Edit Avatar</span>
          </button>
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 flex-1 flex flex-col gap-5">
        {error && (
          <p
            role="alert"
            className="text-xs font-semibold text-[#9E3331] bg-[#FCE8E6] border border-[#F5C2C0] px-4 py-3 rounded-2xl"
          >
            {error}
          </p>
        )}

        {!room ? (
          /* Clean Minimal Pre-Room Host / Join Console */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch my-auto pb-8">
            <section className="lg:col-span-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="flex flex-col items-center text-center gap-3 pt-2">
                <div className="relative flex items-center justify-center p-2">
                  <div
                    className="absolute bottom-1 w-24 h-4 rounded-full blur-md opacity-35"
                    style={{
                      backgroundColor: getThemeForAvatar(activeAvatar, 0).solid,
                    }}
                  />
                  <PicoBuddySvg
                    seat={0}
                    avatar={activeAvatar}
                    size={110}
                    happy
                    className="animate-pico-bob relative z-10"
                  />
                </div>
                <div>
                  <span className="text-xs font-medium text-[#5C6570]">
                    Your Online Profile
                  </span>
                  <h2 className="font-display font-bold text-2xl mt-0.5">
                    {activeAvatar.name}
                  </h2>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="online-nickname"
                  className="text-xs font-bold text-[#14171A]"
                >
                  Display Name
                </label>
                <input
                  id="online-nickname"
                  type="text"
                  maxLength={14}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Player 1"
                  className="w-full px-4 py-3 rounded-2xl bg-white border border-[#D8DCE3] focus:border-[#14171A] text-sm font-bold focus:outline-none"
                />
              </div>
            </section>

            <section className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Host Room Panel */}
              <div className="console-surface rounded-3xl p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-col gap-4">
                  <div>
                    <h2 className="font-display font-bold text-xl text-[#14171A]">
                      Create a Room
                    </h2>
                    <p className="text-xs text-[#5C6570] mt-1 leading-relaxed">
                      Host up to 7 players for Draw &amp; Tell, Secret Spy, Caption Clash, 7P Sub Hunt, and more.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-bold text-[#14171A]">
                      Room Visibility
                    </span>
                    <SegmentedControl
                      label="Room visibility"
                      size="sm"
                      layout="fill"
                      value={isPrivate ? 'private' : 'whitelisted'}
                      onChange={(val) => {
                        soundEngine.play('click');
                        setIsPrivate(val === 'private');
                      }}
                    >
                      <SegmentedControlItem
                        value="whitelisted"
                        label="Whitelisted"
                        icon={<Globe className="w-3.5 h-3.5" />}
                      />
                      <SegmentedControlItem
                        value="private"
                        label="Private"
                        icon={<Lock className="w-3.5 h-3.5" />}
                      />
                    </SegmentedControl>
                    <p className="text-[11px] text-[#5C6570]">
                      {isPrivate
                        ? 'Hidden from discovery — friends join using your room code.'
                        : 'Listed in Discover Open Rooms so anyone can join.'}
                    </p>
                  </div>

                  <input
                    type="text"
                    maxLength={20}
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    placeholder="Optional Password"
                    aria-label="Optional room password"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F7F8FA] border border-[#E4E7EC] focus:bg-white focus:border-[#14171A] text-xs font-semibold focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('pop');
                    onCreate(
                      activeAvatar.name,
                      'drawphone',
                      activeAvatar,
                      isPrivate,
                      roomPassword,
                    );
                  }}
                  className="console-btn console-btn-emerald h-12 px-5 rounded-2xl font-display font-bold text-base cursor-pointer"
                >
                  Create {isPrivate ? 'Private' : 'Whitelisted'} Room
                </button>
              </div>

              {/* Join / Discover Room Panel */}
              <div className="console-surface rounded-3xl p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-xl text-[#14171A]">
                        Join or Browse
                      </h2>
                      <p className="text-xs text-[#5C6570] mt-1 leading-relaxed">
                        Enter a 6-character code or explore public rooms.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setDiscoverModalOpen(true);
                      onRefreshOpenRooms();
                    }}
                    className="console-btn console-btn-ghost h-11 px-4 rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-[#3B82F6]" />
                    <span>Discover Open Rooms</span>
                  </button>

                  <form
                    id="join-room-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!joinCode.trim()) return;
                      soundEngine.play('pop');
                      onJoin(
                        joinCode,
                        activeAvatar.name,
                        activeAvatar,
                        joinPassword,
                      );
                    }}
                    className="flex flex-col gap-2.5"
                  >
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) =>
                        setJoinCode(e.target.value.toUpperCase())
                      }
                      placeholder="ENTER CODE"
                      aria-label="Room code"
                      className="w-full px-4 py-3 rounded-2xl bg-[#F7F8FA] border border-[#E4E7EC] focus:bg-white focus:border-[#14171A] font-mono font-bold text-base tracking-widest uppercase focus:outline-none"
                    />
                    <input
                      type="text"
                      maxLength={20}
                      value={joinPassword}
                      onChange={(e) => setJoinPassword(e.target.value)}
                      placeholder="Room Password (if required)"
                      aria-label="Room password if required"
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#F7F8FA] border border-[#E4E7EC] focus:bg-white focus:border-[#14171A] text-xs font-semibold focus:outline-none"
                    />
                  </form>
                </div>

                <button
                  type="submit"
                  form="join-room-form"
                  className="console-btn console-btn-sky h-12 px-5 rounded-2xl font-display font-bold text-base cursor-pointer"
                >
                  Join Room
                </button>
              </div>
            </section>
          </div>
        ) : (
          /* Active Room Lobby */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pb-10">
            <div className="lg:col-span-8 flex flex-col gap-5">
              {/* Room Header Strip */}
              <div className="console-surface rounded-3xl p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6570]">
                        Room Code
                      </div>
                      <div className="font-mono font-bold text-3xl tracking-widest leading-none mt-1 text-[#14171A]">
                        {room.code}
                      </div>
                    </div>
                    <Button
                      label={copied ? 'Copied' : 'Copy Code'}
                      variant="secondary"
                      size="sm"
                      icon={
                        copied ? (
                          <Check className="w-3.5 h-3.5 text-[#1E8E5A]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )
                      }
                      onClick={handleCopy}
                    />
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        onToggleReady();
                      }}
                      className={`console-btn h-10 px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                        myMember?.ready
                          ? 'console-btn-emerald'
                          : 'console-btn-ghost'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>{myMember?.ready ? 'Ready' : 'Mark Ready'}</span>
                    </button>

                    <Button
                      label="Leave Room"
                      variant="destructive"
                      size="md"
                      onClick={() => {
                        soundEngine.play('click');
                        onLeave();
                      }}
                    />
                  </div>
                </div>

                <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F0F2F5]">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#5C6570]">
                    {room.isPrivate ? (
                      <>
                        <Lock className="w-3.5 h-3.5 text-[#B45309]" />
                        <span>Private · Joinable by Room Code only</span>
                      </>
                    ) : (
                      <>
                        <Globe className="w-3.5 h-3.5 text-[#1E8E5A]" />
                        <span>Whitelisted · Listed in Discover Open Rooms</span>
                      </>
                    )}
                    {room.hasPassword && <span>· Password Protected</span>}
                  </div>

                  {isHost && onTogglePrivate && (
                    <SegmentedControl
                      label="Room visibility toggle"
                      size="sm"
                      value={room.isPrivate ? 'private' : 'whitelisted'}
                      onChange={(val) => {
                        soundEngine.play('click');
                        onTogglePrivate(val === 'private');
                      }}
                    >
                      <SegmentedControlItem
                        value="whitelisted"
                        label="Whitelisted"
                        icon={<Globe className="w-3.5 h-3.5" />}
                      />
                      <SegmentedControlItem
                        value="private"
                        label="Private"
                        icon={<Lock className="w-3.5 h-3.5" />}
                      />
                    </SegmentedControl>
                  )}
                </div>
              </div>

              {/* Connected Players Grid (up to 7) */}
              <div className="console-surface rounded-3xl p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6570]">
                  <span className="flex items-center gap-1.5 font-semibold text-[#14171A]">
                    <Users className="w-4 h-4 text-[#5C6570]" />
                    <span>Connected Players ({room.members.length}/7)</span>
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums font-medium">
                      {room.members.filter((m) => m.ready).length}/
                      {room.members.length} Ready
                    </span>
                    <Button
                      label="Change Color / Shape"
                      variant="secondary"
                      size="sm"
                      icon={<Paintbrush className="w-3.5 h-3.5" />}
                      onClick={() => {
                        soundEngine.play('click');
                        onOpenAvatarStudio();
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {room.members.map((m) => {
                    const theme = getThemeForAvatar(m.avatar, m.seat);
                    const memberIsHost = m.id === room.hostId;
                    const isMe = m.id === clientId;
                    return (
                      <div
                        key={m.id}
                        style={{ backgroundColor: theme.soft }}
                        className={`rounded-2xl p-3.5 flex flex-col items-center text-center gap-1.5 relative border transition-transform ${
                          isMe
                            ? 'border-[#14171A] ring-1 ring-[#14171A]/30'
                            : 'border-black/5'
                        }`}
                      >
                        {memberIsHost && (
                          <span
                            title="Host"
                            className="absolute top-2.5 left-2.5 text-[#B45309]"
                          >
                            <Crown className="w-4 h-4 fill-[#F5B427]" />
                          </span>
                        )}
                        <PicoBuddySvg
                          seat={m.seat}
                          avatar={m.avatar}
                          size={54}
                          happy={m.ready}
                        />
                        <span className="font-display font-bold text-sm text-[#14171A] truncate max-w-full">
                          {m.avatar?.name || m.name}
                          {isMe ? ' (You)' : ''}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            m.ready ? 'text-[#1E8E5A]' : 'text-[#5C6570]'
                          }`}
                        >
                          {m.ready ? 'Ready' : 'Waiting'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Play Launch Panel */}
              <div className="console-surface rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div
                      style={{ backgroundColor: selectedGame.surfaceTint }}
                      className="w-16 h-16 rounded-2xl border border-[#E4E7EC] flex items-center justify-center shrink-0"
                    >
                      <GameEmblemSvg gameId={selectedGame.id} size={46} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C6570]">
                        Selected Game{' '}
                        {currentCfgSummary ? `· ${currentCfgSummary}` : ''}
                      </div>
                      <h2 className="font-display font-bold text-2xl text-[#14171A] leading-tight">
                        {selectedGame.title}
                      </h2>
                      <p className="text-xs text-[#5C6570] mt-0.5">
                        {selectedGame.playerLabel} · Max {gameOnlineMax}{' '}
                        players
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
                      className="console-btn console-btn-emerald h-13 px-5 rounded-2xl font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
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
                      className="console-btn console-btn-ghost h-13 px-5 rounded-2xl font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Start {selectedGame.title}</span>
                    </button>
                  </div>
                ) : (
                  <div className="w-full py-3.5 px-6 rounded-2xl bg-[#F7F8FA] border border-[#E4E7EC] text-center text-xs font-semibold text-[#5C6570]">
                    Waiting for host to pick a game and start the match...
                  </div>
                )}
              </div>
            </div>

            {/* Right: Room Chat */}
            <aside className="lg:col-span-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3 min-h-[380px] max-h-[680px]">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#E4E7EC]">
                <h2 className="font-display font-bold text-base flex items-center gap-2 text-[#14171A]">
                  <MessageSquare className="w-4 h-4 text-[#5C6570]" />
                  <span>Room Chat</span>
                </h2>
                <span className="text-[11px] font-medium text-[#5C6570] tabular-nums">
                  {room.chat?.length || 0} messages
                </span>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
                {!room.chat || room.chat.length === 0 ? (
                  <p className="text-xs text-[#5C6570] my-auto text-center px-4">
                    Say hello while everyone joins the lobby.
                  </p>
                ) : (
                  room.chat.map((c) => {
                    const t = getThemeForAvatar(c.avatar, c.seat);
                    const isMine = c.senderId === clientId;
                    return (
                      <div
                        key={c.id}
                        style={{
                          backgroundColor: isMine ? t.soft : '#FFFFFF',
                        }}
                        className="rounded-2xl border border-[#E4E7EC] px-3 py-2 flex items-start gap-2"
                      >
                        <PicoBuddySvg
                          seat={c.seat}
                          avatar={c.avatar}
                          size={24}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="text-[11px] font-bold"
                            style={{ color: t.ink }}
                          >
                            {c.senderName}
                          </div>
                          <p className="text-xs text-[#14171A] break-words leading-snug">
                            {c.text}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={submitChat}
                className="flex gap-2 pt-2 border-t border-[#E4E7EC]"
              >
                <input
                  type="text"
                  maxLength={240}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write a message..."
                  aria-label="Chat message"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-[#D8DCE3] text-xs font-medium focus:outline-none focus:border-[#14171A]"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="console-btn console-btn-emerald px-3.5 py-2.5 rounded-xl flex items-center justify-center cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </aside>
          </div>
        )}
      </main>

      {/* Host Online Game Library Dialog */}
      <Dialog
        isOpen={Boolean(libraryOpen && room && isHost)}
        onOpenChange={(open) => {
          if (!open) {
            soundEngine.play('click');
            setLibraryOpen(false);
          }
        }}
        width={920}
        maxHeight="88dvh"
      >
        {room && (
          <Layout
            header={
              <DialogHeader
                title="Online Game Library"
                subtitle={`Choose a game and customize options for your ${room.members.length} connected players`}
                onOpenChange={(open) => {
                  if (!open) {
                    soundEngine.play('click');
                    setLibraryOpen(false);
                  }
                }}
                hasDivider
              />
            }
            content={
              <LayoutContent>
                <div className="flex flex-col gap-5 py-1">
                  <div className="overflow-x-auto pb-1">
                    <SegmentedControl
                      label="Filter online games"
                      size="sm"
                      value={libraryFilter}
                      onChange={(val) => {
                        soundEngine.play('click');
                        setLibraryFilter(
                          val as
                            | 'all'
                            | 'exclusive'
                            | 'party'
                            | 'board'
                            | 'word'
                            | 'action',
                        );
                      }}
                    >
                      <SegmentedControlItem value="all" label="All Online" />
                      <SegmentedControlItem
                        value="exclusive"
                        label="Exclusives"
                      />
                      <SegmentedControlItem value="party" label="Party" />
                      <SegmentedControlItem value="board" label="Board" />
                      <SegmentedControlItem value="word" label="Word" />
                      <SegmentedControlItem value="action" label="Action" />
                    </SegmentedControl>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                          className="console-tile group text-left rounded-2xl bg-white border border-[#E4E7EC] hover:border-[#CBD2DC] p-4 flex flex-col justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-start gap-3">
                            <div
                              style={{ backgroundColor: g.surfaceTint }}
                              className="w-12 h-12 rounded-xl border border-[#E4E7EC]/80 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform"
                            >
                              <GameEmblemSvg gameId={g.id} size={36} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <h3 className="font-display font-bold text-base text-[#14171A] leading-tight truncate">
                                  {g.title}
                                </h3>
                                {g.onlineOnly && (
                                  <Sparkles className="w-3.5 h-3.5 text-[#6D28D9] shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-[#5C6570] line-clamp-2 mt-1">
                                {g.tagline}
                              </p>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-[#F0F2F5] text-[11px] font-medium text-[#5C6570] flex items-center justify-between gap-2">
                            <span>
                              Up to {maxP}P{' '}
                              {exceeds
                                ? '· Cutoff'
                                : g.onlineOnly
                                  ? '· Exclusive'
                                  : ''}
                            </span>
                            <span className="text-[#1E8E5A] font-bold flex items-center gap-1">
                              <Play className="w-3 h-3 fill-current" />
                              <span>Select</span>
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </LayoutContent>
            }
          />
        )}
      </Dialog>

      {/* Info & Mode Configuration Modal (Synced to Online Room) */}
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

      {/* Player Cutoff Dialog */}
      <Dialog
        isOpen={Boolean(cutoffModal?.open && room)}
        onOpenChange={(open) => {
          if (!open) setCutoffModal(null);
        }}
        width={460}
      >
        {cutoffModal && room && (
          <Layout
            header={
              <DialogHeader
                title={`Player Cutoff (${checkedIds.length}/${cutoffModal.game.onlineMaxPlayers ?? cutoffModal.game.maxPlayers})`}
                subtitle={`${cutoffModal.game.title} fits up to ${cutoffModal.game.onlineMaxPlayers ?? cutoffModal.game.maxPlayers} players. Unchecked friends spectate live.`}
                onOpenChange={(open) => {
                  if (!open) setCutoffModal(null);
                }}
                hasDivider
              />
            }
            content={
              <LayoutContent>
                <div className="flex flex-col gap-2 py-1">
                  {room.members.map((m) => {
                    const maxAllowed =
                      cutoffModal.game.onlineMaxPlayers ??
                      cutoffModal.game.maxPlayers;
                    const isSelected = checkedIds.includes(m.id);
                    const theme = getThemeForAvatar(m.avatar, m.seat);
                    return (
                      <label
                        key={m.id}
                        style={{
                          backgroundColor: isSelected ? theme.soft : '#F7F8FA',
                        }}
                        className={`px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition ${
                          isSelected
                            ? 'border-[#14171A]'
                            : 'border-[#E4E7EC] opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PicoBuddySvg
                            seat={m.seat}
                            avatar={m.avatar}
                            size={32}
                            happy={isSelected}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate">
                              {m.avatar?.name || m.name}
                            </div>
                            <div className="text-[11px] font-medium text-[#5C6570]">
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
                          className="w-5 h-5 accent-[#29B377]"
                        />
                      </label>
                    );
                  })}
                </div>
              </LayoutContent>
            }
            footer={
              <LayoutFooter hasDivider>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('pop');
                    const target = cutoffModal;
                    setCutoffModal(null);
                    onStartGame(
                      checkedIds,
                      false,
                      target.config,
                      target.game.id,
                    );
                  }}
                  className="console-btn console-btn-emerald w-full h-11 px-5 rounded-xl font-display font-bold text-sm cursor-pointer"
                >
                  Launch with {checkedIds.length} Players &amp;{' '}
                  {room.members.length - checkedIds.length} Spectators
                </button>
              </LayoutFooter>
            }
          />
        )}
      </Dialog>

      {/* Discover Open (Whitelisted) Rooms Dialog */}
      <Dialog
        isOpen={Boolean(discoverModalOpen && !room)}
        onOpenChange={(open) => {
          if (!open) {
            soundEngine.play('click');
            setDiscoverModalOpen(false);
            setPromptPasswordRoom(null);
          }
        }}
        width={640}
        maxHeight="85dvh"
      >
        <Layout
          header={
            <DialogHeader
              title="Discover Open Rooms"
              subtitle="Public whitelisted rooms hosted by players online right now"
              endContent={
                <Button
                  label="Refresh"
                  variant="secondary"
                  size="sm"
                  icon={
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loadingOpenRooms ? 'animate-spin' : ''}`}
                    />
                  }
                  onClick={() => {
                    soundEngine.play('click');
                    onRefreshOpenRooms();
                  }}
                  isDisabled={loadingOpenRooms}
                />
              }
              onOpenChange={(open) => {
                if (!open) {
                  soundEngine.play('click');
                  setDiscoverModalOpen(false);
                  setPromptPasswordRoom(null);
                }
              }}
              hasDivider
            />
          }
          content={
            <LayoutContent>
              <div className="flex flex-col gap-3 py-1">
                {loadingOpenRooms && openRooms.length === 0 ? (
                  <div className="py-12 text-center text-sm font-medium text-[#5C6570]">
                    Looking for open rooms...
                  </div>
                ) : openRooms.length === 0 ? (
                  <EmptyState
                    icon={<Globe className="w-8 h-8" />}
                    title="No Open Rooms Yet"
                    description="Create a room with Whitelisted selected to show up here so players from anywhere can join."
                  />
                ) : (
                  openRooms.map((openRoom) => {
                    const gameInfo =
                      GAMES_CATALOG.find((g) => g.id === openRoom.gameId) ||
                      GAMES_CATALOG[0];
                    const hostTheme = getThemeForAvatar(
                      openRoom.hostAvatar,
                      0,
                    );
                    const isPromptingPass =
                      promptPasswordRoom === openRoom.code;

                    return (
                      <div
                        key={openRoom.code}
                        style={{ backgroundColor: hostTheme.soft }}
                        className="rounded-2xl border border-[#E4E7EC] p-4 flex flex-col gap-3"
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
                                <span className="font-display font-bold text-base text-[#14171A] truncate">
                                  {openRoom.hostName}&apos;s Room
                                </span>
                                <span className="font-mono font-bold text-xs text-[#5C6570]">
                                  #{openRoom.code}
                                </span>
                                {openRoom.hasPassword && (
                                  <span className="text-[11px] font-semibold text-[#B45309] flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    Password
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-xs text-[#5C6570] mt-0.5">
                                <GameEmblemSvg
                                  gameId={gameInfo.id}
                                  size={16}
                                />
                                <span className="font-semibold text-[#14171A]">
                                  {gameInfo.title}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {openRoom.memberCount}/{openRoom.maxPlayers}{' '}
                                  Players
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {openRoom.started ? 'In Match' : 'In Lobby'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={
                              openRoom.memberCount >= openRoom.maxPlayers
                            }
                            onClick={() => {
                              soundEngine.play('click');
                              if (openRoom.hasPassword && !isPromptingPass) {
                                setPromptPasswordRoom(openRoom.code);
                                setDiscoverPassword('');
                                return;
                              }
                              setDiscoverModalOpen(false);
                              onJoin(
                                openRoom.code,
                                activeAvatar.name,
                                activeAvatar,
                              );
                            }}
                            className={`console-btn h-10 px-5 rounded-xl font-display font-bold text-sm whitespace-nowrap ${
                              openRoom.memberCount >= openRoom.maxPlayers
                                ? 'bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed shadow-none'
                                : 'console-btn-emerald cursor-pointer'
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
                            className="flex gap-2 pt-2 border-t border-black/10"
                          >
                            <input
                              type="text"
                              maxLength={20}
                              value={discoverPassword}
                              onChange={(e) =>
                                setDiscoverPassword(e.target.value)
                              }
                              placeholder="Enter room password..."
                              aria-label="Password for selected room"
                              className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-[#D8DCE3] text-xs font-bold focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="console-btn console-btn-amber px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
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
            </LayoutContent>
          }
        />
      </Dialog>
    </div>
  );
};

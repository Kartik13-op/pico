import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { soundEngine } from '@/src/audio/soundEngine';
import { DashboardView } from '@/src/components/DashboardView';
import { AvatarStudioView } from '@/src/components/AvatarStudioView';
import { CoopLibraryView } from '@/src/components/CoopLibraryView';
import { OnlineRoomView } from '@/src/components/OnlineRoomView';
import { InGameChatDrawer, SpectatorEnclosedView } from '@/src/components/OnlineOverlayWidgets';
import { useOnlineRoom } from '@/src/hooks/useOnlineRoom';
import {
  buildDirectMatchSetup,
  DashboardSquadPrefs,
  loadSavedAvatars,
  loadSquadPrefs,
  saveCustomAvatars,
  saveSquadPrefs,
} from '@/src/utils/avatarStore';
import {
  AvatarProfile,
  DEFAULT_SEAT_AVATARS,
  GAMES_CATALOG,
  GameCatalogItem,
  GameId,
  MatchSetupConfig,
} from '@/src/types/pico';
import { WordyGame } from '@/src/games/WordyGame';
import { ChessGame } from '@/src/games/ChessGame';
import { LudoGame } from '@/src/games/LudoGame';
import { CarromGame } from '@/src/games/CarromGame';
import { ArcheryGame } from '@/src/games/ArcheryGame';
import { SumoBumpGame } from '@/src/games/SumoBumpGame';
import { ColorSplashGame } from '@/src/games/ColorSplashGame';
import { TankMazeGame } from '@/src/games/TankMazeGame';
import { EmojiMemoryGame } from '@/src/games/EmojiMemoryGame';
import { AirHockeyGame } from '@/src/games/AirHockeyGame';
import { PoolGame } from '@/src/games/PoolGame';
import { FlappyDuelGame } from '@/src/games/FlappyDuelGame';
import { SubHuntGame } from '@/src/games/SubHuntGame';
import { DrawPhoneGame } from '@/src/games/DrawPhoneGame';

type ScreenView = 'dashboard' | 'avatar-studio' | 'coop-library' | 'online-room' | 'game';

const DEFAULT_SETUP: MatchSetupConfig = {
  humanCount: 2,
  botCount: 0,
  teamMode: 'ffa',
  inputMode: 'keyboard',
};

export default function App() {
  const [view, setView] = useState<ScreenView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'game';
    }
    return 'dashboard';
  });
  const [returnFromStudio, setReturnFromStudio] = useState<'dashboard' | 'online-room'>('dashboard');
  const [studioSeat, setStudioSeat] = useState<number>(0);

  const [activeGame, setActiveGame] = useState<GameId | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'sumo';
    }
    return null;
  });
  const [activeSetup, setActiveSetup] = useState<MatchSetupConfig>(DEFAULT_SETUP);

  const [musicOn, setMusicOn] = useState(false);
  const [sfxOn, setSfxOn] = useState(true);
  const [savedAvatars, setSavedAvatars] = useState<AvatarProfile[]>(() => loadSavedAvatars());
  const [squadPrefs, setSquadPrefs] = useState<DashboardSquadPrefs>(() => loadSquadPrefs());

  const online = useOnlineRoom((startedGameId, startedRoom) => {
    const activeHumans = Math.max(1, startedRoom.activePlayerIds?.length || startedRoom.members.length);
    const botCount = startedRoom.botSeats?.length || 0;
    setActiveSetup({
      humanCount: activeHumans,
      botCount,
      teamMode: 'ffa',
      inputMode: 'touch',
    });
    setActiveGame(startedGameId);
    setView('game');
  });

  useEffect(() => {
    if (view !== 'game' || !activeGame) {
      document.body.dataset.state = 'title';
    }
  }, [activeGame, view]);

  useEffect(() => {
    if (view === 'game' && online.room && !online.room.started) {
      setActiveGame(null);
      setView('online-room');
    }
  }, [online.room, view]);

  const handleToggleMusic = useCallback(() => {
    soundEngine.unlock();
    setMusicOn((prev) => {
      const next = !prev;
      soundEngine.setMusic(next);
      return next;
    });
  }, []);

  const handleToggleSfx = useCallback(() => {
    soundEngine.unlock();
    setSfxOn((prev) => {
      const next = !prev;
      soundEngine.setSfx(next);
      return next;
    });
  }, []);

  const handleUpdateSquadPrefs = useCallback((next: DashboardSquadPrefs) => {
    setSquadPrefs(next);
    saveSquadPrefs(next);
  }, []);

  const handleLaunchCoopGame = useCallback(
    (game: GameCatalogItem) => {
      soundEngine.unlock();
      online.leaveRoom();
      const setup = buildDirectMatchSetup(
        game.id,
        game.minPlayers,
        game.maxPlayers,
        game.supportsBots,
        game.supportsTeams,
        squadPrefs,
        savedAvatars,
      );
      setActiveSetup(setup);
      setActiveGame(game.id);
      setView('game');
    },
    [online, savedAvatars, squadPrefs],
  );

  const {
    room: onlineRoom,
    isHost: onlineIsHost,
    mySeat: onlineMySeat,
    incomingAction: onlineIncomingAction,
    sendGameAction: onlineSendGameAction,
    sendSpectatorSnapshot: onlineSendSpectatorSnapshot,
    backToLobby: onlineBackToLobby,
  } = online;

  const exitActiveGame = useCallback(() => {
    if (onlineRoom) {
      onlineBackToLobby();
      setActiveGame(null);
      setView('online-room');
      return;
    }
    setActiveGame(null);
    setView('coop-library');
  }, [onlineBackToLobby, onlineRoom]);

  const onlineBridge = useMemo(() => {
    if (!onlineRoom || !activeGame) return undefined;
    const memberAvatars: Record<number, AvatarProfile> = {};
    const activeIdSet = new Set(onlineRoom.activePlayerIds || []);
    const activeMembers =
      activeIdSet.size > 0
        ? onlineRoom.members.filter((m) => activeIdSet.has(m.id))
        : onlineRoom.members;

    for (const m of activeMembers) {
      memberAvatars[m.seat] =
        m.avatar ||
        savedAvatars[m.seat % 4] ||
        DEFAULT_SEAT_AVATARS[m.seat % DEFAULT_SEAT_AVATARS.length];
    }
    for (const bSeat of onlineRoom.botSeats || []) {
      const base = DEFAULT_SEAT_AVATARS[bSeat % DEFAULT_SEAT_AVATARS.length];
      memberAvatars[bSeat] = {
        name: `${base.name} Bot`,
        colorIndex: base.colorIndex,
        shape: 'star',
        isBot: true,
      };
    }

    return {
      enabled: true,
      isHost: onlineIsHost,
      mySeat: onlineMySeat,
      memberSeats: activeMembers.map((m) => m.seat),
      botSeats: onlineRoom.botSeats || [],
      memberAvatars,
      sendAction: (action: unknown) => onlineSendGameAction(activeGame, action),
      incomingAction:
        onlineIncomingAction && onlineIncomingAction.gameId === activeGame
          ? { seq: onlineIncomingAction.seq, action: onlineIncomingAction.action }
          : null,
      sendSpectatorSnapshot: onlineSendSpectatorSnapshot,
    };
  }, [
    activeGame,
    onlineIncomingAction,
    onlineIsHost,
    onlineMySeat,
    onlineRoom,
    onlineSendGameAction,
    onlineSendSpectatorSnapshot,
    savedAvatars,
  ]);

  // 1. Active Gameplay or Enclosed Spectator View
  if (view === 'game' && activeGame) {
    const gameMeta = GAMES_CATALOG.find((g) => g.id === activeGame);

    if (online.room && online.isSpectator) {
      return (
        <SpectatorEnclosedView
          room={online.room}
          clientId={online.clientId}
          gameTitle={gameMeta?.title || 'Pico Match'}
          onSendChat={online.sendChat}
          onExit={exitActiveGame}
        />
      );
    }

    const shared = {
      setup: activeSetup,
      onExit: exitActiveGame,
      musicOn,
      sfxOn,
      onToggleMusic: handleToggleMusic,
      onToggleSfx: handleToggleSfx,
    };

    const renderGame = () => {
      switch (activeGame) {
        case 'drawphone':
          return (
            <DrawPhoneGame
              room={online.room}
              clientId={online.clientId}
              isHost={online.isHost}
              drawPhoneState={online.drawPhoneState}
              onSubmitPrompt={online.drawPhoneSubmitPrompt}
              onForceDraw={online.drawPhoneForceDraw}
              onSubmitDrawing={online.drawPhoneSubmitDrawing}
              onForceReveal={online.drawPhoneForceReveal}
              onExit={exitActiveGame}
              musicOn={musicOn}
              sfxOn={sfxOn}
              onToggleMusic={handleToggleMusic}
              onToggleSfx={handleToggleSfx}
            />
          );
        case 'wordy':
          return (
            <WordyGame
              {...shared}
              onlineRole={
                online.room
                  ? {
                      enabled: true,
                      isHost: online.isHost,
                      mySeat: online.mySeat,
                      wordyState: online.wordyState,
                      myBoard: online.wordyMyBoard,
                      invalidMsg: online.wordyInvalidMsg,
                      onSetupWord: online.wordySetupWord,
                      onSubmitGuess: online.wordySubmitGuess,
                      onForceResults: online.wordyForceResults,
                    }
                  : undefined
              }
            />
          );
        case 'chess':
          return <ChessGame {...shared} onlineRole={onlineBridge} />;
        case 'ludo':
          return <LudoGame {...shared} onlineRole={onlineBridge} />;
        case 'carrom':
          return <CarromGame {...shared} onlineRole={onlineBridge} />;
        case 'archery':
          return <ArcheryGame {...shared} onlineRole={onlineBridge} />;
        case 'sumo':
          return <SumoBumpGame {...shared} onlineRole={onlineBridge} />;
        case 'splash':
          return <ColorSplashGame {...shared} onlineRole={onlineBridge} />;
        case 'tanks':
          return <TankMazeGame {...shared} onlineRole={onlineBridge} />;
        case 'memory':
          return <EmojiMemoryGame {...shared} onlineRole={onlineBridge} />;
        case 'hockey':
          return <AirHockeyGame {...shared} />;
        case 'pool':
          return <PoolGame {...shared} />;
        case 'flappy':
          return <FlappyDuelGame {...shared} />;
        case 'subhunt':
          return <SubHuntGame {...shared} onlineRole={onlineBridge} />;
      }
    };

    return (
      <>
        {renderGame()}
        {online.room && (
          <InGameChatDrawer
            room={online.room}
            clientId={online.clientId}
            onSendChat={online.sendChat}
          />
        )}
      </>
    );
  }

  // 2. Widened Edit Avatar Studio Screen
  if (view === 'avatar-studio') {
    return (
      <AvatarStudioView
        avatars={savedAvatars}
        initialSeat={studioSeat}
        onSave={(nextAvatars) => {
          setSavedAvatars(nextAvatars);
          saveCustomAvatars(nextAvatars);
          if (online.room && nextAvatars[0]) {
            online.updateAvatar(nextAvatars[0]);
          }
          setView(returnFromStudio);
        }}
        onBack={() => setView(returnFromStudio)}
      />
    );
  }

  // 3. Direct-Launch Co-op Game Library Screen
  if (view === 'coop-library') {
    return (
      <CoopLibraryView
        savedAvatars={savedAvatars}
        squadPrefs={squadPrefs}
        onBack={() => setView('dashboard')}
        onLaunchGame={handleLaunchCoopGame}
      />
    );
  }

  // 4. Online Room Screen (Host/Join, 7P Lobby, Ready, Cutoff, Live Text Chat)
  if (view === 'online-room') {
    return (
      <OnlineRoomView
        room={online.room}
        clientId={online.clientId}
        error={online.error}
        isHost={online.isHost}
        myAvatar={savedAvatars[0]}
        onBack={() => setView('dashboard')}
        onOpenAvatarStudio={() => {
          setStudioSeat(0);
          setReturnFromStudio('online-room');
          setView('avatar-studio');
        }}
        onCreate={online.createRoom}
        onJoin={online.joinRoom}
        onToggleReady={online.toggleReady}
        onTogglePrivate={online.togglePrivate}
        onSendChat={online.sendChat}
        onSelectGame={online.selectGame}
        onStartGame={online.startRoomGame}
        onLeave={online.leaveRoom}
      />
    );
  }

  // 5. Primary Dashboard Screen
  return (
    <DashboardView
      savedAvatars={savedAvatars}
      squadPrefs={squadPrefs}
      onUpdateSquadPrefs={handleUpdateSquadPrefs}
      onOpenAvatarStudio={(initialSeat = 0) => {
        setStudioSeat(initialSeat);
        setReturnFromStudio('dashboard');
        setView('avatar-studio');
      }}
      onOpenCoopLibrary={() => {
        online.leaveRoom();
        setView('coop-library');
      }}
      onOpenOnlineRoom={() => setView('online-room')}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={handleToggleMusic}
      onToggleSfx={handleToggleSfx}
      onlineRoomCode={online.room?.code}
    />
  );
}

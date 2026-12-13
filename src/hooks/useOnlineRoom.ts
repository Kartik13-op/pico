import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AvatarProfile,
  DrawPhoneRoomState,
  GameId,
  GameMatchConfig,
  OnlineRoom,
  OpenRoomSummary,
  QuipClashRoomState,
  SpectatorSnapshot,
  SpyAgentRoomState,
  WordyOnlineRoomState,
} from '@/src/types/pico';

const ROOM_SERVER_URL = import.meta.env.VITE_ROOM_SERVER_URL?.replace(/\/+$/, '');

export interface IncomingRoomAction {
  seq: number;
  seat: number;
  gameId: GameId;
  action: unknown;
}

export interface WordyMyBoardState {
  guesses: string[];
  rows: Array<Array<'correct' | 'present' | 'absent'>>;
  finished: boolean;
  won: boolean;
}

export function useOnlineRoom(onGameStarted: (gameId: GameId, room: OnlineRoom) => void) {
  const wsRef = useRef<WebSocket | null>(null);
  const wsRoomKeyRef = useRef<string | null>(null);
  const connectingRef = useRef<{ key: string; promise: Promise<WebSocket> } | null>(null);
  const seqRef = useRef(0);
  const actionListenersRef = useRef<Set<(act: IncomingRoomAction) => void>>(new Set());
  const onStartedRef = useRef(onGameStarted);
  onStartedRef.current = onGameStarted;

  const [connected, setConnected] = useState(false);
  const [clientId, setClientId] = useState<string>('');
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const [error, setError] = useState<string>('');
  const [incomingAction, setIncomingAction] = useState<IncomingRoomAction | null>(null);

  const [drawPhoneState, setDrawPhoneState] = useState<DrawPhoneRoomState | null>(null);
  const [wordyState, setWordyState] = useState<WordyOnlineRoomState | null>(null);
  const [wordyMyBoard, setWordyMyBoard] = useState<WordyMyBoardState | null>(null);
  const [wordyInvalidMsg, setWordyInvalidMsg] = useState<string>('');
  const [spyAgentState, setSpyAgentState] = useState<SpyAgentRoomState | null>(null);
  const [quipClashState, setQuipClashState] = useState<QuipClashRoomState | null>(null);
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [loadingOpenRooms, setLoadingOpenRooms] = useState(false);

  const subscribeActions = useCallback((cb: (act: IncomingRoomAction) => void) => {
    actionListenersRef.current.add(cb);
    return () => {
      actionListenersRef.current.delete(cb);
    };
  }, []);

  const ensureSocket = useCallback((roomCode?: string): Promise<WebSocket> => {
    const socketKey = ROOM_SERVER_URL ? roomCode?.trim().toUpperCase() || '' : 'same-origin';
    if (ROOM_SERVER_URL && !socketKey) {
      const connectionError = new Error('Enter a room code to connect to the room server.');
      setError(connectionError.message);
      return Promise.reject(connectionError);
    }

    if (
      wsRef.current?.readyState === WebSocket.OPEN &&
      wsRoomKeyRef.current === socketKey
    ) {
      return Promise.resolve(wsRef.current);
    }

    if (
      wsRef.current?.readyState === WebSocket.CONNECTING &&
      connectingRef.current?.key === socketKey
    ) {
      return connectingRef.current.promise;
    }

    wsRef.current?.close();
    setConnected(false);

    const socketUrl = ROOM_SERVER_URL
      ? `${ROOM_SERVER_URL.replace(/^http/, 'ws')}/ws/${encodeURIComponent(socketKey)}`
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;

    const promise = new Promise<WebSocket>((resolve, reject) => {
      const ws = new WebSocket(socketUrl);
      wsRef.current = ws;
      wsRoomKeyRef.current = socketKey;

      ws.onopen = () => {
        if (wsRef.current !== ws) {
          ws.close();
          reject(new Error('WebSocket connection was replaced.'));
          return;
        }
        connectingRef.current = null;
        setConnected(true);
        setError('');
        resolve(ws);
      };

      ws.onerror = () => {
        if (wsRef.current === ws) {
          setError('Could not connect to room server.');
          connectingRef.current = null;
        }
        reject(new Error('Could not connect to room server.'));
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          setConnected(false);
          connectingRef.current = null;
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          if (msg.type === 'welcome') {
            setClientId(msg.clientId);
          } else if (msg.type === 'room:state') {
            const nextRoom = msg.room as OnlineRoom;
            setRoom(nextRoom);
            setError('');
            if (!nextRoom.started) {
              setDrawPhoneState(null);
              setWordyState(null);
              setWordyMyBoard(null);
              setSpyAgentState(null);
              setQuipClashState(null);
              setIncomingAction(null);
            }
          } else if (msg.type === 'room:started') {
            const nextRoom = msg.room as OnlineRoom;
            setRoom(nextRoom);
            onStartedRef.current(msg.gameId as GameId, nextRoom);
          } else if (msg.type === 'room:spectator_update') {
            setRoom((prev) =>
              prev ? { ...prev, spectatorSnapshot: msg.snapshot as SpectatorSnapshot } : prev,
            );
          } else if (msg.type === 'room:action') {
            seqRef.current += 1;
            const act: IncomingRoomAction = {
              seq: seqRef.current,
              seat: msg.seat,
              gameId: msg.gameId,
              action: msg.action,
            };
            actionListenersRef.current.forEach((cb) => {
              try {
                cb(act);
              } catch {
                // ignore listener errors
              }
            });
            setIncomingAction(act);
          } else if (msg.type === 'drawphone:state') {
            setDrawPhoneState(msg.state as DrawPhoneRoomState);
          } else if (msg.type === 'wordy:state') {
            setWordyState(msg.state as WordyOnlineRoomState);
            setWordyMyBoard((msg.myBoard as WordyMyBoardState) || null);
            setWordyInvalidMsg('');
          } else if (msg.type === 'wordy:invalid') {
            setWordyInvalidMsg(String(msg.message || 'Invalid word'));
          } else if (msg.type === 'spyagent:state') {
            setSpyAgentState(msg.state as SpyAgentRoomState);
          } else if (msg.type === 'quipclash:state') {
            setQuipClashState(msg.state as QuipClashRoomState);
          } else if (msg.type === 'room:left') {
            setRoom(null);
            setDrawPhoneState(null);
            setWordyState(null);
            setWordyMyBoard(null);
            setSpyAgentState(null);
            setQuipClashState(null);
          } else if (msg.type === 'room:error') {
            setError(String(msg.message || 'Room error'));
          }
        } catch {
          // ignore malformed messages
        }
      };
    });

    connectingRef.current = { key: socketKey, promise };
    return promise;
  }, []);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  const sendRaw = useCallback((payload: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const createRoom = useCallback(
    async (
      name: string,
      gameId: GameId,
      avatar?: AvatarProfile,
      isPrivate = false,
      password = '',
    ) => {
      setError('');
      try {
        let roomCode: string | undefined;
        if (ROOM_SERVER_URL) {
          const response = await fetch(`${ROOM_SERVER_URL}/api/rooms`, { method: 'POST' });
          if (!response.ok) {
            throw new Error(`Could not allocate a room (HTTP ${response.status}).`);
          }
          const allocation = (await response.json()) as { code?: unknown };
          if (typeof allocation.code !== 'string' || !allocation.code) {
            throw new Error('Room server returned an invalid room code.');
          }
          roomCode = allocation.code;
        }

        const ws = await ensureSocket(roomCode);
        ws.send(
          JSON.stringify({
            type: 'room:create',
            name,
            gameId,
            avatar,
            isPrivate,
            password,
          }),
        );
      } catch (connectionError) {
        setError(
          connectionError instanceof Error
            ? connectionError.message
            : 'Could not create a room.',
        );
      }
    },
    [ensureSocket],
  );

  const togglePrivate = useCallback(
    (isPrivate: boolean, password?: string) =>
      sendRaw({ type: 'room:toggle_private', isPrivate, password }),
    [sendRaw],
  );

  const joinRoom = useCallback(
    async (code: string, name: string, avatar?: AvatarProfile, password = '') => {
      setError('');
      try {
        const roomCode = code.trim().toUpperCase();
        const ws = await ensureSocket(ROOM_SERVER_URL ? roomCode : undefined);
        ws.send(JSON.stringify({ type: 'room:join', code, name, avatar, password }));
      } catch (connectionError) {
        setError(
          connectionError instanceof Error
            ? connectionError.message
            : 'Could not join the room.',
        );
      }
    },
    [ensureSocket],
  );

  const updateAvatar = useCallback(
    (avatar: AvatarProfile) => sendRaw({ type: 'room:update_avatar', avatar }),
    [sendRaw],
  );

  const toggleReady = useCallback(
    (ready?: boolean) => sendRaw({ type: 'room:toggle_ready', ready }),
    [sendRaw],
  );

  const sendChat = useCallback(
    (text: string) => sendRaw({ type: 'room:chat', text }),
    [sendRaw],
  );

  const selectGame = useCallback(
    (gameId: GameId, gameConfig?: GameMatchConfig) =>
      sendRaw({ type: 'room:select_game', gameId, gameConfig }),
    [sendRaw],
  );

  const startRoomGame = useCallback(
    (selectedPlayerIds?: string[], fillBots = false, gameConfig?: GameMatchConfig, gameId?: GameId) =>
      sendRaw({ type: 'room:start', selectedPlayerIds, fillBots, gameConfig, gameId }),
    [sendRaw],
  );

  const leaveRoom = useCallback(() => {
    sendRaw({ type: 'room:leave' });
    setRoom(null);
    setDrawPhoneState(null);
    setWordyState(null);
    setWordyMyBoard(null);
    setSpyAgentState(null);
    setQuipClashState(null);
  }, [sendRaw]);

  const backToLobby = useCallback(() => sendRaw({ type: 'room:back_to_lobby' }), [sendRaw]);

  const sendGameAction = useCallback(
    (gameId: GameId, action: unknown) => sendRaw({ type: 'room:action', gameId, action }),
    [sendRaw],
  );

  const sendSpectatorSnapshot = useCallback(
    (snapshot: Omit<SpectatorSnapshot, 'updatedAt'>) =>
      sendRaw({ type: 'room:spectate_snapshot', snapshot }),
    [sendRaw],
  );

  // Draw & Tell actions
  const drawPhoneSubmitPrompt = useCallback(
    (sentence: string) => sendRaw({ type: 'drawphone:submit_prompt', sentence }),
    [sendRaw],
  );
  const drawPhoneForceDraw = useCallback(
    () => sendRaw({ type: 'drawphone:force_draw' }),
    [sendRaw],
  );
  const drawPhoneSubmitDrawing = useCallback(
    (drawingDataUrl: string) => sendRaw({ type: 'drawphone:submit_drawing', drawingDataUrl }),
    [sendRaw],
  );
  const drawPhoneForceReveal = useCallback(
    () => sendRaw({ type: 'drawphone:force_reveal' }),
    [sendRaw],
  );

  // Online Wordy actions
  const wordySetupWord = useCallback(
    (mode: 'custom' | 'random', word?: string) =>
      sendRaw({ type: 'wordy:setup_word', mode, word }),
    [sendRaw],
  );
  const wordySubmitGuess = useCallback(
    (guess: string) => sendRaw({ type: 'wordy:guess', guess }),
    [sendRaw],
  );
  const wordyForceResults = useCallback(
    () => sendRaw({ type: 'wordy:force_results' }),
    [sendRaw],
  );

  // Secret Spy actions
  const spyStartVote = useCallback(() => sendRaw({ type: 'spyagent:start_vote' }), [sendRaw]);
  const spySubmitVote = useCallback(
    (targetId: string) => sendRaw({ type: 'spyagent:vote', targetId }),
    [sendRaw],
  );
  const spyGuessLocation = useCallback(
    (location: string) => sendRaw({ type: 'spyagent:spy_guess', location }),
    [sendRaw],
  );

  // Caption Clash actions
  const quipSubmitAnswer = useCallback(
    (text: string) => sendRaw({ type: 'quipclash:submit', text }),
    [sendRaw],
  );
  const quipForceVote = useCallback(() => sendRaw({ type: 'quipclash:force_vote' }), [sendRaw]);
  const quipSubmitVote = useCallback(
    (answerId: string) => sendRaw({ type: 'quipclash:vote', answerId }),
    [sendRaw],
  );
  const quipNextRound = useCallback(() => sendRaw({ type: 'quipclash:next' }), [sendRaw]);

  const fetchOpenRooms = useCallback(async () => {
    setLoadingOpenRooms(true);
    try {
      const endpoint = ROOM_SERVER_URL ? `${ROOM_SERVER_URL}/api/rooms` : '/api/rooms';
      const response = await fetch(endpoint);
      if (!response.ok) {
        throw new Error(`Could not fetch open rooms (HTTP ${response.status}).`);
      }
      const data = (await response.json()) as { rooms?: OpenRoomSummary[] };
      setOpenRooms(Array.isArray(data.rooms) ? data.rooms : []);
    } catch (fetchErr) {
      setError(
        fetchErr instanceof Error ? fetchErr.message : 'Could not fetch open rooms.',
      );
    } finally {
      setLoadingOpenRooms(false);
    }
  }, []);

  const me = room?.members.find((m) => m.id === clientId);
  const mySeat = me?.seat ?? 0;
  const isHost = Boolean(room && room.hostId === clientId);
  const isSpectator = Boolean(room?.started && room.spectatorIds?.includes(clientId));

  return {
    connected,
    clientId,
    room,
    error,
    mySeat,
    me,
    isHost,
    isSpectator,
    incomingAction,
    subscribeActions,
    drawPhoneState,
    wordyState,
    wordyMyBoard,
    wordyInvalidMsg,
    spyAgentState,
    quipClashState,
    createRoom,
    joinRoom,
    updateAvatar,
    toggleReady,
    sendChat,
    selectGame,
    startRoomGame,
    leaveRoom,
    backToLobby,
    sendGameAction,
    sendSpectatorSnapshot,
    drawPhoneSubmitPrompt,
    drawPhoneForceDraw,
    drawPhoneSubmitDrawing,
    drawPhoneForceReveal,
    wordySetupWord,
    wordySubmitGuess,
    wordyForceResults,
    spyStartVote,
    spySubmitVote,
    spyGuessLocation,
    quipSubmitAnswer,
    quipForceVote,
    quipSubmitVote,
    quipNextRound,
    togglePrivate,
    openRooms,
    loadingOpenRooms,
    fetchOpenRooms,
  };
}

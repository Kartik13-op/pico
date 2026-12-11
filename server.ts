import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { assignDerangementIndices, pickDistinctTopics } from './src/game/drawPhoneLogic';
import { evaluateGuess, isValidGuessWord, pickRandomWord, LetterStatus } from './src/game/wordyLogic';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_ROOM_MEMBERS = 7;
const DRAW_DURATION_MS = 4 * 60 * 1000;

interface RoomAvatar {
  name: string;
  colorIndex: number;
  shape: string;
  isBot?: boolean;
}

interface RoomMember {
  id: string;
  name: string;
  seat: number;
  ready: boolean;
  avatar?: RoomAvatar;
  ws: WebSocket;
}

interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  seat: number;
  avatar?: RoomAvatar;
  text: string;
  timestamp: number;
}

interface DrawPhoneInternalEntry {
  chainId: string;
  topic: string;
  sentence: string | null;
  authorId: string;
  painterId: string | null;
  drawingDataUrl: string | null;
}

interface DrawPhoneInternalState {
  phase: 'write' | 'draw' | 'reveal';
  participantIds: string[];
  topicsByMemberId: Record<string, string>;
  entries: DrawPhoneInternalEntry[];
  drawDeadlineMs: number | null;
  timerHandle: ReturnType<typeof setTimeout> | null;
}

interface WordyPlayerProgress {
  memberId: string;
  name: string;
  seat: number;
  avatar?: RoomAvatar;
  guesses: string[];
  rows: Array<Array<'correct' | 'present' | 'absent'>>;
  finished: boolean;
  won: boolean;
}

interface WordyOnlineInternalState {
  phase: 'setup' | 'play' | 'results';
  targetWord: string;
  mode: 'custom' | 'random' | null;
  participantIds: string[];
  progress: Record<string, WordyPlayerProgress>;
}

interface RoomState {
  code: string;
  hostId: string;
  gameId: string;
  started: boolean;
  isPrivate: boolean;
  password?: string;
  members: RoomMember[];
  activePlayerIds: string[];
  botSeats: number[];
  spectatorIds: string[];
  chat: RoomChatMessage[];
  spectatorSnapshot: Record<string, unknown> | null;
  drawPhone: DrawPhoneInternalState | null;
  wordyOnline: WordyOnlineInternalState | null;
}

const rooms = new Map<string, RoomState>();

const ONLINE_MAX_BY_GAME: Record<string, number> = {
  chess: 2,
  carrom: 2,
  archery: 2,
  ludo: 4,
  sumo: 4,
  splash: 4,
  memory: 4,
  wordy: 7,
  subhunt: 7,
  tanks: 7,
  drawphone: 7,
};

function sanitizeAvatar(raw: unknown, fallbackName: string, seat: number): RoomAvatar {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const allowedShapes = new Set(['circle', 'square', 'triangle', 'hexagon', 'star']);
  const defaultShapes = ['circle', 'square', 'triangle', 'hexagon', 'circle', 'hexagon', 'square'];
  const shape = allowedShapes.has(String(obj.shape))
    ? String(obj.shape)
    : defaultShapes[seat % defaultShapes.length];
  const colorIndex =
    typeof obj.colorIndex === 'number' && obj.colorIndex >= 0 && obj.colorIndex < 7
      ? obj.colorIndex
      : seat % 7;
  return {
    name: String(obj.name || fallbackName).slice(0, 14).trim() || fallbackName,
    colorIndex,
    shape,
    isBot: false,
  };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function serializeRoom(room: RoomState) {
  return {
    code: room.code,
    hostId: room.hostId,
    gameId: room.gameId,
    started: room.started,
    isPrivate: room.isPrivate,
    members: room.members.map((m) => ({
      id: m.id,
      name: m.name,
      seat: m.seat,
      ready: m.ready,
      avatar: m.avatar,
    })),
    activePlayerIds: room.activePlayerIds,
    botSeats: room.botSeats,
    spectatorIds: room.spectatorIds,
    chat: room.chat.slice(-60),
    spectatorSnapshot: room.spectatorSnapshot,
  };
}

function broadcastRoom(room: RoomState, payload: unknown, excludeId?: string) {
  const raw = JSON.stringify(payload);
  for (const member of room.members) {
    if (excludeId && member.id === excludeId) continue;
    if (member.ws.readyState === WebSocket.OPEN) {
      member.ws.send(raw);
    }
  }
}

function sendDrawPhoneStateToAll(room: RoomState) {
  const dp = room.drawPhone;
  if (!dp) return;

  for (const member of room.members) {
    if (member.ws.readyState !== WebSocket.OPEN) continue;

    const myPromptEntry = dp.entries.find((e) => e.authorId === member.id);
    const myDrawEntry = dp.entries.find((e) => e.painterId === member.id);

    const results =
      dp.phase === 'reveal'
        ? dp.entries.map((e) => {
            const author = room.members.find((m) => m.id === e.authorId);
            const painter = room.members.find((m) => m.id === e.painterId);
            return {
              chainId: e.chainId,
              topic: e.topic,
              sentence: e.sentence || '(No sentence written)',
              authorId: e.authorId,
              authorName: author?.name || 'Author',
              authorSeat: author?.seat ?? 0,
              authorAvatar: author?.avatar,
              painterId: e.painterId || '',
              painterName: painter?.name || 'Painter',
              painterSeat: painter?.seat ?? 0,
              painterAvatar: painter?.avatar,
              drawingDataUrl: e.drawingDataUrl,
            };
          })
        : [];

    member.ws.send(
      JSON.stringify({
        type: 'drawphone:state',
        state: {
          phase: dp.phase,
          topicsByMemberId: dp.topicsByMemberId,
          submittedPromptsCount: dp.entries.filter((e) => e.sentence !== null).length,
          submittedDrawingsCount: dp.entries.filter((e) => e.drawingDataUrl !== null).length,
          totalParticipants: dp.participantIds.length,
          drawDeadlineMs: dp.drawDeadlineMs,
          myAssignedSentence: myDrawEntry ? myDrawEntry.sentence : null,
          myAssignedTopic: myDrawEntry ? myDrawEntry.topic : dp.topicsByMemberId[member.id] || null,
          hasSubmittedPrompt: Boolean(myPromptEntry && myPromptEntry.sentence !== null),
          hasSubmittedDrawing: Boolean(myDrawEntry && myDrawEntry.drawingDataUrl !== null),
          results,
        },
      }),
    );
  }
}

function advanceDrawPhoneToDraw(room: RoomState) {
  const dp = room.drawPhone;
  if (!dp || dp.phase !== 'write') return;

  for (const entry of dp.entries) {
    if (!entry.sentence || !entry.sentence.trim()) {
      entry.sentence = entry.topic;
    }
  }

  const perm = assignDerangementIndices(dp.entries.length);
  dp.entries.forEach((entry, idx) => {
    const painterIdx = perm[idx];
    entry.painterId = dp.entries[painterIdx].authorId;
  });

  dp.phase = 'draw';
  dp.drawDeadlineMs = Date.now() + DRAW_DURATION_MS;
  if (dp.timerHandle) clearTimeout(dp.timerHandle);
  dp.timerHandle = setTimeout(() => {
    if (room.drawPhone && room.drawPhone.phase === 'draw') {
      room.drawPhone.phase = 'reveal';
      room.drawPhone.timerHandle = null;
      sendDrawPhoneStateToAll(room);
    }
  }, DRAW_DURATION_MS);

  sendDrawPhoneStateToAll(room);
}

function sendWordyOnlineStateToAll(room: RoomState) {
  const w = room.wordyOnline;
  if (!w) return;

  const progressList = w.participantIds.map((pid) => {
    const p = w.progress[pid];
    return {
      memberId: pid,
      name: p?.name || 'Player',
      seat: p?.seat ?? 0,
      avatar: p?.avatar,
      guessesCount: p?.guesses.length ?? 0,
      finished: Boolean(p?.finished),
      won: Boolean(p?.won),
      rows: p?.rows || [],
    };
  });

  for (const member of room.members) {
    if (member.ws.readyState !== WebSocket.OPEN) continue;
    const isCustomHost = w.mode === 'custom' && member.id === room.hostId;
    const myProg = w.progress[member.id];
    const targetVisible =
      w.phase === 'results' || isCustomHost ? w.targetWord : null;

    member.ws.send(
      JSON.stringify({
        type: 'wordy:state',
        state: {
          phase: w.phase,
          targetWordKnown: targetVisible,
          mode: w.mode,
          progress: progressList,
        },
        myBoard: myProg
          ? {
              guesses: myProg.guesses,
              rows: myProg.rows,
              finished: myProg.finished,
              won: myProg.won,
            }
          : null,
      }),
    );
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (reqUrl.startsWith('/ws')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (process.env.DISABLE_HMR === 'true') {
      // Quietly close unexpected Vite HMR upgrade attempts when HMR is disabled
      socket.destroy();
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  wss.on('connection', (ws) => {
    const clientId = `p_${Math.random().toString(36).slice(2, 9)}`;
    let currentRoomCode: string | null = null;

    ws.send(JSON.stringify({ type: 'welcome', clientId }));

    const leaveCurrentRoom = () => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      currentRoomCode = null;
      if (!room) return;
      room.members = room.members.filter((m) => m.id !== clientId);
      room.activePlayerIds = room.activePlayerIds.filter((id) => id !== clientId);
      room.spectatorIds = room.spectatorIds.filter((id) => id !== clientId);
      if (room.members.length === 0) {
        if (room.drawPhone?.timerHandle) clearTimeout(room.drawPhone.timerHandle);
        rooms.delete(room.code);
        return;
      }
      if (room.hostId === clientId) {
        room.hostId = room.members[0].id;
      }
      if (!room.started) {
        room.members.forEach((m, idx) => {
          m.seat = idx;
        });
      }
      broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
    };

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:create') {
        leaveCurrentRoom();
        const code = generateRoomCode();
        const name = String(msg.name || 'Player 1').slice(0, 16).trim() || 'Player 1';
        const gameId = String(msg.gameId || 'drawphone');
        const isPrivate = Boolean(msg.isPrivate);
        const password = String(msg.password || '').trim();
        const avatar = sanitizeAvatar(msg.avatar, name, 0);
        const room: RoomState = {
          code,
          hostId: clientId,
          gameId,
          started: false,
          isPrivate,
          password,
          members: [{ id: clientId, name: avatar.name, seat: 0, ready: true, avatar, ws }],
          activePlayerIds: [],
          botSeats: [],
          spectatorIds: [],
          chat: [],
          spectatorSnapshot: null,
          drawPhone: null,
          wordyOnline: null,
        };
        rooms.set(code, room);
        currentRoomCode = code;
        ws.send(JSON.stringify({ type: 'room:state', room: serializeRoom(room) }));
      } else if (type === 'room:join') {
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'room:error', message: 'Room not found.' }));
          return;
        }
        if (room.isPrivate) {
          const pass = String(msg.password || '').trim();
          if (room.password && room.password !== pass) {
            ws.send(JSON.stringify({ type: 'room:error', message: 'Incorrect room password for private/whitelisted room.' }));
            return;
          } else if (!room.password && room.started) {
            ws.send(JSON.stringify({ type: 'room:error', message: 'Private room is locked / already started.' }));
            return;
          }
        }
        if (room.members.length >= MAX_ROOM_MEMBERS) {
          ws.send(
            JSON.stringify({
              type: 'room:error',
              message: `Room is full (max ${MAX_ROOM_MEMBERS}).`,
            }),
          );
          return;
        }
        leaveCurrentRoom();
        const usedSeats = new Set(room.members.map((m) => m.seat));
        let nextSeat = 0;
        while (usedSeats.has(nextSeat) && nextSeat < MAX_ROOM_MEMBERS) nextSeat++;
        const name =
          String(msg.name || `Player ${nextSeat + 1}`).slice(0, 16).trim() ||
          `Player ${nextSeat + 1}`;
        const avatar = sanitizeAvatar(msg.avatar, name, nextSeat);
        room.members.push({
          id: clientId,
          name: avatar.name,
          seat: nextSeat,
          ready: false,
          avatar,
          ws,
        });
        if (room.started) {
          room.spectatorIds.push(clientId);
        }
        currentRoomCode = code;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        if (room.started && room.drawPhone) {
          sendDrawPhoneStateToAll(room);
        }
        if (room.started && room.wordyOnline) {
          sendWordyOnlineStateToAll(room);
        }
      } else if (type === 'room:toggle_private' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room || room.hostId !== clientId) return;
        room.isPrivate = typeof msg.isPrivate === 'boolean' ? msg.isPrivate : !room.isPrivate;
        if (typeof msg.password === 'string') room.password = msg.password.trim();
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
      } else if (type === 'room:toggle_ready' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room) return;
        const member = room.members.find((m) => m.id === clientId);
        if (!member) return;
        member.ready = typeof msg.ready === 'boolean' ? msg.ready : !member.ready;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
      } else if (type === 'room:update_avatar' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room) return;
        const member = room.members.find((m) => m.id === clientId);
        if (!member) return;
        const avatar = sanitizeAvatar(msg.avatar, member.name, member.seat);
        member.avatar = avatar;
        member.name = avatar.name;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
      } else if (type === 'room:chat' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room) return;
        const member = room.members.find((m) => m.id === clientId);
        if (!member) return;
        const text = String(msg.text || '').trim().slice(0, 240);
        if (!text) return;
        const chatMsg: RoomChatMessage = {
          id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: member.id,
          senderName: member.name,
          seat: member.seat,
          avatar: member.avatar,
          text,
          timestamp: Date.now(),
        };
        room.chat.push(chatMsg);
        if (room.chat.length > 60) {
          room.chat = room.chat.slice(-60);
        }
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
      } else if (type === 'room:leave') {
        leaveCurrentRoom();
        ws.send(JSON.stringify({ type: 'room:left' }));
      } else if (type === 'room:select_game' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room || room.hostId !== clientId) return;
        room.gameId = String(msg.gameId || room.gameId);
        room.started = false;
        room.activePlayerIds = [];
        room.botSeats = [];
        room.spectatorIds = [];
        room.spectatorSnapshot = null;
        if (room.drawPhone?.timerHandle) clearTimeout(room.drawPhone.timerHandle);
        room.drawPhone = null;
        room.wordyOnline = null;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
      } else if (type === 'room:start' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room || room.hostId !== clientId) return;

        const maxAllowed = ONLINE_MAX_BY_GAME[room.gameId] || 4;
        const requestedIds = Array.isArray(msg.selectedPlayerIds)
          ? msg.selectedPlayerIds.map(String)
          : room.members.map((m) => m.id);
        const validMemberIds = new Set(room.members.map((m) => m.id));
        const activeIds = requestedIds.filter((id) => validMemberIds.has(id)).slice(0, maxAllowed);
        if (activeIds.length === 0 && room.members.length > 0) {
          activeIds.push(room.members[0].id);
        }

        // Compact seats for active players first (0..activeIds.length-1), then spectators
        const activeMembers: RoomMember[] = [];
        activeIds.forEach((id, idx) => {
          const m = room.members.find((x) => x.id === id);
          if (m) {
            m.seat = idx;
            activeMembers.push(m);
          }
        });
        const spectatorMembers = room.members.filter((m) => !activeIds.includes(m.id));
        spectatorMembers.forEach((m, idx) => {
          m.seat = activeIds.length + idx;
        });
        room.members = [...activeMembers, ...spectatorMembers];
        room.activePlayerIds = activeIds;
        room.spectatorIds = spectatorMembers.map((m) => m.id);

        const fillBots = Boolean(msg.fillBots);
        const botSeats: number[] = [];
        if (fillBots && room.gameId !== 'drawphone' && room.gameId !== 'wordy') {
          const desiredMin = maxAllowed >= 2 && activeIds.length < 2 ? 2 : Math.min(maxAllowed, 2);
          for (let s = activeIds.length; s < desiredMin; s++) {
            botSeats.push(s);
          }
        }
        room.botSeats = botSeats;
        room.started = true;
        room.spectatorSnapshot = null;

        if (room.drawPhone?.timerHandle) clearTimeout(room.drawPhone.timerHandle);
        room.drawPhone = null;
        room.wordyOnline = null;

        if (room.gameId === 'drawphone') {
          const topics = pickDistinctTopics(activeIds.length);
          const topicsByMemberId: Record<string, string> = {};
          const entries: DrawPhoneInternalEntry[] = activeIds.map((id, i) => {
            topicsByMemberId[id] = topics[i];
            return {
              chainId: `ch_${i}_${Date.now()}`,
              topic: topics[i],
              sentence: null,
              authorId: id,
              painterId: null,
              drawingDataUrl: null,
            };
          });
          room.drawPhone = {
            phase: 'write',
            participantIds: activeIds,
            topicsByMemberId,
            entries,
            drawDeadlineMs: null,
            timerHandle: null,
          };
        } else if (room.gameId === 'wordy') {
          const progress: Record<string, WordyPlayerProgress> = {};
          for (const id of activeIds) {
            const m = room.members.find((x) => x.id === id);
            if (m) {
              progress[id] = {
                memberId: id,
                name: m.name,
                seat: m.seat,
                avatar: m.avatar,
                guesses: [],
                rows: [],
                finished: false,
                won: false,
              };
            }
          }
          room.wordyOnline = {
            phase: 'setup',
            targetWord: pickRandomWord(),
            mode: null,
            participantIds: activeIds,
            progress,
          };
        }

        broadcastRoom(room, {
          type: 'room:started',
          gameId: room.gameId,
          room: serializeRoom(room),
        });

        if (room.drawPhone) sendDrawPhoneStateToAll(room);
        if (room.wordyOnline) sendWordyOnlineStateToAll(room);
      } else if (type === 'room:spectate_snapshot' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room || !room.started) return;
        if (room.hostId !== clientId && !room.activePlayerIds.includes(clientId)) return;
        const snap = msg.snapshot && typeof msg.snapshot === 'object'
          ? (msg.snapshot as Record<string, unknown>)
          : null;
        if (!snap) return;
        room.spectatorSnapshot = { ...snap, updatedAt: Date.now() };
        for (const specId of room.spectatorIds) {
          const spec = room.members.find((m) => m.id === specId);
          if (spec && spec.ws.readyState === WebSocket.OPEN) {
            spec.ws.send(
              JSON.stringify({
                type: 'room:spectator_update',
                snapshot: room.spectatorSnapshot,
              }),
            );
          }
        }
      } else if (type === 'drawphone:submit_prompt' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        const dp = room?.drawPhone;
        if (!room || !dp || dp.phase !== 'write') return;
        const entry = dp.entries.find((e) => e.authorId === clientId);
        if (!entry) return;
        const text = String(msg.sentence || '').trim().slice(0, 120);
        if (!text) return;
        entry.sentence = text;
        const allSubmitted = dp.entries.every((e) => e.sentence !== null);
        if (allSubmitted) {
          advanceDrawPhoneToDraw(room);
        } else {
          sendDrawPhoneStateToAll(room);
        }
      } else if (type === 'drawphone:force_draw' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room || room.hostId !== clientId || !room.drawPhone) return;
        advanceDrawPhoneToDraw(room);
      } else if (type === 'drawphone:submit_drawing' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        const dp = room?.drawPhone;
        if (!room || !dp || dp.phase !== 'draw') return;
        const entry = dp.entries.find((e) => e.painterId === clientId);
        if (!entry) return;
        const dataUrl = String(msg.drawingDataUrl || '');
        if (!dataUrl.startsWith('data:image/')) return;
        entry.drawingDataUrl = dataUrl;
        const allDone = dp.entries.every((e) => e.drawingDataUrl !== null);
        if (allDone) {
          if (dp.timerHandle) {
            clearTimeout(dp.timerHandle);
            dp.timerHandle = null;
          }
          dp.phase = 'reveal';
        }
        sendDrawPhoneStateToAll(room);
      } else if (type === 'drawphone:force_reveal' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        const dp = room?.drawPhone;
        if (!room || room.hostId !== clientId || !dp) return;
        if (dp.timerHandle) {
          clearTimeout(dp.timerHandle);
          dp.timerHandle = null;
        }
        dp.phase = 'reveal';
        sendDrawPhoneStateToAll(room);
      } else if (type === 'wordy:setup_word' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        const w = room?.wordyOnline;
        if (!room || !w || room.hostId !== clientId) return;
        const mode = msg.mode === 'custom' ? 'custom' : 'random';
        if (mode === 'custom') {
          const custom = String(msg.word || '').toUpperCase().trim();
          if (!/^[A-Z]{5}$/.test(custom)) {
            ws.send(JSON.stringify({ type: 'room:error', message: 'Enter a 5-letter custom word.' }));
            return;
          }
          w.targetWord = custom;
          w.mode = 'custom';
        } else {
          w.targetWord = pickRandomWord();
          w.mode = 'random';
        }
        w.phase = 'play';
        sendWordyOnlineStateToAll(room);
      } else if (type === 'wordy:guess' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        const w = room?.wordyOnline;
        if (!room || !w || w.phase !== 'play') return;
        const prog = w.progress[clientId];
        if (!prog || prog.finished) return;
        const guess = String(msg.guess || '').toUpperCase().trim();
        if (!isValidGuessWord(guess)) {
          ws.send(JSON.stringify({ type: 'wordy:invalid', message: 'Try a real 5-letter word' }));
          return;
        }
        const evalRow = evaluateGuess(guess, w.targetWord) as Array<'correct' | 'present' | 'absent'>;
        prog.guesses.push(guess);
        prog.rows.push(evalRow);
        const won = evalRow.every((s) => s === 'correct');
        if (won || prog.guesses.length >= 6) {
          prog.finished = true;
          prog.won = won;
        }
        const allFinished = w.participantIds.every((pid) => w.progress[pid]?.finished);
        if (allFinished) {
          w.phase = 'results';
        }
        sendWordyOnlineStateToAll(room);
      } else if (type === 'wordy:force_results' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        const w = room?.wordyOnline;
        if (!room || !w || room.hostId !== clientId) return;
        w.phase = 'results';
        sendWordyOnlineStateToAll(room);
      } else if (type === 'room:action' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room) return;
        const sender = room.members.find((m) => m.id === clientId);
        if (!sender) return;
        broadcastRoom(
          room,
          {
            type: 'room:action',
            fromId: clientId,
            seat: sender.seat,
            gameId: msg.gameId,
            action: msg.action,
          },
          clientId,
        );
      } else if (type === 'room:back_to_lobby' && currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (!room) return;
        room.started = false;
        room.activePlayerIds = [];
        room.botSeats = [];
        room.spectatorIds = [];
        room.spectatorSnapshot = null;
        if (room.drawPhone?.timerHandle) clearTimeout(room.drawPhone.timerHandle);
        room.drawPhone = null;
        room.wordyOnline = null;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Pico server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

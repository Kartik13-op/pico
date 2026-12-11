import { assignDerangementIndices, pickDistinctTopics } from '../../../src/game/drawPhoneLogic';
import {
  evaluateGuess,
  isValidGuessWord,
  pickRandomWord,
} from '../../../src/game/wordyLogic';

const MAX_ROOM_MEMBERS = 7;
const DRAW_DURATION_MS = 4 * 60 * 1000;
const ONLINE_MAX_BY_GAME = {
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
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomRoomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return [...bytes].map((byte) => ROOM_CODE_CHARS[byte % ROOM_CODE_CHARS.length]).join('');
}

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');

    if (url.pathname === '/api/rooms') {
      if (origin !== env.ALLOWED_ORIGIN) {
        return new Response('Origin not allowed', { status: 403 });
      }
      if (request.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders(env) });
      }
      if (request.method !== 'POST') {
        return new Response('Method not allowed', {
          status: 405,
          headers: corsHeaders(env),
        });
      }

      for (let attempt = 0; attempt < 20; attempt++) {
        const code = randomRoomCode();
        const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        const result = await stub.fetch('https://room.internal/_reserve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });

        if (result.status === 201) {
          return Response.json({ code }, { headers: corsHeaders(env) });
        }
      }

      return new Response('Could not allocate a room', {
        status: 503,
        headers: corsHeaders(env),
      });
    }

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true });
    }

    const match = url.pathname.match(/^\/ws\/([A-Z2-9]{4})$/);
    if (!match) return new Response('Not found', { status: 404 });
    if (origin !== env.ALLOWED_ORIGIN) {
      return new Response('Origin not allowed', { status: 403 });
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket upgrade required', { status: 426 });
    }

    const stub = env.ROOMS.get(env.ROOMS.idFromName(match[1]));
    return stub.fetch(request);
  },
};

export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    this.queue = Promise.resolve();
  }

  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/_reserve' && request.method === 'POST') {
      return this.reserve(request);
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket upgrade required', { status: 426 });
    }

    return this.acceptWebSocket(request, url);
  }

  async reserve(request) {
    const { code } = await request.json();
    if (!/^[A-Z2-9]{4}$/.test(String(code || ''))) {
      return new Response('Invalid room code', { status: 400 });
    }
    if (await this.ctx.storage.get('record')) {
      return new Response('Room code is taken', { status: 409 });
    }

    await this.ctx.storage.put('record', { code, room: null });
    return new Response(null, { status: 201 });
  }

  async acceptWebSocket(request, url) {
    const record = await this.loadRecord();
    if (!record || url.pathname !== `/ws/${record.code}`) {
      return new Response('Room not found', { status: 404 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const clientId = crypto.randomUUID();
    server.serializeAttachment({ clientId });
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ type: 'welcome', clientId }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async loadRecord() {
    const record = await this.ctx.storage.get('record');
    if (!record?.room) return record;

    const room = record.room;
    room.activePlayerIds ||= [];
    room.botSeats ||= [];
    room.spectatorIds ||= [];
    room.chat ||= [];
    room.spectatorSnapshot ??= null;
    room.drawPhone ??= null;
    room.wordyOnline ??= null;
    return record;
  }

  enqueue(task) {
    this.queue = this.queue
      .then(task)
      .catch((error) => {
        console.error('Room event failed:', error);
      });
    return this.queue;
  }

  webSocketMessage(ws, rawMessage) {
    return this.enqueue(() => this.handleMessage(ws, rawMessage));
  }

  webSocketClose(ws) {
    return this.enqueue(() => this.removeMember(ws.deserializeAttachment().clientId));
  }

  webSocketError(ws) {
    return this.enqueue(() => this.removeMember(ws.deserializeAttachment().clientId));
  }

  async handleMessage(ws, rawMessage) {
    let message;
    try {
      const text =
        typeof rawMessage === 'string'
          ? rawMessage
          : new TextDecoder().decode(rawMessage);
      message = JSON.parse(text);
    } catch {
      this.send(ws, { type: 'room:error', message: 'Invalid message.' });
      return;
    }

    const clientId = ws.deserializeAttachment().clientId;
    const type = String(message.type || '');
    const record = await this.loadRecord();
    if (!record) return;

    if (type === 'room:create') {
      if (record.room) {
        this.send(ws, { type: 'room:error', message: 'Room already exists.' });
        return;
      }
      const name = String(message.name || 'Player 1').slice(0, 16).trim() || 'Player 1';
      const avatar = this.sanitizeAvatar(message.avatar, name, 0);
      record.room = {
        code: record.code,
        hostId: clientId,
        gameId: String(message.gameId || 'drawphone'),
        started: false,
        isPrivate: Boolean(message.isPrivate),
        password: String(message.password || '').trim(),
        members: [{ id: clientId, name: avatar.name, seat: 0, ready: true, avatar }],
        activePlayerIds: [],
        botSeats: [],
        spectatorIds: [],
        chat: [],
        spectatorSnapshot: null,
        drawPhone: null,
        wordyOnline: null,
      };
      await this.saveRoom(record);
      this.sendRoomState(record.room);
      return;
    }

    if (type === 'room:join') {
      const room = record.room;
      if (!room) {
        this.send(ws, { type: 'room:error', message: 'Room not found.' });
        return;
      }
      if (room.isPrivate) {
        const password = String(message.password || '').trim();
        if (room.password && room.password !== password) {
          this.send(ws, {
            type: 'room:error',
            message: 'Incorrect room password for private/whitelisted room.',
          });
          return;
        }
        if (!room.password && room.started) {
          this.send(ws, {
            type: 'room:error',
            message: 'Private room is locked / already started.',
          });
          return;
        }
      }
      if (room.members.length >= MAX_ROOM_MEMBERS) {
        this.send(ws, {
          type: 'room:error',
          message: `Room is full (max ${MAX_ROOM_MEMBERS}).`,
        });
        return;
      }

      await this.removeMember(clientId, false);
      const usedSeats = new Set(room.members.map((member) => member.seat));
      let seat = 0;
      while (usedSeats.has(seat) && seat < MAX_ROOM_MEMBERS) seat++;
      const name =
        String(message.name || `Player ${seat + 1}`).slice(0, 16).trim() ||
        `Player ${seat + 1}`;
      const avatar = this.sanitizeAvatar(message.avatar, name, seat);
      room.members.push({
        id: clientId,
        name: avatar.name,
        seat,
        ready: false,
        avatar,
      });
      if (room.started) room.spectatorIds.push(clientId);

      await this.saveRoom(record);
      this.sendRoomState(room);
      if (room.started && room.drawPhone) this.sendDrawPhoneState(room);
      if (room.started && room.wordyOnline) this.sendWordyState(room);
      return;
    }

    const room = record.room;
    if (!room) return;

    if (type === 'room:toggle_private') {
      if (room.hostId !== clientId) return;
      room.isPrivate =
        typeof message.isPrivate === 'boolean' ? message.isPrivate : !room.isPrivate;
      if (typeof message.password === 'string') room.password = message.password.trim();
      await this.saveRoom(record);
      this.sendRoomState(room);
    } else if (type === 'room:toggle_ready') {
      const member = room.members.find((entry) => entry.id === clientId);
      if (!member) return;
      member.ready =
        typeof message.ready === 'boolean' ? message.ready : !member.ready;
      await this.saveRoom(record);
      this.sendRoomState(room);
    } else if (type === 'room:update_avatar') {
      const member = room.members.find((entry) => entry.id === clientId);
      if (!member) return;
      member.avatar = this.sanitizeAvatar(message.avatar, member.name, member.seat);
      member.name = member.avatar.name;
      await this.saveRoom(record);
      this.sendRoomState(room);
    } else if (type === 'room:chat') {
      const member = room.members.find((entry) => entry.id === clientId);
      if (!member) return;
      const text = String(message.text || '').trim().slice(0, 240);
      if (!text) return;
      room.chat.push({
        id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: member.id,
        senderName: member.name,
        seat: member.seat,
        avatar: member.avatar,
        text,
        timestamp: Date.now(),
      });
      room.chat = room.chat.slice(-60);
      await this.saveRoom(record);
      this.sendRoomState(room);
    } else if (type === 'room:leave') {
      await this.removeMember(clientId);
      this.send(ws, { type: 'room:left' });
    } else if (type === 'room:select_game') {
      if (room.hostId !== clientId) return;
      room.gameId = String(message.gameId || room.gameId);
      room.started = false;
      room.activePlayerIds = [];
      room.botSeats = [];
      room.spectatorIds = [];
      room.spectatorSnapshot = null;
      await this.clearDrawAlarm();
      room.drawPhone = null;
      room.wordyOnline = null;
      await this.saveRoom(record);
      this.sendRoomState(room);
    } else if (type === 'room:start') {
      if (room.hostId !== clientId) return;
      await this.startRoom(record, message);
    } else if (type === 'room:spectate_snapshot') {
      if (
        !room.started ||
        (room.hostId !== clientId && !room.activePlayerIds.includes(clientId))
      ) {
        return;
      }
      if (!message.snapshot || typeof message.snapshot !== 'object') return;
      room.spectatorSnapshot = { ...message.snapshot, updatedAt: Date.now() };
      await this.saveRoom(record);
      this.sendToMembers(room.spectatorIds, {
        type: 'room:spectator_update',
        snapshot: room.spectatorSnapshot,
      });
    } else if (type === 'drawphone:submit_prompt') {
      const drawPhone = room.drawPhone;
      if (!drawPhone || drawPhone.phase !== 'write') return;
      const entry = drawPhone.entries.find((item) => item.authorId === clientId);
      if (!entry) return;
      const sentence = String(message.sentence || '').trim().slice(0, 120);
      if (!sentence) return;
      entry.sentence = sentence;
      if (drawPhone.entries.every((item) => item.sentence !== null)) {
        await this.advanceDrawPhoneToDraw(record);
      } else {
        await this.saveRoom(record);
        this.sendDrawPhoneState(room);
      }
    } else if (type === 'drawphone:force_draw') {
      if (room.hostId !== clientId || !room.drawPhone) return;
      await this.advanceDrawPhoneToDraw(record);
    } else if (type === 'drawphone:submit_drawing') {
      const drawPhone = room.drawPhone;
      if (!drawPhone || drawPhone.phase !== 'draw') return;
      const entry = drawPhone.entries.find((item) => item.painterId === clientId);
      if (!entry) return;
      const drawingDataUrl = String(message.drawingDataUrl || '');
      if (!drawingDataUrl.startsWith('data:image/')) return;
      entry.drawingDataUrl = drawingDataUrl;
      if (drawPhone.entries.every((item) => item.drawingDataUrl !== null)) {
        drawPhone.phase = 'reveal';
        await this.clearDrawAlarm();
      }
      await this.saveRoom(record);
      this.sendDrawPhoneState(room);
    } else if (type === 'drawphone:force_reveal') {
      if (room.hostId !== clientId || !room.drawPhone) return;
      room.drawPhone.phase = 'reveal';
      await this.clearDrawAlarm();
      await this.saveRoom(record);
      this.sendDrawPhoneState(room);
    } else if (type === 'wordy:setup_word') {
      const wordy = room.wordyOnline;
      if (!wordy || room.hostId !== clientId) return;
      if (message.mode === 'custom') {
        const custom = String(message.word || '').toUpperCase().trim();
        if (!/^[A-Z]{5}$/.test(custom)) {
          this.send(ws, { type: 'room:error', message: 'Enter a 5-letter custom word.' });
          return;
        }
        wordy.targetWord = custom;
        wordy.mode = 'custom';
      } else {
        wordy.targetWord = pickRandomWord();
        wordy.mode = 'random';
      }
      wordy.phase = 'play';
      await this.saveRoom(record);
      this.sendWordyState(room);
    } else if (type === 'wordy:guess') {
      const wordy = room.wordyOnline;
      if (!wordy || wordy.phase !== 'play') return;
      const progress = wordy.progress[clientId];
      if (!progress || progress.finished) return;
      const guess = String(message.guess || '').toUpperCase().trim();
      if (!isValidGuessWord(guess)) {
        this.send(ws, { type: 'wordy:invalid', message: 'Try a real 5-letter word' });
        return;
      }
      const row = evaluateGuess(guess, wordy.targetWord);
      progress.guesses.push(guess);
      progress.rows.push(row);
      const won = row.every((status) => status === 'correct');
      if (won || progress.guesses.length >= 6) {
        progress.finished = true;
        progress.won = won;
      }
      if (wordy.participantIds.every((id) => wordy.progress[id]?.finished)) {
        wordy.phase = 'results';
      }
      await this.saveRoom(record);
      this.sendWordyState(room);
    } else if (type === 'wordy:force_results') {
      if (room.hostId !== clientId || !room.wordyOnline) return;
      room.wordyOnline.phase = 'results';
      await this.saveRoom(record);
      this.sendWordyState(room);
    } else if (type === 'room:action') {
      const member = room.members.find((entry) => entry.id === clientId);
      if (!member) return;
      this.broadcast(
        room,
        {
          type: 'room:action',
          fromId: clientId,
          seat: member.seat,
          gameId: message.gameId,
          action: message.action,
        },
        clientId,
      );
    } else if (type === 'room:back_to_lobby') {
      room.started = false;
      room.activePlayerIds = [];
      room.botSeats = [];
      room.spectatorIds = [];
      room.spectatorSnapshot = null;
      await this.clearDrawAlarm();
      room.drawPhone = null;
      room.wordyOnline = null;
      await this.saveRoom(record);
      this.sendRoomState(room);
    }
  }

  async startRoom(record, message) {
    const room = record.room;
    const maxAllowed = ONLINE_MAX_BY_GAME[room.gameId] || 4;
    const requestedIds = Array.isArray(message.selectedPlayerIds)
      ? message.selectedPlayerIds.map(String)
      : room.members.map((member) => member.id);
    const validMemberIds = new Set(room.members.map((member) => member.id));
    const activeIds = requestedIds
      .filter((id) => validMemberIds.has(id))
      .slice(0, maxAllowed);
    if (activeIds.length === 0 && room.members.length > 0) {
      activeIds.push(room.members[0].id);
    }

    activeIds.forEach((id, seat) => {
      const member = room.members.find((entry) => entry.id === id);
      if (member) member.seat = seat;
    });
    const spectators = room.members.filter((member) => !activeIds.includes(member.id));
    spectators.forEach((member, index) => {
      member.seat = activeIds.length + index;
    });
    room.members = [
      ...activeIds.map((id) => room.members.find((member) => member.id === id)),
      ...spectators,
    ].filter(Boolean);
    room.activePlayerIds = activeIds;
    room.spectatorIds = spectators.map((member) => member.id);

    const botSeats = [];
    if (message.fillBots && room.gameId !== 'drawphone' && room.gameId !== 'wordy') {
      const desiredMin =
        maxAllowed >= 2 && activeIds.length < 2 ? 2 : Math.min(maxAllowed, 2);
      for (let seat = activeIds.length; seat < desiredMin; seat++) botSeats.push(seat);
    }
    room.botSeats = botSeats;
    room.started = true;
    room.spectatorSnapshot = null;
    await this.clearDrawAlarm();
    room.drawPhone = null;
    room.wordyOnline = null;

    if (room.gameId === 'drawphone') {
      const topics = pickDistinctTopics(activeIds.length);
      const topicsByMemberId = {};
      const entries = activeIds.map((id, index) => {
        topicsByMemberId[id] = topics[index];
        return {
          chainId: `ch_${index}_${Date.now()}`,
          topic: topics[index],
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
      };
    } else if (room.gameId === 'wordy') {
      const progress = {};
      for (const id of activeIds) {
        const member = room.members.find((entry) => entry.id === id);
        if (member) {
          progress[id] = {
            memberId: id,
            name: member.name,
            seat: member.seat,
            avatar: member.avatar,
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

    await this.saveRoom(record);
    this.broadcast(room, {
      type: 'room:started',
      gameId: room.gameId,
      room: this.serializeRoom(room),
    });
    if (room.drawPhone) this.sendDrawPhoneState(room);
    if (room.wordyOnline) this.sendWordyState(room);
  }

  async advanceDrawPhoneToDraw(record) {
    const room = record.room;
    const drawPhone = room?.drawPhone;
    if (!drawPhone || drawPhone.phase !== 'write') return;

    for (const entry of drawPhone.entries) {
      if (!entry.sentence?.trim()) entry.sentence = entry.topic;
    }
    const permutation = assignDerangementIndices(drawPhone.entries.length);
    drawPhone.entries.forEach((entry, index) => {
      entry.painterId = drawPhone.entries[permutation[index]].authorId;
    });
    drawPhone.phase = 'draw';
    drawPhone.drawDeadlineMs = Date.now() + DRAW_DURATION_MS;
    await this.saveRoom(record);
    await this.ctx.storage.setAlarm(drawPhone.drawDeadlineMs);
    this.sendDrawPhoneState(room);
  }

  async alarm() {
    return this.enqueue(async () => {
      const record = await this.loadRecord();
      const drawPhone = record?.room?.drawPhone;
      if (!drawPhone || drawPhone.phase !== 'draw') return;
      if (drawPhone.drawDeadlineMs > Date.now()) {
        await this.ctx.storage.setAlarm(drawPhone.drawDeadlineMs);
        return;
      }
      drawPhone.phase = 'reveal';
      drawPhone.drawDeadlineMs = null;
      await this.saveRoom(record);
      this.sendDrawPhoneState(record.room);
    });
  }

  async clearDrawAlarm() {
    await this.ctx.storage.deleteAlarm();
  }

  async removeMember(clientId, notify = true) {
    const record = await this.loadRecord();
    const room = record?.room;
    if (!room) return;

    room.members = room.members.filter((member) => member.id !== clientId);
    room.activePlayerIds = room.activePlayerIds.filter((id) => id !== clientId);
    room.spectatorIds = room.spectatorIds.filter((id) => id !== clientId);
    if (!room.members.length) {
      await this.clearDrawAlarm();
      await this.ctx.storage.delete('record');
      return;
    }
    if (room.hostId === clientId) room.hostId = room.members[0].id;
    if (!room.started) room.members.forEach((member, index) => (member.seat = index));

    await this.saveRoom(record);
    if (notify) this.sendRoomState(room);
  }

  sanitizeAvatar(raw, fallbackName, seat) {
    const object = raw && typeof raw === 'object' ? raw : {};
    const shapes = ['circle', 'square', 'triangle', 'hexagon', 'star'];
    const defaults = ['circle', 'square', 'triangle', 'hexagon', 'circle', 'hexagon', 'square'];
    const shape = shapes.includes(String(object.shape))
      ? String(object.shape)
      : defaults[seat % defaults.length];
    const colorIndex =
      typeof object.colorIndex === 'number' &&
      object.colorIndex >= 0 &&
      object.colorIndex < 7
        ? object.colorIndex
        : seat % 7;
    return {
      name: String(object.name || fallbackName).slice(0, 14).trim() || fallbackName,
      colorIndex,
      shape,
      isBot: false,
    };
  }

  async saveRoom(record) {
    await this.ctx.storage.put('record', record);
  }

  serializeRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      gameId: room.gameId,
      started: room.started,
      isPrivate: room.isPrivate,
      members: room.members.map(({ id, name, seat, ready, avatar }) => ({
        id,
        name,
        seat,
        ready,
        avatar,
      })),
      activePlayerIds: room.activePlayerIds,
      botSeats: room.botSeats,
      spectatorIds: room.spectatorIds,
      chat: room.chat.slice(-60),
      spectatorSnapshot: room.spectatorSnapshot,
    };
  }

  send(ws, payload) {
    if (ws.readyState === 1) ws.send(JSON.stringify(payload));
  }

  broadcast(room, payload, excludeId) {
    const memberIds = new Set(room.members.map((member) => member.id));
    const serialized = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== 1) continue;
      const clientId = ws.deserializeAttachment().clientId;
      if (!memberIds.has(clientId) || clientId === excludeId) continue;
      ws.send(serialized);
    }
  }

  sendRoomState(room) {
    this.broadcast(room, { type: 'room:state', room: this.serializeRoom(room) });
  }

  sendToMembers(memberIds, payload) {
    const recipients = new Set(memberIds);
    const serialized = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== 1) continue;
      if (recipients.has(ws.deserializeAttachment().clientId)) ws.send(serialized);
    }
  }

  sendDrawPhoneState(room) {
    const drawPhone = room.drawPhone;
    if (!drawPhone) return;

    const results =
      drawPhone.phase === 'reveal'
        ? drawPhone.entries.map((entry) => {
            const author = room.members.find((member) => member.id === entry.authorId);
            const painter = room.members.find((member) => member.id === entry.painterId);
            return {
              chainId: entry.chainId,
              topic: entry.topic,
              sentence: entry.sentence || '(No sentence written)',
              authorId: entry.authorId,
              authorName: author?.name || 'Author',
              authorSeat: author?.seat ?? 0,
              authorAvatar: author?.avatar,
              painterId: entry.painterId || '',
              painterName: painter?.name || 'Painter',
              painterSeat: painter?.seat ?? 0,
              painterAvatar: painter?.avatar,
              drawingDataUrl: entry.drawingDataUrl,
            };
          })
        : [];

    const sockets = new Map(
      this.ctx.getWebSockets().map((ws) => [ws.deserializeAttachment().clientId, ws]),
    );
    for (const member of room.members) {
      const ws = sockets.get(member.id);
      if (!ws || ws.readyState !== 1) continue;
      const authorEntry = drawPhone.entries.find((entry) => entry.authorId === member.id);
      const painterEntry = drawPhone.entries.find((entry) => entry.painterId === member.id);
      this.send(ws, {
        type: 'drawphone:state',
        state: {
          phase: drawPhone.phase,
          topicsByMemberId: drawPhone.topicsByMemberId,
          submittedPromptsCount: drawPhone.entries.filter((entry) => entry.sentence !== null).length,
          submittedDrawingsCount: drawPhone.entries.filter((entry) => entry.drawingDataUrl !== null).length,
          totalParticipants: drawPhone.participantIds.length,
          drawDeadlineMs: drawPhone.drawDeadlineMs,
          myAssignedSentence: painterEntry ? painterEntry.sentence : null,
          myAssignedTopic: painterEntry
            ? painterEntry.topic
            : drawPhone.topicsByMemberId[member.id] || null,
          hasSubmittedPrompt: Boolean(authorEntry && authorEntry.sentence !== null),
          hasSubmittedDrawing: Boolean(painterEntry && painterEntry.drawingDataUrl !== null),
          results,
        },
      });
    }
  }

  sendWordyState(room) {
    const wordy = room.wordyOnline;
    if (!wordy) return;

    const progressList = wordy.participantIds.map((id) => {
      const progress = wordy.progress[id];
      return {
        memberId: id,
        name: progress?.name || 'Player',
        seat: progress?.seat ?? 0,
        avatar: progress?.avatar,
        guessesCount: progress?.guesses.length ?? 0,
        finished: Boolean(progress?.finished),
        won: Boolean(progress?.won),
        rows: progress?.rows || [],
      };
    });

    const sockets = new Map(
      this.ctx.getWebSockets().map((ws) => [ws.deserializeAttachment().clientId, ws]),
    );
    for (const member of room.members) {
      const ws = sockets.get(member.id);
      if (!ws || ws.readyState !== 1) continue;
      const isCustomHost = wordy.mode === 'custom' && member.id === room.hostId;
      const myProgress = wordy.progress[member.id];
      this.send(ws, {
        type: 'wordy:state',
        state: {
          phase: wordy.phase,
          targetWordKnown:
            wordy.phase === 'results' || isCustomHost ? wordy.targetWord : null,
          mode: wordy.mode,
          progress: progressList,
        },
        myBoard: myProgress
          ? {
              guesses: myProgress.guesses,
              rows: myProgress.rows,
              finished: myProgress.finished,
              won: myProgress.won,
            }
          : null,
      });
    }
  }
}

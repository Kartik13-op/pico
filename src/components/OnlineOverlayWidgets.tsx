import React, { useState } from 'react';
import { Eye, MessageSquare, Send, X } from 'lucide-react';
import { OnlineRoom } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';

export const SpectatorEnclosedView: React.FC<{
  room: OnlineRoom;
  clientId: string;
  gameTitle: string;
  onSendChat: (text: string) => void;
  onExit: () => void;
}> = ({ room, clientId, gameTitle, onSendChat, onExit }) => {
  const [chatText, setChatText] = useState('');
  const snap = room.spectatorSnapshot;
  const activeMembers = room.members.filter((m) => room.activePlayerIds.includes(m.id));
  const spectators = room.members.filter((m) => room.spectatorIds.includes(m.id));

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    soundEngine.play('click');
    onSendChat(trimmed);
    setChatText('');
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF7F2] text-[#2B2825] flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl rounded-3xl border-[3px] border-[#2B2825] bg-[#F9F6EE] shadow-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Enclosed Live Match Watch Panel */}
        <section className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5 border-b-2 lg:border-b-0 lg:border-r-2 border-[#2B2825]/15">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#E6F0FC] border-2 border-[#2B2825] flex items-center justify-center">
                <Eye className="w-5 h-5 text-[#214E84]" />
              </div>
              <div>
                <h1 className="font-display font-bold text-2xl leading-tight">
                  Spectating · {gameTitle}
                </h1>
                <p className="text-xs text-[#6E685F]">
                  Room {room.code} · You are watching live from the spectator box
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onExit();
              }}
              className="px-3.5 py-2 rounded-xl bg-[#FCE8E6] border border-[#F28482] text-xs font-bold text-[#9E3331] cursor-pointer"
            >
              Back to Lobby
            </button>
          </div>

          {/* Live Match Standings Box */}
          <div className="rounded-2xl border-2 border-[#2B2825]/25 bg-[#FFFDF8] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-base">
                {snap?.title || `${gameTitle} Match`}
              </span>
              <span className="text-xs font-semibold text-[#6E685F]">
                {snap?.summary || 'Live in progress'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(snap?.entries?.length
                ? snap.entries
                : activeMembers.map((m) => ({
                    seat: m.seat,
                    name: m.avatar?.name || m.name,
                    scoreLabel: 'Playing',
                    eliminated: false,
                  }))
              ).map((entry) => {
                const member = room.members.find((m) => m.seat === entry.seat);
                const theme = getThemeForAvatar(member?.avatar, entry.seat);
                return (
                  <div
                    key={entry.seat}
                    style={{ backgroundColor: theme.soft }}
                    className={`rounded-2xl border-2 border-[#2B2825]/25 px-3 py-2.5 flex items-center justify-between gap-2 ${
                      entry.eliminated ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PicoBuddySvg seat={entry.seat} avatar={member?.avatar} size={32} happy={!entry.eliminated} />
                      <span className="font-bold text-sm truncate">{entry.name}</span>
                    </div>
                    <span className="text-xs font-bold tabular-nums" style={{ color: theme.ink }}>
                      {entry.scoreLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="text-xs text-[#6E685F] flex items-center gap-2 flex-wrap">
            <span className="font-bold">Spectators ({spectators.length}):</span>
            {spectators.map((s) => (
              <span key={s.id} className="font-semibold">
                {s.avatar?.name || s.name}
              </span>
            ))}
          </div>
        </section>

        {/* Right: Live Room Chat inside Enclosed Panel */}
        <aside className="lg:col-span-5 p-5 flex flex-col justify-between gap-3 bg-[#FFFDF8] min-h-[340px] max-h-[520px]">
          <div className="flex items-center gap-2 font-display font-bold text-base pb-2 border-b border-[#2B2825]/10">
            <MessageSquare className="w-4 h-4" />
            <span>Live Chat</span>
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
            {(!room.chat || room.chat.length === 0) ? (
              <p className="text-xs text-[#6E685F] my-auto text-center">
                Cheer on the players in chat!
              </p>
            ) : (
              room.chat.map((c) => {
                const t = getThemeForAvatar(c.avatar, c.seat);
                return (
                  <div
                    key={c.id}
                    style={{ backgroundColor: c.senderId === clientId ? t.soft : '#F9F6EE' }}
                    className="rounded-xl px-3 py-1.5 border border-[#2B2825]/10"
                  >
                    <div className="text-[11px] font-bold" style={{ color: t.ink }}>
                      {c.senderName}
                    </div>
                    <div className="text-xs text-[#2B2825] break-words">{c.text}</div>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={submitChat} className="flex gap-2 pt-2 border-t border-[#2B2825]/10">
            <input
              type="text"
              maxLength={240}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Send message..."
              className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#2B2825]/25 text-xs focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="px-3 py-2 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
};

export const InGameChatDrawer: React.FC<{
  room: OnlineRoom;
  clientId: string;
  onSendChat: (text: string) => void;
}> = ({ room, clientId, onSendChat }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    soundEngine.play('click');
    onSendChat(trimmed);
    setText('');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          soundEngine.play('click');
          setOpen((v) => !v);
        }}
        aria-label="Toggle online chat"
        className="fixed top-2.5 left-[calc(50%+28px)] z-40 h-9 px-3 rounded-full bg-[#FAF7F2]/95 border-2 border-[#2B2825]/35 hover:border-[#2B2825] shadow-sm text-xs font-bold flex items-center gap-1.5 cursor-pointer"
      >
        <MessageSquare className="w-3.5 h-3.5" />
        <span>Chat ({room.chat?.length || 0})</span>
      </button>

      {open && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,340px)] bg-[#FAF7F2] border-2 border-[#2B2825] rounded-2xl p-3 shadow-xl flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>Room {room.code} Chat</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="w-6 h-6 rounded-lg bg-[#F1ECE3] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="max-h-40 overflow-y-auto flex flex-col gap-1.5">
            {(!room.chat || room.chat.length === 0) ? (
              <div className="text-[11px] text-[#6E685F] text-center py-3">No messages yet</div>
            ) : (
              room.chat.slice(-20).map((c) => {
                const t = getThemeForAvatar(c.avatar, c.seat);
                return (
                  <div
                    key={c.id}
                    style={{ backgroundColor: c.senderId === clientId ? t.soft : '#FFFDF8' }}
                    className="px-2.5 py-1 rounded-xl text-[11px] border border-[#2B2825]/10"
                  >
                    <span className="font-bold mr-1" style={{ color: t.ink }}>
                      {c.senderName}:
                    </span>
                    <span>{c.text}</span>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={submit} className="flex gap-1.5">
            <input
              type="text"
              maxLength={240}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Say something..."
              className="flex-1 px-2.5 py-1.5 rounded-xl bg-[#FFFDF8] border border-[#2B2825]/25 text-xs focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send chat"
              className="px-2.5 py-1.5 rounded-xl bg-[#6CC49E] border border-[#2B2825] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

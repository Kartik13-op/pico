import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, MessageSquare, Send, Sparkles, Vote } from 'lucide-react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import { OnlineRoom, SpyAgentRoomState } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';

interface SpyAgentGameProps {
  room: OnlineRoom | null;
  clientId: string;
  isHost: boolean;
  spyState: SpyAgentRoomState | null;
  onSendChat: (text: string) => void;
  onStartVote: () => void;
  onSubmitVote: (targetId: string) => void;
  onSpyGuess?: (word: string) => void;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

export const SpyAgentGame: React.FC<SpyAgentGameProps> = ({
  room,
  clientId,
  isHost,
  spyState,
  onSendChat,
  onStartVote,
  onSubmitVote,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [hideCard, setHideCard] = useState(false);
  const [chatText, setChatText] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const myMember = room?.members.find((m) => m.id === clientId);
  const mySeat = myMember?.seat ?? 0;
  const myTheme = getThemeForAvatar(myMember?.avatar, mySeat);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room?.chat?.length]);

  const sendClue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    soundEngine.play('click');
    onSendChat(trimmed);
    setChatText('');
  };

  if (!spyState) {
    return (
      <GameShell
        title="Secret Spy"
        status={shellStatus}
        stageBg="#FEF0E6"
        onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
        onRestart={onExit}
        onExit={onExit}
        musicOn={musicOn}
        sfxOn={sfxOn}
        onToggleMusic={onToggleMusic}
        onToggleSfx={onToggleSfx}
      >
        <div className="p-8 text-center font-display font-bold text-lg">
          Dealing secret words...
        </div>
      </GameShell>
    );
  }

  const spyMember = spyState.players.find((p) => p.memberId === spyState.spyId);

  return (
    <GameShell
      title="Secret Spy"
      status={shellStatus}
      stageBg={myTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={onExit}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
    >
      <div className="w-full h-full max-w-4xl mx-auto px-4 pt-12 pb-6 flex flex-col gap-4 overflow-y-auto">
        {/* Secret Word Card (only shows player's assigned word cleanly) */}
        <div
          style={{ backgroundColor: '#FFFDF8' }}
          className="rounded-3xl border-[3px] border-[#2B2825] p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              style={{ backgroundColor: myTheme.soft }}
              className="w-12 h-12 rounded-2xl border-2 border-[#2B2825] flex items-center justify-center shrink-0"
            >
              <Sparkles className="w-6 h-6 text-[#2B2825]" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6E685F]">
                Your Secret Word
              </div>
              {hideCard ? (
                <div className="font-display font-bold text-2xl text-[#6E685F]">
                  ••••••
                </div>
              ) : (
                <h2 className="font-display font-bold text-3xl sm:text-4xl text-[#2B2825] tracking-tight">
                  {spyState.myWord}
                </h2>
              )}
              <p className="text-xs text-[#6E685F] mt-0.5">
                One friend holds a slightly different related word. Talk it out in chat!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setHideCard((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#2B2825]/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {hideCard ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hideCard ? 'Show Word' : 'Hide Word'}</span>
          </button>
        </div>

        {/* Reveal Banner */}
        {spyState.phase === 'reveal' && (
          <div
            className={`rounded-3xl border-2 border-[#2B2825] p-5 flex flex-wrap items-center justify-between gap-3 animate-pico-pop ${
              spyState.outcome === 'agents_win' ? 'bg-[#6CC49E]' : 'bg-[#F2C14E]'
            }`}
          >
            <div>
              <div className="text-xs font-bold uppercase tracking-wider">
                {spyState.outcome === 'agents_win' ? 'Agents Caught the Spy!' : 'Secret Spy Escaped!'}
              </div>
              <h3 className="font-display font-bold text-2xl mt-0.5">
                Spy was {spyMember?.name || 'Agent'} ({spyState.spyWord}) · Agents had {spyState.agentWord}
              </h3>
              <p className="text-xs font-semibold mt-1">{spyState.outcomeReason}</p>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2.5 rounded-2xl bg-[#FFFDF8] border-2 border-[#2B2825] font-display font-bold text-sm cursor-pointer"
            >
              Back to Lobby
            </button>
          </div>
        )}

        {/* Simple Discussion Chat + Minimal Vote Bar */}
        <div className="flex-1 min-h-[340px] grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* Simple Chat Interface */}
          <section className="md:col-span-7 bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3 min-h-[320px] max-h-[540px]">
            <div className="flex items-center justify-between pb-2 border-b border-[#2B2825]/10">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                <span>Discussion Chat</span>
              </h3>
              <span className="text-[11px] font-semibold text-[#6E685F]">
                Compare clues carefully
              </span>
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
              {!room?.chat || room.chat.length === 0 ? (
                <p className="text-xs text-[#6E685F] my-auto text-center px-4">
                  Describe your word in one short clue without naming it outright!
                </p>
              ) : (
                room.chat.map((c) => {
                  const t = getThemeForAvatar(c.avatar, c.seat);
                  return (
                    <div
                      key={c.id}
                      style={{ backgroundColor: t.soft }}
                      className="rounded-2xl border border-[#2B2825]/15 px-3 py-2 flex items-start gap-2.5"
                    >
                      <PicoBuddySvg seat={c.seat} avatar={c.avatar} size={24} />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-bold" style={{ color: t.ink }}>
                          {c.senderName}:{' '}
                        </span>
                        <span className="text-xs sm:text-sm text-[#2B2825] break-words">
                          {c.text}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={sendClue} className="flex gap-2 pt-2 border-t border-[#2B2825]/10">
              <input
                type="text"
                maxLength={140}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Type your clue or reaction..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#2B2825]/25 text-xs sm:text-sm font-medium focus:outline-none focus:border-[#2B2825]"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="px-4 py-2.5 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>

          {/* Right Suspects / Vote List */}
          <aside className="md:col-span-5 bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2B2825]/10">
              <h3 className="font-display font-bold text-base flex items-center gap-1.5">
                <Vote className="w-4 h-4" />
                <span>
                  {spyState.phase === 'clue'
                    ? 'Players'
                    : spyState.phase === 'vote'
                      ? 'Vote the Spy'
                      : 'Results'}
                </span>
              </h3>

              {spyState.phase === 'clue' && isHost && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('pop');
                    onStartVote();
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#F2C14E] border-2 border-[#2B2825] font-display font-bold text-xs cursor-pointer hover:brightness-95"
                >
                  Call Vote
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {spyState.players.map((p) => {
                const t = getThemeForAvatar(p.avatar, p.seat);
                const votedForThis = spyState.votedTargetId === p.memberId;
                const canVoteThis = spyState.phase === 'vote' && p.memberId !== clientId;
                const isRevealedSpy = spyState.phase === 'reveal' && p.memberId === spyState.spyId;
                return (
                  <button
                    key={p.memberId}
                    type="button"
                    disabled={!canVoteThis}
                    onClick={() => {
                      soundEngine.play('click');
                      onSubmitVote(p.memberId);
                    }}
                    style={{ backgroundColor: votedForThis ? t.soft : '#FAF7F2' }}
                    className={`p-3 rounded-2xl border-2 text-left flex items-center gap-3 transition ${
                      votedForThis || isRevealedSpy
                        ? 'border-[#2B2825] shadow-xs'
                        : 'border-[#2B2825]/15'
                    } ${canVoteThis ? 'hover:border-[#2B2825] cursor-pointer' : 'cursor-default'}`}
                  >
                    <PicoBuddySvg seat={p.seat} avatar={p.avatar} size={34} happy={p.hasVoted} />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-sm truncate">{p.name}</div>
                      <div className="text-[11px] font-semibold text-[#6E685F]">
                        {spyState.phase === 'reveal'
                          ? `${p.votesReceived} votes${isRevealedSpy ? ' · SPY' : ''}`
                          : votedForThis
                            ? 'Your Vote'
                            : p.hasVoted
                              ? 'Voted'
                              : canVoteThis
                                ? 'Tap to Vote'
                                : 'Discussing'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </GameShell>
  );
};

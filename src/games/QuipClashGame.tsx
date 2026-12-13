import React, { useState } from 'react';
import { Award, Check, Send, Sparkles, ThumbsUp } from 'lucide-react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import { OnlineRoom, QuipClashRoomState } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';

interface QuipClashGameProps {
  room: OnlineRoom | null;
  clientId: string;
  isHost: boolean;
  quipState: QuipClashRoomState | null;
  onSubmitAnswer: (text: string) => void;
  onForceVote: () => void;
  onSubmitVote: (answerId: string) => void;
  onNextRound: () => void;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

export const QuipClashGame: React.FC<QuipClashGameProps> = ({
  room,
  clientId,
  isHost,
  quipState,
  onSubmitAnswer,
  onForceVote,
  onSubmitVote,
  onNextRound,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [draft, setDraft] = useState('');

  const myMember = room?.members.find((m) => m.id === clientId);
  const myTheme = getThemeForAvatar(myMember?.avatar, myMember?.seat ?? 0);

  if (!quipState) {
    return (
      <GameShell
        title="Caption Clash"
        status={shellStatus}
        stageBg="#FCEAF2"
        onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
        onRestart={onExit}
        onExit={onExit}
        musicOn={musicOn}
        sfxOn={sfxOn}
        onToggleMusic={onToggleMusic}
        onToggleSfx={onToggleSfx}
      >
        <div className="p-8 text-center font-display font-bold text-lg">
          Preparing Caption Clash prompt...
        </div>
      </GameShell>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || quipState.mySubmitted) return;
    soundEngine.play('pop');
    onSubmitAnswer(cleaned);
    setDraft('');
  };

  const sortedScores = [...quipState.scores].sort((a, b) => b.score - a.score);

  return (
    <GameShell
      title="Caption Clash"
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
      <div className="w-full h-full max-w-4xl mx-auto px-4 pt-12 pb-6 overflow-y-auto flex flex-col gap-4">
        {/* Round Header + Prompt Card */}
        <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col gap-2 text-center">
          <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#872957] uppercase tracking-wide">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              Round {quipState.round} of {quipState.totalRounds} ·{' '}
              {quipState.phase === 'write'
                ? 'Write Your Punchline'
                : quipState.phase === 'vote'
                  ? 'Vote for the Funniest!'
                  : quipState.phase === 'round_results'
                    ? 'Round Reveal'
                    : 'Final Comedy Podium'}
            </span>
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#2B2825] leading-snug">
            {quipState.prompt}
          </h2>
        </div>

        {/* Phase 1: Write */}
        {quipState.phase === 'write' && (
          <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
            {quipState.mySubmitted ? (
              <div className="py-6 text-center flex flex-col items-center gap-2">
                <div className="w-11 h-11 rounded-full bg-[#6CC49E] border-2 border-[#2B2825] flex items-center justify-center">
                  <Check className="w-6 h-6" />
                </div>
                <p className="font-display font-bold text-lg">Punchline Locked In!</p>
                <p className="text-xs text-[#6E685F]">
                  Waiting for everyone else ({quipState.submittedCount}/{quipState.totalParticipants} ready)...
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <label htmlFor="quip-input" className="text-xs font-bold text-[#6E685F]">
                  Your funny answer (kept anonymous during voting!)
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="quip-input"
                    type="text"
                    maxLength={90}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Type something hilarious..."
                    className="flex-1 px-4 py-3.5 rounded-2xl bg-[#FAF7F2] border-2 border-[#2B2825] font-display font-bold text-base focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="min-h-[50px] px-6 py-3 rounded-2xl bg-[#6CC49E] disabled:opacity-50 border-2 border-[#2B2825] font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Submit</span>
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2B2825]/10">
              <div className="flex flex-wrap gap-1.5">
                {quipState.scores.map((p) => (
                  <span
                    key={p.memberId}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border ${
                      p.hasSubmitted
                        ? 'bg-[#E5F7EE] border-[#6CC49E] text-[#1E5E42]'
                        : 'bg-[#F1ECE3] border-transparent text-[#6E685F]'
                    }`}
                  >
                    {p.name}: {p.hasSubmitted ? 'Ready' : 'Typing'}
                  </span>
                ))}
              </div>
              {isHost && quipState.submittedCount >= 1 && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onForceVote();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#F2C14E] border-2 border-[#2B2825] text-xs font-bold cursor-pointer"
                >
                  Start Voting Now ({quipState.submittedCount}/{quipState.totalParticipants})
                </button>
              )}
            </div>
          </div>
        )}

        {/* Phase 2: Vote */}
        {quipState.phase === 'vote' && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {quipState.answers.map((ans) => {
                const isOwn = ans.authorId === clientId;
                const votedThis = quipState.myVotedAnswerId === ans.answerId;
                const disabled = isOwn || Boolean(quipState.myVotedAnswerId);
                return (
                  <button
                    key={ans.answerId}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      soundEngine.play('pop');
                      onSubmitVote(ans.answerId);
                    }}
                    className={`p-5 rounded-3xl border-2 text-left flex flex-col justify-between gap-3 transition ${
                      votedThis
                        ? 'bg-[#E5F7EE] border-[#2B2825] shadow-md'
                        : isOwn
                          ? 'bg-[#F1ECE3] border-[#2B2825]/20 opacity-75'
                          : 'bg-[#FFFDF8] border-[#2B2825] hover:-translate-y-0.5 cursor-pointer'
                    }`}
                  >
                    <p className="font-display font-bold text-lg text-[#2B2825] leading-snug">
                      &ldquo;{ans.text}&rdquo;
                    </p>
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-[#6E685F]">
                        {isOwn ? 'Your Answer' : votedThis ? 'Voted!' : 'Tap to Vote'}
                      </span>
                      <ThumbsUp className={`w-4 h-4 ${votedThis ? 'text-[#1E5E42]' : 'text-[#6E685F]'}`} />
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-center text-xs font-semibold text-[#6E685F]">
              Votes cast: {quipState.votedCount}/{quipState.totalParticipants}
            </p>
          </div>
        )}

        {/* Phase 3 & 4: Round Reveal / Final Podium */}
        {(quipState.phase === 'round_results' || quipState.phase === 'final') && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[...quipState.answers]
                .sort((a, b) => b.voterIds.length - a.voterIds.length)
                .map((ans, idx) => {
                  const t = getThemeForAvatar(ans.authorAvatar, ans.authorSeat ?? idx);
                  return (
                    <div
                      key={ans.answerId}
                      style={{ backgroundColor: t.soft }}
                      className="rounded-3xl border-2 border-[#2B2825] p-4 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <PicoBuddySvg
                            seat={ans.authorSeat ?? 0}
                            avatar={ans.authorAvatar}
                            size={28}
                            happy
                          />
                          <span className="font-display font-bold text-sm truncate">
                            {ans.authorName || 'Player'}
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-[#FFFDF8] border border-[#2B2825] text-xs font-bold">
                          +{ans.voterIds.length * 2} pts ({ans.voterIds.length} votes)
                        </span>
                      </div>
                      <p className="font-display font-bold text-base text-[#2B2825]">
                        &ldquo;{ans.text}&rdquo;
                      </p>
                    </div>
                  );
                })}
            </div>

            {/* Standings Bar */}
            <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#7D5708]" />
                  <span>{quipState.phase === 'final' ? 'Final Leaderboard' : 'Standings'}</span>
                </h3>
                {quipState.phase === 'final' ? (
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-4 py-2 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] text-xs font-bold cursor-pointer"
                  >
                    Back to Room Lobby
                  </button>
                ) : isHost ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.play('pop');
                      onNextRound();
                    }}
                    className="px-4 py-2 rounded-xl bg-[#F2C14E] border-2 border-[#2B2825] text-xs font-bold cursor-pointer"
                  >
                    Next Round ({quipState.round + 1}/{quipState.totalRounds})
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-[#6E685F]">
                    Waiting for host to start Round {quipState.round + 1}...
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {sortedScores.map((s, idx) => {
                  const t = getThemeForAvatar(s.avatar, s.seat);
                  return (
                    <div
                      key={s.memberId}
                      style={{ backgroundColor: t.soft }}
                      className="rounded-2xl border border-[#2B2825]/25 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-bold truncate">
                        #{idx + 1} {s.name}
                      </span>
                      <span className="font-display font-bold text-sm tabular-nums" style={{ color: t.ink }}>
                        {s.score}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
};

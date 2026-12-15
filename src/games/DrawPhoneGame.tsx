import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Eraser, RotateCcw, Send, Sparkles, Trash2 } from 'lucide-react';
import { GameShell, ShellStatus } from '@/src/components/GameShell';
import { AspectBoard } from '@/src/components/AspectBoard';
import { PicoBuddySvg } from '@/src/components/svg/PicoBuddies';
import { soundEngine } from '@/src/audio/soundEngine';
import { DrawPhoneRoomState, OnlineRoom } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';

interface DrawPhoneGameProps {
  room: OnlineRoom | null;
  clientId: string;
  isHost: boolean;
  drawPhoneState: DrawPhoneRoomState | null;
  onSubmitPrompt: (sentence: string) => void;
  onForceDraw: () => void;
  onSubmitDrawing: (drawingDataUrl: string) => void;
  onForceReveal: () => void;
  onExit: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

const CANVAS_W = 720;
const CANVAS_H = 440;
const PAPER_BG = '#FFFDF8';

const INK_SWATCHES = [
  { id: 'espresso', hex: '#2B2825', label: 'Espresso' },
  { id: 'coral', hex: '#F28482', label: 'Coral' },
  { id: 'sky', hex: '#6BA4E8', label: 'Sky' },
  { id: 'butter', hex: '#E5AA2B', label: 'Butter' },
  { id: 'mint', hex: '#4AA87F', label: 'Mint' },
  { id: 'lavender', hex: '#9D77DE', label: 'Lavender' },
  { id: 'peach', hex: '#EA8450', label: 'Peach' },
];

const BRUSH_SIZES = [
  { id: 'thin', size: 4, label: 'Fine' },
  { id: 'med', size: 10, label: 'Medium' },
  { id: 'bold', size: 18, label: 'Bold' },
];

export const DrawPhoneGame: React.FC<DrawPhoneGameProps> = ({
  room,
  clientId,
  isHost,
  drawPhoneState,
  onSubmitPrompt,
  onForceDraw,
  onSubmitDrawing,
  onForceReveal,
  onExit,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
}) => {
  const [shellStatus, setShellStatus] = useState<ShellStatus>('playing');
  const [sentence, setSentence] = useState('');
  const [inkColor, setInkColor] = useState('#2B2825');
  const [brushSize, setBrushSize] = useState(10);
  const [eraserMode, setEraserMode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(240);
  const [strokeCount, setStrokeCount] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const autoSubmittedRef = useRef(false);

  const myMember = room?.members.find((m) => m.id === clientId);
  const myTheme = getThemeForAvatar(myMember?.avatar, myMember?.seat ?? 0);

  const myTopic =
    drawPhoneState?.myAssignedTopic ||
    drawPhoneState?.topicsByMemberId?.[clientId] ||
    'Something delightfully unexpected';

  // Initialize crisp cream canvas whenever entering draw phase
  useEffect(() => {
    if (drawPhoneState?.phase !== 'draw') return;
    autoSubmittedRef.current = false;
    historyRef.current = [];
    setStrokeCount(0);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = PAPER_BG;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }, [drawPhoneState?.phase]);

  // Countdown timer synced to server drawDeadlineMs
  useEffect(() => {
    if (drawPhoneState?.phase !== 'draw' || !drawPhoneState.drawDeadlineMs) {
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((drawPhoneState.drawDeadlineMs! - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (
        remaining <= 1 &&
        !drawPhoneState.hasSubmittedDrawing &&
        !autoSubmittedRef.current &&
        canvasRef.current
      ) {
        autoSubmittedRef.current = true;
        onSubmitDrawing(canvasRef.current.toDataURL('image/png'));
      }
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [drawPhoneState?.drawDeadlineMs, drawPhoneState?.hasSubmittedDrawing, drawPhoneState?.phase, onSubmitDrawing]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawPhoneState?.hasSubmittedDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Save undo snapshot before stroke
    try {
      const snap = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
      historyRef.current = [...historyRef.current.slice(-19), snap];
    } catch {
      // ignore if canvas snapshot unavailable
    }

    canvas.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPtRef.current = pt;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = eraserMode ? PAPER_BG : inkColor;
    ctx.lineWidth = eraserMode ? brushSize * 1.8 : brushSize;

    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
    ctx.stroke();
    setStrokeCount((c) => c + 1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || drawPhoneState?.hasSubmittedDrawing) return;
    const canvas = canvasRef.current;
    const last = lastPtRef.current;
    if (!canvas || !last) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getCanvasPoint(e);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = eraserMode ? PAPER_BG : inkColor;
    ctx.lineWidth = eraserMode ? brushSize * 1.8 : brushSize;

    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleUndo = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    soundEngine.play('click');
    const prev = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    ctx.putImageData(prev, 0, 0);
    setStrokeCount((c) => Math.max(0, c - 1));
  }, []);

  const handleClear = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    soundEngine.play('click');
    try {
      const snap = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
      historyRef.current = [...historyRef.current.slice(-19), snap];
    } catch {
      // ignore
    }
    ctx.fillStyle = PAPER_BG;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    setStrokeCount(0);
  }, []);

  const submitPromptForm = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sentence.trim();
    if (!clean) return;
    soundEngine.play('pop');
    onSubmitPrompt(clean);
  };

  const submitCanvasDrawing = () => {
    if (!canvasRef.current || drawPhoneState?.hasSubmittedDrawing) return;
    soundEngine.play('win');
    onSubmitDrawing(canvasRef.current.toDataURL('image/png'));
  };

  return (
    <GameShell
      title="Draw & Tell"
      status={shellStatus}
      stageBg={drawPhoneState?.phase === 'reveal' ? '#FAF7F2' : myTheme.soft}
      onPauseToggle={() => setShellStatus((s) => (s === 'playing' ? 'paused' : 'playing'))}
      onRestart={onExit}
      onExit={onExit}
      musicOn={musicOn}
      sfxOn={sfxOn}
      onToggleMusic={onToggleMusic}
      onToggleSfx={onToggleSfx}
    >
      <div className="w-full h-full max-w-5xl mx-auto px-3 sm:px-6 pt-14 pb-12 flex flex-col items-center justify-center overflow-y-auto">
        {!drawPhoneState ? (
          <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-8 text-center">
            <p className="font-display font-bold text-xl">Preparing sketchbooks...</p>
          </div>
        ) : drawPhoneState.phase === 'write' ? (
          /* PHASE 1: WRITE A SECRET SENTENCE */
          <div className="w-full max-w-xl bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <PicoBuddySvg
                  seat={myMember?.seat ?? 0}
                  avatar={myMember?.avatar}
                  size={48}
                  happy
                />
                <div>
                  <div className="text-xs font-bold text-[#6E685F]">
                    Step 1 of 3 · Secret Prompt
                  </div>
                  <h1 className="font-display font-bold text-2xl sm:text-3xl leading-tight">
                    Write a Wild Sentence
                  </h1>
                </div>
              </div>
              <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-[#F1ECE3] tabular-nums">
                {drawPhoneState.submittedPromptsCount}/{drawPhoneState.totalParticipants} Done
              </span>
            </div>

            <div className="rounded-2xl bg-[#F1EBFC] border-2 border-[#2B2825]/25 px-4 py-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#4D2F84] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Your Random Topic</span>
              </div>
              <p className="font-display font-bold text-lg text-[#2B2825] mt-1">
                {myTopic}
              </p>
            </div>

            {drawPhoneState.hasSubmittedPrompt ? (
              <div className="rounded-2xl bg-[#E5F7EE] border-2 border-[#2B2825] p-5 text-center flex flex-col items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-[#6CC49E] border-2 border-[#2B2825] flex items-center justify-center">
                  <Check className="w-5 h-5" />
                </div>
                <p className="font-display font-bold text-lg">
                  Prompt locked in secretly!
                </p>
                <p className="text-xs text-[#1E5E42]">
                  Waiting for other players ({drawPhoneState.submittedPromptsCount}/
                  {drawPhoneState.totalParticipants}). A random friend will draw this!
                </p>
              </div>
            ) : (
              <form onSubmit={submitPromptForm} className="flex flex-col gap-3">
                <label htmlFor="drawphone-sentence" className="text-xs font-bold text-[#6E685F]">
                  Write a funny or vivid sentence on this topic (nobody sees who wrote it!):
                </label>
                <input
                  id="drawphone-sentence"
                  type="text"
                  maxLength={120}
                  value={sentence}
                  onChange={(e) => setSentence(e.target.value)}
                  placeholder={`e.g. ${myTopic} wearing tiny rainboots...`}
                  className="w-full px-4 py-3.5 rounded-2xl bg-[#FAF7F2] border-2 border-[#2B2825]/30 focus:border-[#2B2825] text-base font-medium focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!sentence.trim()}
                  className="min-h-[50px] px-6 py-3 rounded-2xl bg-[#6CC49E] disabled:opacity-50 border-2 border-[#2B2825] font-display font-bold text-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Send Secret Sentence</span>
                </button>
              </form>
            )}

            {isHost && drawPhoneState.submittedPromptsCount >= 1 && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onForceDraw();
                }}
                className="text-xs font-bold underline text-[#6E685F] hover:text-[#2B2825] self-center cursor-pointer"
              >
                Host: Start Drawing Phase Now
              </button>
            )}
          </div>
        ) : drawPhoneState.phase === 'draw' ? (
          /* PHASE 2: DRAW ASSIGNED SENTENCE WITH 4-MIN TIMER */
          <div className="w-full h-full max-w-4xl flex flex-col gap-2.5 min-h-0">
            {/* Top Prompt & 4-Min Timer */}
            <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#6E685F]">
                  Draw This Secret Sentence
                </div>
                <div className="font-display font-bold text-lg sm:text-xl text-[#2B2825] leading-snug">
                  “{drawPhoneState.myAssignedSentence || 'A cozy surprise'}”
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div
                  className={`px-3.5 py-2 rounded-xl border-2 border-[#2B2825] font-mono font-bold text-base tabular-nums ${
                    secondsLeft <= 30 ? 'bg-[#FCE8E6] text-[#9E3331]' : 'bg-[#FDF5DC] text-[#7D5708]'
                  }`}
                >
                  {formatTimer(secondsLeft)}
                </div>
                <span className="text-xs font-bold text-[#6E685F] tabular-nums">
                  {drawPhoneState.submittedDrawingsCount}/{drawPhoneState.totalParticipants} Sent
                </span>
              </div>
            </div>

            {drawPhoneState.hasSubmittedDrawing ? (
              <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-8 text-center flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-[#6CC49E] border-2 border-[#2B2825] flex items-center justify-center">
                  <Check className="w-6 h-6" />
                </div>
                <h2 className="font-display font-bold text-2xl">Masterpiece Submitted!</h2>
                <p className="text-sm text-[#6E685F]">
                  Waiting for {drawPhoneState.totalParticipants - drawPhoneState.submittedDrawingsCount} more artist(s) or timer finish...
                </p>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      onForceReveal();
                    }}
                    className="mt-2 px-5 py-2.5 rounded-2xl bg-[#F2C14E] border-2 border-[#2B2825] font-display font-bold text-sm cursor-pointer"
                  >
                    Host: Reveal All Drawings Now
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Drawing Canvas */}
                <AspectBoard
                  aspectRatio={CANVAS_W / CANVAS_H}
                  className="rounded-3xl border-[3px] border-[#2B2825] bg-[#FFFDF8] overflow-hidden shadow-md"
                >
                  <canvas
                    ref={canvasRef}
                    width={CANVAS_W}
                    height={CANVAS_H}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    className="w-full h-full block touch-none cursor-crosshair bg-[#FFFDF8]"
                  />
                </AspectBoard>

                {/* Drawing Toolbar */}
                <div className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-2xl p-2.5 sm:px-4 flex flex-wrap items-center justify-between gap-2.5">
                  {/* Ink Colors */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {INK_SWATCHES.map((sw) => {
                      const active = !eraserMode && inkColor === sw.hex;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          aria-label={sw.label}
                          onClick={() => {
                            soundEngine.play('click');
                            setEraserMode(false);
                            setInkColor(sw.hex);
                          }}
                          style={{ backgroundColor: sw.hex }}
                          className={`w-8 h-8 rounded-full border-2 transition cursor-pointer ${
                            active ? 'border-[#2B2825] scale-110 ring-2 ring-[#2B2825]/30' : 'border-white'
                          }`}
                        />
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setEraserMode((v) => !v);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl border-2 text-xs font-bold flex items-center gap-1 cursor-pointer ${
                        eraserMode
                          ? 'bg-[#2B2825] text-[#FAF7F2] border-[#2B2825]'
                          : 'bg-[#F1ECE3] text-[#2B2825] border-transparent'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>Eraser</span>
                    </button>
                  </div>

                  {/* Brush Sizes & Actions */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {BRUSH_SIZES.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBrushSize(b.size)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          brushSize === b.size
                            ? 'bg-[#E6F0FC] border-[#2B2825] text-[#214E84]'
                            : 'bg-[#F1ECE3] border-transparent text-[#6E685F]'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={handleUndo}
                      aria-label="Undo stroke"
                      className="p-2 rounded-xl bg-[#F1ECE3] hover:bg-[#E7E0D3] cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleClear}
                      aria-label="Clear canvas"
                      className="p-2 rounded-xl bg-[#FCE8E6] text-[#9E3331] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={submitCanvasDrawing}
                      className="px-4 py-2 rounded-xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Submit ({strokeCount > 0 ? 'Ready' : 'Send'})</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          /* PHASE 3: STRUCTURED REVEAL GALLERY WITH AUTHOR + PAINTER + DRAWING */
          <div className="w-full max-w-4xl flex flex-col gap-4 py-2">
            <div className="bg-[#F9F6EE] border-2 border-[#2B2825] rounded-3xl px-6 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl">
                  The Big Sketchbook Reveal
                </h1>
                <p className="text-xs sm:text-sm text-[#6E685F]">
                  Every secret sentence alongside its author, mystery artist, and finished drawing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onExit();
                }}
                className="px-5 py-2.5 rounded-2xl bg-[#6CC49E] border-2 border-[#2B2825] font-display font-bold text-sm cursor-pointer"
              >
                Back to Room Lobby
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-8">
              {drawPhoneState.results.map((item, idx) => {
                const authorTheme = getThemeForAvatar(item.authorAvatar, item.authorSeat);
                const painterTheme = getThemeForAvatar(item.painterAvatar, item.painterSeat);
                return (
                  <article
                    key={item.chainId}
                    className="bg-[#FFFDF8] border-2 border-[#2B2825] rounded-3xl p-4 flex flex-col gap-3 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#6E685F]">
                      <span>Prompt #{idx + 1} · {item.topic}</span>
                    </div>

                    <blockquote className="font-display font-bold text-lg sm:text-xl text-[#2B2825] bg-[#FAF7F2] rounded-2xl px-4 py-3 border border-[#2B2825]/15">
                      “{item.sentence}”
                    </blockquote>

                    {/* Author & Painter Credit Row */}
                    <div className="grid grid-cols-2 gap-2">
                      <div
                        style={{ backgroundColor: authorTheme.soft }}
                        className="rounded-2xl border border-[#2B2825]/20 px-3 py-2 flex items-center gap-2"
                      >
                        <PicoBuddySvg
                          seat={item.authorSeat}
                          avatar={item.authorAvatar}
                          size={28}
                          happy
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase text-[#6E685F]">
                            Written By
                          </div>
                          <div className="text-xs font-bold truncate">{item.authorName}</div>
                        </div>
                      </div>

                      <div
                        style={{ backgroundColor: painterTheme.soft }}
                        className="rounded-2xl border border-[#2B2825]/20 px-3 py-2 flex items-center gap-2"
                      >
                        <PicoBuddySvg
                          seat={item.painterSeat}
                          avatar={item.painterAvatar}
                          size={28}
                          happy
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase text-[#6E685F]">
                            Drawn By
                          </div>
                          <div className="text-xs font-bold truncate">{item.painterName}</div>
                        </div>
                      </div>
                    </div>

                    {/* Captured Drawing */}
                    <div className="rounded-2xl border-2 border-[#2B2825]/25 bg-[#FFFDF8] overflow-hidden">
                      {item.drawingDataUrl ? (
                        <img
                          src={item.drawingDataUrl}
                          alt={`${item.painterName}'s drawing of ${item.sentence}`}
                          className="w-full aspect-[18/11] object-contain bg-[#FFFDF8]"
                        />
                      ) : (
                        <div className="w-full aspect-[18/11] flex items-center justify-center text-xs font-semibold text-[#6E685F] bg-[#F1ECE3]/50">
                          Time ran out before submitting a drawing
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
};

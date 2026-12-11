// Procedural Web Audio API synthesizer for Pico
// Calm Fall Guys-inspired bouncy marimba/synth music + crisp cozy SFX

type SfxName =
  | 'click'
  | 'pop'
  | 'dice'
  | 'hop'
  | 'capture'
  | 'chessMove'
  | 'chessCapture'
  | 'bowDraw'
  | 'arrowShoot'
  | 'arrowHit'
  | 'carromClack'
  | 'carromPocket'
  | 'bump'
  | 'splash'
  | 'paint'
  | 'tankShoot'
  | 'bounce'
  | 'win'
  | 'lose'
  | 'countdown';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicEnabled = false;
  private sfxEnabled = true;
  private musicTimer: number | null = null;
  private step = 0;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.22;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.5;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureCtx();
  }

  public isMusicOn(): boolean {
    return this.musicEnabled;
  }

  public isSfxOn(): boolean {
    return this.sfxEnabled;
  }

  public setMusic(enabled: boolean) {
    this.musicEnabled = enabled;
    if (enabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  public setSfx(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    dest: AudioNode | null,
    slideTo?: number,
    delay = 0,
  ) {
    const ctx = this.ensureCtx();
    if (!ctx || !dest) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private startMusic() {
    if (this.musicTimer !== null) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    // Calm, bouncy F Major pentatonic / Lydian loop inspired by Fall Guys (~104 BPM, 16th-ish bounce)
    // Frequencies in Hz
    const melody: (number | null)[] = [
      349.23, null, 440.0, 523.25, null, 587.33, 523.25, null,
      440.0, null, 392.0, 440.0, null, 349.23, null, null,
      523.25, null, 587.33, 659.25, null, 587.33, 523.25, null,
      440.0, 392.0, 349.23, null, 293.66, null, 349.23, null,
    ];
    const bass: (number | null)[] = [
      174.61, null, null, null, 174.61, null, 220.0, null,
      196.0, null, null, null, 130.81, null, 196.0, null,
      146.83, null, null, null, 174.61, null, 220.0, null,
      196.0, null, 130.81, null, 174.61, null, null, null,
    ];
    const chords: (number[] | null)[] = [
      [261.63, 329.63, 440.0], null, null, null, null, null, null, null,
      [293.66, 349.23, 440.0], null, null, null, null, null, null, null,
      [261.63, 349.23, 440.0], null, null, null, null, null, null, null,
      [246.94, 329.63, 392.0], null, null, null, null, null, null, null,
    ];

    const stepMs = 185;
    const tick = () => {
      if (!this.musicEnabled) return;
      const idx = this.step % melody.length;
      const m = melody[idx];
      const b = bass[idx];
      const c = chords[idx];

      if (m) {
        this.playTone(m, 0.22, 'triangle', 0.24, this.musicGain);
        this.playTone(m * 2, 0.11, 'sine', 0.06, this.musicGain);
      }
      if (b) {
        this.playTone(b, 0.28, 'sine', 0.34, this.musicGain);
      }
      if (c) {
        for (const freq of c) {
          this.playTone(freq, 0.75, 'sine', 0.07, this.musicGain);
        }
      }
      this.step++;
    };

    tick();
    this.musicTimer = window.setInterval(tick, stepMs);
  }

  private stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public play(name: SfxName) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;

    const jitter = 0.94 + Math.random() * 0.12;

    switch (name) {
      case 'click':
        this.playTone(540 * jitter, 0.06, 'triangle', 0.25, this.sfxGain, 320);
        break;
      case 'pop':
        this.playTone(420 * jitter, 0.09, 'sine', 0.32, this.sfxGain, 760 * jitter);
        break;
      case 'dice':
        for (let i = 0; i < 4; i++) {
          this.playTone(300 + i * 90, 0.05, 'triangle', 0.18, this.sfxGain, 180, i * 0.05);
        }
        break;
      case 'hop':
        this.playTone(360 * jitter, 0.1, 'sine', 0.28, this.sfxGain, 610 * jitter);
        break;
      case 'capture':
        this.playTone(523, 0.12, 'triangle', 0.32, this.sfxGain, 784);
        this.playTone(784, 0.16, 'sine', 0.28, this.sfxGain, 1046, 0.08);
        break;
      case 'chessMove':
        this.playTone(190 * jitter, 0.07, 'sine', 0.38, this.sfxGain, 95);
        break;
      case 'chessCapture':
        this.playTone(260, 0.09, 'triangle', 0.42, this.sfxGain, 110);
        this.playTone(410, 0.06, 'sine', 0.2, this.sfxGain, 220, 0.02);
        break;
      case 'bowDraw':
        this.playTone(220, 0.08, 'sine', 0.14, this.sfxGain, 310);
        break;
      case 'arrowShoot':
        this.playTone(620 * jitter, 0.16, 'triangle', 0.28, this.sfxGain, 210);
        break;
      case 'arrowHit':
        this.playTone(280, 0.08, 'triangle', 0.36, this.sfxGain, 120);
        this.playTone(740, 0.14, 'sine', 0.22, this.sfxGain, 880, 0.04);
        break;
      case 'carromClack':
        this.playTone(880 * jitter, 0.045, 'triangle', 0.34, this.sfxGain, 360);
        break;
      case 'carromPocket':
        this.playTone(340, 0.14, 'sine', 0.35, this.sfxGain, 520);
        this.playTone(520, 0.18, 'triangle', 0.24, this.sfxGain, 660, 0.07);
        break;
      case 'bump':
        this.playTone(170 * jitter, 0.12, 'sine', 0.42, this.sfxGain, 75);
        break;
      case 'splash':
        this.playTone(480, 0.22, 'sine', 0.32, this.sfxGain, 160);
        this.playTone(320, 0.24, 'triangle', 0.24, this.sfxGain, 110, 0.04);
        break;
      case 'paint':
        this.playTone(480 * jitter, 0.07, 'sine', 0.18, this.sfxGain, 640);
        break;
      case 'tankShoot':
        this.playTone(290 * jitter, 0.12, 'square', 0.18, this.sfxGain, 90);
        break;
      case 'bounce':
        this.playTone(580 * jitter, 0.07, 'triangle', 0.22, this.sfxGain, 440);
        break;
      case 'countdown':
        this.playTone(523.25, 0.12, 'triangle', 0.28, this.sfxGain);
        break;
      case 'win': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => {
          this.playTone(n, 0.22, 'triangle', 0.3, this.sfxGain, undefined, i * 0.09);
        });
        break;
      }
      case 'lose': {
        const notes = [392.0, 349.23, 311.13, 261.63];
        notes.forEach((n, i) => {
          this.playTone(n, 0.22, 'sine', 0.28, this.sfxGain, undefined, i * 0.11);
        });
        break;
      }
    }
  }
}

export const soundEngine = new SoundEngine();

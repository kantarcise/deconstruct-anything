import { DimensionId } from '../types/campaign';

const CHORD_FREQS: Record<DimensionId, number[]> = {
  'intimate-relationships': [220, 277.18, 329.63],
  'family-interaction': [196, 246.94, 293.66],
  friendships: [261.63, 329.63, 392.0],
  'job-career': [146.83, 220.0, 293.66],
  'education-creative': [246.94, 329.63, 440.0],
  'self-care': [174.61, 220.0, 261.63],
  'civic-responsibility': [196.0, 293.66, 392.0],
  'regulating-temptations': [164.81, 246.94, 329.63],
};

export class CampaignSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscs: OscillatorNode[] = [];
  private noiseNode: AudioBufferSourceNode | null = null;
  private enabled = false;

  constructor(private dimensionId: DimensionId) {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.mute();
    } else {
      this.start();
    }
    return this.enabled;
  }

  private onVisibilityChange = () => {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(document.hidden ? 0.0001 : 0.055, now, 0.12);
  };

  private start() {
    if (this.enabled) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.enabled = false;
      return;
    }

    try {
      // Reuse existing AudioContext if already created (prevents Safari AudioContext limit)
      if (!this.ctx) {
        const ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.connect(ctx.destination);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        filter.connect(master);

        const freqs = CHORD_FREQS[this.dimensionId] ?? [220, 330];
        this.oscs = freqs.map((f, idx) => {
          const osc = ctx.createOscillator();
          osc.type = idx === 0 ? 'sine' : 'triangle';
          osc.frequency.value = f;
          const g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.45 : 0.22;
          osc.connect(g);
          g.connect(filter);
          osc.start();
          return osc;
        });

        const bufSize = ctx.sampleRate * 2;
        const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * 0.25;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;
        noise.loop = true;

        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value =
          this.dimensionId === 'friendships' || this.dimensionId === 'civic-responsibility'
            ? 340
            : this.dimensionId === 'self-care'
            ? 680
            : 240;
        noiseFilter.Q.value = 1.4;

        const noiseGain = ctx.createGain();
        noiseGain.gain.value = 0.14;

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(master);
        noise.start();

        this.ctx = ctx;
        this.masterGain = master;
        this.noiseNode = noise;
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.055, now, 0.25);
      }
      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  private mute() {
    this.enabled = false;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      // Smooth exponential ramp down prevents audible click/pop
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }
  }

  public playUnlockChime(isSummit = false) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const freqs = CHORD_FREQS[this.dimensionId] ?? [261.63, 329.63, 392];
    const notes = isSummit
      ? [freqs[0] * 2, freqs[1] * 2, freqs[2] * 2]
      : [freqs[1] * 2, freqs[2] * 2];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);

      gain.gain.setValueAtTime(0.0008, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(1.4, now + i * 0.09 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.09 + 1.1);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 1.15);
    });
  }

  public stop() {
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.enabled = false;
    const ctx = this.ctx;
    const master = this.masterGain;
    const oscs = this.oscs;
    const noise = this.noiseNode;

    this.ctx = null;
    this.masterGain = null;
    this.oscs = [];
    this.noiseNode = null;

    if (!ctx) return;
    try {
      if (master) {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.0001, now, 0.04);
      }
      window.setTimeout(() => {
        try {
          oscs.forEach((o) => o.stop());
          noise?.stop();
          void ctx.close();
        } catch {
          // Ignore teardown errors
        }
      }, 180);
    } catch {
      // Ignore already-closed audio context errors
    }
  }
}

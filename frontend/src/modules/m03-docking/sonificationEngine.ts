/**
 * Opt-in procedural Web Audio API sonification for Module 3 docking playback.
 * Muted by default; automatically silenced when disabled or during formal exports.
 */

// Pentatonic base frequencies (Hz) mapped deterministically to amino acid letters
const AA_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

class SonificationEngine {
  private ctx: AudioContext | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private enabled = false;
  private volume = 0.2;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setEnabled(on: boolean, vol = this.volume) {
    this.enabled = on;
    this.volume = vol;
    if (!on) {
      this.stopAmbient();
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(this.volume * 0.14, this.ctx.currentTime, 0.1);
    }
  }

  /** Plays a short, pleasant amino-acid sequence-mapped arpeggio during docking entry */
  public playSequenceArpeggio(sequence: string) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const chars = (sequence || 'MKVLWAAL').slice(0, 8).toUpperCase().split('');
    const now = ctx.currentTime;
    chars.forEach((ch, idx) => {
      const freq = AA_SCALE[ch.charCodeAt(0) % AA_SCALE.length];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, this.volume * 0.22), now + idx * 0.11 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.38);
    });
  }

  /** Low-volume calm ambient pad while ligand is docked at the binding pocket */
  public startAmbient() {
    if (!this.enabled || this.droneOsc) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(130.81, ctx.currentTime); // warm C3
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, this.volume * 0.12), ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    this.droneOsc = osc;
    this.droneGain = gain;
  }

  public stopAmbient() {
    try {
      this.droneOsc?.stop();
      this.droneOsc?.disconnect();
      this.droneGain?.disconnect();
    } catch {
      // ignore
    }
    this.droneOsc = null;
    this.droneGain = null;
  }
}

export const sonificationEngine = new SonificationEngine();

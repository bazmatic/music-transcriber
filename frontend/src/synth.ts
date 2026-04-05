import type { NoteEvent } from "./api";

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class NotePlayer {
  private ctx: AudioContext | null = null;
  private scheduledNodes: OscillatorNode[] = [];
  private startTime = 0;
  private _duration = 0;
  private animationFrame = 0;
  private onProgress: ((time: number) => void) | null = null;
  private onEnd: (() => void) | null = null;

  play(
    events: NoteEvent[],
    onProgress?: (currentTime: number) => void,
    onEnd?: () => void,
  ) {
    this.stop();

    this.ctx = new AudioContext();
    this.onProgress = onProgress ?? null;
    this.onEnd = onEnd ?? null;
    this._duration = events.length > 0
      ? Math.max(...events.map((e) => e.end_time))
      : 0;

    // Master volume
    const master = this.ctx.createGain();
    master.gain.value = 0.5;
    master.connect(this.ctx.destination);

    // Compressor to prevent clipping when many notes play at once
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.connect(master);

    this.startTime = this.ctx.currentTime + 0.05;

    for (const event of events) {
      const freq = midiToFrequency(event.pitch_midi);
      const velocity = event.velocity / 127;
      const noteStart = this.startTime + event.start_time;
      const noteDuration = event.end_time - event.start_time;

      if (noteDuration <= 0) continue;

      // Use two oscillators for a richer sound
      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = freq;

      const osc2 = this.ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.value = freq;

      const gain = this.ctx.createGain();
      const noteGain = velocity * 0.4;

      // Simple envelope: attack -> sustain -> release
      // Use cancelAndHoldAtTime-safe approach
      const attackEnd = noteStart + Math.min(0.03, noteDuration * 0.1);
      const releaseStart = noteStart + noteDuration - Math.min(0.15, noteDuration * 0.3);

      gain.gain.setValueAtTime(0.001, noteStart);
      gain.gain.exponentialRampToValueAtTime(noteGain, attackEnd);
      if (releaseStart > attackEnd) {
        gain.gain.setValueAtTime(noteGain, releaseStart);
      }
      gain.gain.exponentialRampToValueAtTime(0.001, noteStart + noteDuration);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(compressor);

      osc.start(noteStart);
      osc.stop(noteStart + noteDuration + 0.02);
      osc2.start(noteStart);
      osc2.stop(noteStart + noteDuration + 0.02);

      this.scheduledNodes.push(osc, osc2);
    }

    // Progress tracking
    const tick = () => {
      if (!this.ctx) return;
      const elapsed = this.ctx.currentTime - this.startTime;
      if (elapsed >= this._duration) {
        this.onProgress?.(this._duration);
        this.stop();
        this.onEnd?.();
        return;
      }
      this.onProgress?.(Math.max(0, elapsed));
      this.animationFrame = requestAnimationFrame(tick);
    };
    this.animationFrame = requestAnimationFrame(tick);
  }

  stop() {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = 0;
    }
    for (const osc of this.scheduledNodes) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // already stopped
      }
    }
    this.scheduledNodes = [];
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
    }
  }
}

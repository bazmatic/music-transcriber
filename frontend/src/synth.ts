import type { NoteEvent } from "./api";

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class NotePlayer {
  private ctx: AudioContext | null = null;
  private scheduledNodes: { osc: OscillatorNode; gain: GainNode }[] = [];
  private startTime = 0;
  private _duration = 0;
  private animationFrame = 0;
  private onProgress: ((time: number) => void) | null = null;
  private onEnd: (() => void) | null = null;

  get playing(): boolean {
    return this.ctx !== null && this.ctx.state === "running" && this.scheduledNodes.length > 0;
  }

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

    const master = this.ctx.createGain();
    master.gain.value = 0.3;
    master.connect(this.ctx.destination);

    this.startTime = this.ctx.currentTime + 0.05;

    for (const event of events) {
      const freq = midiToFrequency(event.pitch_midi);
      const velocity = event.velocity / 127;
      const noteStart = this.startTime + event.start_time;
      const noteDuration = event.end_time - event.start_time;

      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = freq;

      const gain = this.ctx.createGain();
      // ADSR-like envelope
      const attack = Math.min(0.02, noteDuration * 0.1);
      const release = Math.min(0.1, noteDuration * 0.3);

      gain.gain.setValueAtTime(0, noteStart);
      gain.gain.linearRampToValueAtTime(velocity * 0.5, noteStart + attack);
      gain.gain.setValueAtTime(velocity * 0.5, noteStart + noteDuration - release);
      gain.gain.linearRampToValueAtTime(0, noteStart + noteDuration);

      osc.connect(gain);
      gain.connect(master);

      osc.start(noteStart);
      osc.stop(noteStart + noteDuration + 0.01);

      this.scheduledNodes.push({ osc, gain });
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
    for (const { osc, gain } of this.scheduledNodes) {
      try {
        osc.stop();
        osc.disconnect();
        gain.disconnect();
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

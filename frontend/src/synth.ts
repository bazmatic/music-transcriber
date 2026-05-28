import type { NoteEvent } from "./api";

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface InstrumentConfig {
  label: string;
  osc1: OscillatorType;
  osc2: OscillatorType;
  attackFactor: number;
  releaseFactor: number;
}

export const INSTRUMENTS: Record<string, InstrumentConfig> = {
  piano:   { label: "Piano",   osc1: "triangle", osc2: "sine",     attackFactor: 1,   releaseFactor: 1   },
  flute:   { label: "Flute",   osc1: "sine",     osc2: "sine",     attackFactor: 3,   releaseFactor: 2   },
  organ:   { label: "Organ",   osc1: "square",   osc2: "sawtooth", attackFactor: 0.1, releaseFactor: 0.1 },
  guitar:  { label: "Guitar",  osc1: "sawtooth", osc2: "triangle", attackFactor: 0.3, releaseFactor: 3   },
  strings: { label: "Strings", osc1: "sawtooth", osc2: "sawtooth", attackFactor: 5,   releaseFactor: 0.5 },
};

/**
 * Merge adjacent notes on the same pitch where the gap between them
 * is smaller than `maxGap` seconds. This fixes the stuttering caused
 * by basic-pitch splitting sustained notes into short segments.
 */
function mergeAdjacentNotes(events: NoteEvent[], maxGap = 0.05): NoteEvent[] {
  if (events.length === 0) return [];

  const sorted = [...events].sort(
    (a, b) => a.pitch_midi - b.pitch_midi || a.start_time - b.start_time,
  );

  const merged: NoteEvent[] = [];
  let current = { ...sorted[0] };

  for (let i = 1; i < sorted.length; i++) {
    const next = sorted[i];
    if (
      next.pitch_midi === current.pitch_midi &&
      next.start_time - current.end_time <= maxGap
    ) {
      // Extend current note to cover the next one
      current.end_time = Math.max(current.end_time, next.end_time);
      current.velocity = Math.max(current.velocity, next.velocity);
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);

  return merged;
}

export class NotePlayer {
  private ctx: AudioContext | null = null;
  private scheduledNodes: AudioScheduledSourceNode[] = [];
  private masterGain: GainNode | null = null;
  private startTime = 0;
  private _duration = 0;
  private animationFrame = 0;
  private onProgress: ((time: number) => void) | null = null;
  private onEnd: (() => void) | null = null;

  setVolume(volume: number) {
    if (this.masterGain) {
      this.masterGain.gain.value = volume;
    }
  }

  async play(
    events: NoteEvent[],
    onProgress?: (currentTime: number) => void,
    onEnd?: () => void,
    audioFile?: File,
    instrument?: InstrumentConfig,
    volume = 0.8,
  ) {
    const inst = instrument ?? INSTRUMENTS.piano;
    this.stop();

    const ctx = new AudioContext();
    this.ctx = ctx;

    // Must await resume — browsers suspend AudioContext until user gesture is processed
    await ctx.resume();

    this.onProgress = onProgress ?? null;
    this.onEnd = onEnd ?? null;
    this._duration = events.length > 0
      ? Math.max(...events.map((e) => e.end_time))
      : 0;

    // Merge fragmented notes on the same pitch before scheduling
    const merged = mergeAdjacentNotes(events);

    // Master volume
    const master = ctx.createGain();
    master.gain.value = volume;
    this.masterGain = master;
    master.connect(ctx.destination);

    // Compressor to prevent clipping when many notes play at once
    const compressor = ctx.createDynamicsCompressor();
    compressor.connect(master);

    // Decode original audio before locking startTime
    let originalAudioBuffer: AudioBuffer | null = null;
    if (audioFile) {
      try {
        const arrayBuffer = await audioFile.arrayBuffer();
        originalAudioBuffer = await ctx.decodeAudioData(arrayBuffer);
      } catch (err) {
        console.warn("Failed to decode original audio for playback:", err);
      }
    }

    this.startTime = ctx.currentTime + 0.1;

    for (const event of merged) {
      const freq = midiToFrequency(event.pitch_midi);
      const velocity = event.velocity / 127;
      const noteStart = this.startTime + event.start_time;
      const noteDuration = event.end_time - event.start_time;

      if (noteDuration <= 0) continue;

      const osc = ctx.createOscillator();
      osc.type = inst.osc1;
      osc.frequency.value = freq;

      const osc2 = ctx.createOscillator();
      osc2.type = inst.osc2;
      osc2.frequency.value = freq;

      const gain = ctx.createGain();
      const noteGain = Math.max(0.01, velocity * 0.4);

      const attackEnd = noteStart + Math.min(0.03 * inst.attackFactor, noteDuration * 0.1);
      const releaseStart = noteStart + noteDuration - Math.min(0.15 * inst.releaseFactor, noteDuration * 0.3);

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

    // Schedule original audio in the same AudioContext at the same startTime
    if (originalAudioBuffer) {
      const source = ctx.createBufferSource();
      source.buffer = originalAudioBuffer;
      source.connect(master);
      source.start(this.startTime);
      this.scheduledNodes.push(source);
    }

    // Progress tracking
    const tick = () => {
      if (!this.ctx || this.ctx !== ctx) return;
      const elapsed = ctx.currentTime - this.startTime;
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
    this.masterGain = null;
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
    }
  }
}

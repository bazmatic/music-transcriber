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
  private synthGain: GainNode | null = null;
  private startTime = 0;
  private _duration = 0;
  private animationFrame = 0;
  private onProgress: ((time: number) => void) | null = null;
  private onEnd: (() => void) | null = null;

  setVolume(volume: number) {
    if (this.synthGain) {
      this.synthGain.gain.value = volume;
    }
  }

  async play(
    events: NoteEvent[],
    onProgress?: (currentTime: number) => void,
    onEnd?: () => void,
    audioFile?: File,
    instrument?: InstrumentConfig,
    volume = 0.8,
    slide = false,
    audioVolume = 0.3,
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

    // Synth-only volume (does not affect original audio)
    const synthGain = ctx.createGain();
    synthGain.gain.value = volume;
    this.synthGain = synthGain;
    synthGain.connect(ctx.destination);

    // Compressor to prevent clipping when many notes play at once
    const compressor = ctx.createDynamicsCompressor();
    compressor.connect(synthGain);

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

    // Sort by time for slide detection; harmless when slide is off
    const notesByTime = [...merged].sort((a, b) => a.start_time - b.start_time);

    // For each note, find whether it should glide into the next one
    const slideTarget = new Map<number, NoteEvent>();
    const slidedInto = new Set<number>();
    if (slide) {
      for (let i = 0; i < notesByTime.length - 1; i++) {
        const gap = notesByTime[i + 1].start_time - notesByTime[i].end_time;
        if (gap >= 0 && gap <= 0.15 && !slidedInto.has(i + 1)) {
          slideTarget.set(i, notesByTime[i + 1]);
          slidedInto.add(i + 1);
        }
      }
    }

    for (let i = 0; i < notesByTime.length; i++) {
      if (slidedInto.has(i)) continue;

      const event = notesByTime[i];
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

      const nextNote = slideTarget.get(i);
      if (nextNote) {
        const slideStart = noteStart + noteDuration;
        const slideEnd = this.startTime + nextNote.start_time;
        const nextFreq = midiToFrequency(nextNote.pitch_midi);
        const nextNoteEnd = this.startTime + nextNote.end_time;
        const nextRelease = nextNoteEnd - Math.min(0.15 * inst.releaseFactor, (nextNote.end_time - nextNote.start_time) * 0.3);

        // Glide frequency across the gap into the next note's pitch
        osc.frequency.setValueAtTime(freq, slideStart);
        osc.frequency.linearRampToValueAtTime(nextFreq, slideEnd);
        osc2.frequency.setValueAtTime(freq, slideStart);
        osc2.frequency.linearRampToValueAtTime(nextFreq, slideEnd);

        // Hold gain through gap, release at end of next note
        if (releaseStart > attackEnd) gain.gain.setValueAtTime(noteGain, releaseStart);
        gain.gain.setValueAtTime(noteGain, slideStart);
        if (nextRelease > slideStart) gain.gain.setValueAtTime(noteGain, nextRelease);
        gain.gain.exponentialRampToValueAtTime(0.001, nextNoteEnd);

        osc.start(noteStart);
        osc.stop(nextNoteEnd + 0.02);
        osc2.start(noteStart);
        osc2.stop(nextNoteEnd + 0.02);
      } else {
        if (releaseStart > attackEnd) gain.gain.setValueAtTime(noteGain, releaseStart);
        gain.gain.exponentialRampToValueAtTime(0.001, noteStart + noteDuration);

        osc.start(noteStart);
        osc.stop(noteStart + noteDuration + 0.02);
        osc2.start(noteStart);
        osc2.stop(noteStart + noteDuration + 0.02);
      }

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(compressor);

      this.scheduledNodes.push(osc, osc2);
    }

    // Schedule original audio in the same AudioContext at the same startTime
    if (originalAudioBuffer) {
      const source = ctx.createBufferSource();
      source.buffer = originalAudioBuffer;
      const audioGain = ctx.createGain();
      audioGain.gain.value = audioVolume;
      source.connect(audioGain);
      audioGain.connect(ctx.destination);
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

  async renderToWav(
    events: NoteEvent[],
    instrument?: InstrumentConfig,
    volume = 0.8,
    slide = false,
    audioFile?: File,
    audioVolume = 0.3,
  ): Promise<void> {
    const inst = instrument ?? INSTRUMENTS.piano;
    const merged = mergeAdjacentNotes(events);
    if (merged.length === 0) return;

    // Decode source audio first so we know its duration for sizing the offline context
    let originalAudioBuffer: AudioBuffer | null = null;
    if (audioFile) {
      try {
        const tempCtx = new AudioContext();
        originalAudioBuffer = await tempCtx.decodeAudioData(await audioFile.arrayBuffer());
        await tempCtx.close();
      } catch (err) {
        console.warn("Failed to decode source audio for export:", err);
      }
    }

    const synthDuration = Math.max(...merged.map((e) => e.end_time)) + 0.5;
    const duration = originalAudioBuffer
      ? Math.max(synthDuration, originalAudioBuffer.duration + 0.1)
      : synthDuration;

    const sampleRate = 44100;
    const offlineCtx = new OfflineAudioContext(2, Math.ceil(sampleRate * duration), sampleRate);

    const synthGain = offlineCtx.createGain();
    synthGain.gain.value = volume;
    synthGain.connect(offlineCtx.destination);

    const compressor = offlineCtx.createDynamicsCompressor();
    compressor.connect(synthGain);

    const notesByTime = [...merged].sort((a, b) => a.start_time - b.start_time);
    const slideTarget = new Map<number, NoteEvent>();
    const slidedInto = new Set<number>();

    if (slide) {
      for (let i = 0; i < notesByTime.length - 1; i++) {
        const gap = notesByTime[i + 1].start_time - notesByTime[i].end_time;
        if (gap >= 0 && gap <= 0.15 && !slidedInto.has(i + 1)) {
          slideTarget.set(i, notesByTime[i + 1]);
          slidedInto.add(i + 1);
        }
      }
    }

    for (let i = 0; i < notesByTime.length; i++) {
      if (slidedInto.has(i)) continue;

      const event = notesByTime[i];
      const freq = midiToFrequency(event.pitch_midi);
      const velocity = event.velocity / 127;
      const noteStart = event.start_time;
      const noteDuration = event.end_time - event.start_time;

      if (noteDuration <= 0) continue;

      const osc = offlineCtx.createOscillator();
      osc.type = inst.osc1;
      osc.frequency.value = freq;

      const osc2 = offlineCtx.createOscillator();
      osc2.type = inst.osc2;
      osc2.frequency.value = freq;

      const gain = offlineCtx.createGain();
      const noteGain = Math.max(0.01, velocity * 0.4);
      const attackEnd = noteStart + Math.min(0.03 * inst.attackFactor, noteDuration * 0.1);
      const releaseStart = noteStart + noteDuration - Math.min(0.15 * inst.releaseFactor, noteDuration * 0.3);

      gain.gain.setValueAtTime(0.001, noteStart);
      gain.gain.exponentialRampToValueAtTime(noteGain, attackEnd);

      const nextNote = slideTarget.get(i);
      if (nextNote) {
        const slideStart = noteStart + noteDuration;
        const slideEnd = nextNote.start_time;
        const nextFreq = midiToFrequency(nextNote.pitch_midi);
        const nextNoteEnd = nextNote.end_time;
        const nextRelease = nextNoteEnd - Math.min(0.15 * inst.releaseFactor, (nextNote.end_time - nextNote.start_time) * 0.3);

        osc.frequency.setValueAtTime(freq, slideStart);
        osc.frequency.linearRampToValueAtTime(nextFreq, slideEnd);
        osc2.frequency.setValueAtTime(freq, slideStart);
        osc2.frequency.linearRampToValueAtTime(nextFreq, slideEnd);

        if (releaseStart > attackEnd) gain.gain.setValueAtTime(noteGain, releaseStart);
        gain.gain.setValueAtTime(noteGain, slideStart);
        if (nextRelease > slideStart) gain.gain.setValueAtTime(noteGain, nextRelease);
        gain.gain.exponentialRampToValueAtTime(0.001, nextNoteEnd);

        osc.start(noteStart);
        osc.stop(nextNoteEnd + 0.02);
        osc2.start(noteStart);
        osc2.stop(nextNoteEnd + 0.02);
      } else {
        if (releaseStart > attackEnd) gain.gain.setValueAtTime(noteGain, releaseStart);
        gain.gain.exponentialRampToValueAtTime(0.001, noteStart + noteDuration);

        osc.start(noteStart);
        osc.stop(noteStart + noteDuration + 0.02);
        osc2.start(noteStart);
        osc2.stop(noteStart + noteDuration + 0.02);
      }

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(compressor);
    }

    if (originalAudioBuffer) {
      const source = offlineCtx.createBufferSource();
      source.buffer = originalAudioBuffer;
      const audioGain = offlineCtx.createGain();
      audioGain.gain.value = audioVolume;
      source.connect(audioGain);
      audioGain.connect(offlineCtx.destination);
      source.start(0);
    }

    const audioBuffer = await offlineCtx.startRendering();
    const blob = encodeWav(audioBuffer);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "piano-roll.wav";
    a.click();
    URL.revokeObjectURL(url);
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
    this.synthGain = null;
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
    }
  }
}

function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataLength = buffer.length * blockAlign;
  const arrayBuf = new ArrayBuffer(44 + dataLength);
  const view = new DataView(arrayBuf);

  const str = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  str(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  str(8, "WAVE");
  str(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  str(36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuf], { type: "audio/wav" });
}

import type { NoteEvent } from "./api";

const NOTE_NAMES_SHARP = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
const NOTE_NAMES_FLAT = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"];

// Keys that conventionally use flats
const FLAT_KEYS = new Set(["F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm", "Abm"]);

export interface StaffNote {
  keys: string[];
  duration: string;
  isRest: boolean;
}

export interface Measure {
  notes: StaffNote[];
}

/**
 * Convert MIDI pitch number to VexFlow key string (e.g., "c#/4")
 */
function midiToVexKey(midi: number, useFlats: boolean): string {
  const names = useFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  const octave = Math.floor(midi / 12) - 1;
  const note = names[midi % 12];
  return `${note}/${octave}`;
}

/**
 * Quantize a time value to the nearest grid division.
 * Returns the quantized time in beats.
 */
function quantizeToGrid(timeInBeats: number, gridSize: number): number {
  return Math.round(timeInBeats / gridSize) * gridSize;
}

/**
 * Map a duration in beats to a VexFlow duration string.
 * Returns the closest standard note duration.
 */
function beatsToDuration(beats: number): { duration: string; ticks: number } {
  // Standard durations in beats (at quarter = 1 beat)
  const durations: [number, string][] = [
    [4, "w"],
    [3, "hd"],
    [2, "h"],
    [1.5, "qd"],
    [1, "q"],
    [0.75, "8d"],
    [0.5, "8"],
    [0.25, "16"],
    [0.125, "32"],
  ];

  let best = durations[durations.length - 1];
  let bestDiff = Infinity;

  for (const d of durations) {
    const diff = Math.abs(beats - d[0]);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = d;
    }
  }

  return { duration: best[1], ticks: best[0] };
}

/**
 * Convert note events into measures of VexFlow-compatible notes.
 *
 * @param events - Raw note events from transcription
 * @param bpm - Tempo (basic-pitch defaults to 120)
 * @param keySignature - Key signature string (e.g., "G", "Dm")
 * @param beatsPerMeasure - Time signature numerator
 */
export function eventsToMeasures(
  events: NoteEvent[],
  bpm: number,
  keySignature: string,
  beatsPerMeasure: number,
): Measure[] {
  if (events.length === 0) return [];

  const useFlats = FLAT_KEYS.has(keySignature);
  const beatDuration = 60 / bpm; // seconds per beat
  const gridSize = 0.25; // quantize to 16th notes

  interface QuantizedNote {
    startBeat: number;
    endBeat: number;
    pitchMidi: number;
  }

  // Calculate octave shift to center notes in treble clef range
  const sortedPitches = events.map((e) => e.pitch_midi).sort((a, b) => a - b);
  const medianPitch = sortedPitches[Math.floor(sortedPitches.length / 2)];
  const targetCenter = 72; // C5
  const octaveShift = Math.round((targetCenter - medianPitch) / 12) * 12;

  // Quantize to beat grid
  let quantized: QuantizedNote[] = events
    .map((e) => ({
      startBeat: quantizeToGrid(e.start_time / beatDuration, gridSize),
      endBeat: quantizeToGrid(e.end_time / beatDuration, gridSize),
      pitchMidi: e.pitch_midi + octaveShift,
    }))
    .filter((n) => n.endBeat > n.startBeat);

  if (quantized.length === 0) return [];

  // Sort by start, then by pitch descending (prefer higher melody note)
  quantized.sort((a, b) => a.startBeat - b.startBeat || b.pitchMidi - a.pitchMidi);

  // Merge adjacent same-pitch notes (same logic as synth)
  const merged: QuantizedNote[] = [];
  let current = { ...quantized[0] };
  for (let i = 1; i < quantized.length; i++) {
    const next = quantized[i];
    if (
      next.pitchMidi === current.pitchMidi &&
      next.startBeat - current.endBeat <= gridSize
    ) {
      current.endBeat = Math.max(current.endBeat, next.endBeat);
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);

  // Flatten to monophonic: walk a timeline cursor and skip notes that
  // overlap with an already-placed note. This keeps the first (highest pitch)
  // note at each time slot.
  merged.sort((a, b) => a.startBeat - b.startBeat || b.pitchMidi - a.pitchMidi);
  const mono: QuantizedNote[] = [];
  let timelineCursor = -Infinity;
  for (const note of merged) {
    if (note.startBeat >= timelineCursor - 0.001) {
      mono.push(note);
      timelineCursor = note.endBeat;
    }
    // else: overlaps with previous note, skip it
  }

  const totalBeats = Math.max(...mono.map((n) => n.endBeat));
  const numMeasures = Math.ceil(totalBeats / beatsPerMeasure);
  const measures: Measure[] = [];

  for (let m = 0; m < numMeasures; m++) {
    const measureStart = m * beatsPerMeasure;
    const measureEnd = measureStart + beatsPerMeasure;
    const measureNotes: StaffNote[] = [];
    let cursor = measureStart;

    const notesInMeasure = mono.filter(
      (n) => n.startBeat >= measureStart && n.startBeat < measureEnd,
    );

    for (const note of notesInMeasure) {
      // Fill gap with rests
      if (note.startBeat > cursor + 0.001) {
        fillWithDurations(note.startBeat - cursor, measureNotes, true);
        cursor = note.startBeat;
      }

      // Clip note to measure boundary
      const noteEnd = Math.min(note.endBeat, measureEnd);
      const durationBeats = noteEnd - cursor;

      if (durationBeats > 0.001) {
        const { duration, ticks } = beatsToDuration(durationBeats);
        measureNotes.push({
          keys: [midiToVexKey(note.pitchMidi, useFlats)],
          duration,
          isRest: false,
        });
        cursor += ticks;
      }
    }

    // Fill remaining beats with rests
    if (measureEnd - cursor > 0.001) {
      fillWithDurations(measureEnd - cursor, measureNotes, true);
    }

    measures.push({ notes: measureNotes });
  }

  return measures;
}

/**
 * Fill a gap with the largest possible standard durations (rests or notes).
 */
function fillWithDurations(
  beats: number,
  output: StaffNote[],
  isRest: boolean,
): void {
  const standardBeats = [4, 2, 1, 0.5, 0.25, 0.125];
  let remaining = beats;

  while (remaining > 0.0625) {
    let placed = false;
    for (const sb of standardBeats) {
      if (sb <= remaining + 0.001) {
        const { duration } = beatsToDuration(sb);
        const restDuration = isRest ? duration + "r" : duration;
        output.push({
          keys: isRest ? ["b/4"] : [],
          duration: restDuration,
          isRest,
        });
        remaining -= sb;
        placed = true;
        break;
      }
    }
    if (!placed) break; // safety valve
  }
}

/**
 * All supported key signatures for the dropdown.
 */
export const KEY_SIGNATURES = [
  // Major keys
  { label: "C major", value: "C" },
  { label: "G major", value: "G" },
  { label: "D major", value: "D" },
  { label: "A major", value: "A" },
  { label: "E major", value: "E" },
  { label: "B major", value: "B" },
  { label: "F# major", value: "F#" },
  { label: "F major", value: "F" },
  { label: "Bb major", value: "Bb" },
  { label: "Eb major", value: "Eb" },
  { label: "Ab major", value: "Ab" },
  { label: "Db major", value: "Db" },
  // Minor keys
  { label: "A minor", value: "Am" },
  { label: "E minor", value: "Em" },
  { label: "B minor", value: "Bm" },
  { label: "F# minor", value: "F#m" },
  { label: "C# minor", value: "C#m" },
  { label: "D minor", value: "Dm" },
  { label: "G minor", value: "Gm" },
  { label: "C minor", value: "Cm" },
  { label: "F minor", value: "Fm" },
  { label: "Bb minor", value: "Bbm" },
  { label: "Eb minor", value: "Ebm" },
];

export interface NoteEvent {
  start_time: number;
  end_time: number;
  pitch_midi: number;
  velocity: number;
  pitch_bend: number | null;
}

export interface TranscribeResponse {
  job_id: string;
  midi_download_url: string;
  csv_download_url: string;
  note_events: NoteEvent[];
  duration: number;
}

export interface TranscribeParams {
  onsetThreshold: number;    // 0.05–0.95
  frameThreshold: number;    // 0.05–0.95
  minimumNoteLength: number; // 10–500 ms
}

export const DEFAULT_TRANSCRIBE_PARAMS: TranscribeParams = {
  onsetThreshold: 0.6,
  frameThreshold: 0.5,
  minimumNoteLength: 80,
};

const API_BASE = "";

export async function transcribe(file: File, params: TranscribeParams): Promise<TranscribeResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("onset_threshold", String(params.onsetThreshold));
  formData.append("frame_threshold", String(params.frameThreshold));
  formData.append("minimum_note_length", String(Math.round(params.minimumNoteLength)));

  const response = await fetch(`${API_BASE}/api/transcribe`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(error.detail || `HTTP ${response.status}`);
  }

  return response.json();
}

export function getDownloadUrl(path: string): string {
  return `${API_BASE}${path}`;
}

/**
 * Absorb short "slide" notes into the longer note that follows.
 * When a very short note (under maxSlideLength) is immediately followed
 * (gap < maxGap) by a longer note 1-2 semitones away, the short note
 * is a pitch detection artifact. Remove it and extend the following
 * note's start time back to cover the gap.
 */
export function cleanSlideArtifacts(
  events: NoteEvent[],
  maxSlideLength = 0.12,
  maxGap = 0.05,
): NoteEvent[] {
  if (events.length < 2) return events;

  const sorted = [...events].sort((a, b) => a.start_time - b.start_time);
  const removed = new Set<number>();

  for (let i = 0; i < sorted.length - 1; i++) {
    if (removed.has(i)) continue;

    const current = sorted[i];
    const currentDuration = current.end_time - current.start_time;

    if (currentDuration > maxSlideLength) continue;

    // Look for a following note that starts near when this one ends
    for (let j = i + 1; j < sorted.length; j++) {
      if (removed.has(j)) continue;

      const next = sorted[j];
      const gap = next.start_time - current.end_time;

      if (gap > maxGap) break; // too far apart
      if (gap < -maxGap) continue; // overlapping significantly

      const semitoneDistance = Math.abs(next.pitch_midi - current.pitch_midi);
      const nextDuration = next.end_time - next.start_time;

      if (semitoneDistance >= 1 && semitoneDistance <= 2 && nextDuration > currentDuration * 2) {
        // This is a slide artifact — absorb into the next note
        sorted[j] = {
          ...next,
          start_time: current.start_time,
        };
        removed.add(i);
        break;
      }
    }
  }

  return sorted.filter((_, i) => !removed.has(i));
}

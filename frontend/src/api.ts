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

const API_BASE = "";

export async function transcribe(file: File): Promise<TranscribeResponse> {
  const formData = new FormData();
  formData.append("file", file);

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

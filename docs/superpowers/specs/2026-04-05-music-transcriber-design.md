# Music Transcriber Web App — Design Spec

## Overview

A web application that allows users to upload audio files and receive music transcription data: MIDI files, note event CSVs, and an interactive piano roll visualization. Powered by Spotify's [basic-pitch](https://github.com/spotify/basic-pitch) model.

## Architecture

Monorepo with two apps:

- **Backend:** Python FastAPI server wrapping basic-pitch
- **Frontend:** React + Vite (TypeScript), using pnpm

```
music-transcriber/
├── backend/
│   ├── main.py            # FastAPI app, endpoints, CORS
│   ├── transcribe.py      # basic-pitch wrapper
│   ├── requirements.txt
│   └── uploads/           # temp file storage (gitignored)
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── tsconfig.json
│   └── src/
│       ├── App.tsx
│       ├── main.tsx
│       ├── api.ts          # fetch wrapper for backend
│       └── components/
│           ├── UploadForm.tsx
│           ├── ProgressBar.tsx
│           ├── PianoRoll.tsx
│           └── ResultsPanel.tsx
└── README.md
```

## Backend

### Dependencies

- `fastapi` — web framework
- `uvicorn` — ASGI server
- `basic-pitch` — music transcription model
- `python-multipart` — file upload handling

### Endpoints

#### `POST /api/transcribe`

Accepts multipart form data with a single audio file.

**Allowed formats:** `.mp3`, `.ogg`, `.wav`, `.flac`, `.m4a`

**Process:**
1. Validate file extension
2. Save to `uploads/` with a UUID filename
3. Run `basic_pitch.inference.predict()` on the file
4. Generate MIDI file and CSV from results
5. Return JSON response with note events and download URLs
6. Clean up uploaded audio file (keep generated outputs for download)

**Response:**
```json
{
  "job_id": "uuid-string",
  "midi_download_url": "/api/download/{job_id}/midi",
  "csv_download_url": "/api/download/{job_id}/csv",
  "note_events": [
    {
      "start_time": 0.5,
      "end_time": 1.2,
      "pitch_midi": 60,
      "velocity": 80,
      "pitch_bend": null
    }
  ],
  "duration": 3.5
}
```

#### `GET /api/download/{job_id}/{format}`

Returns the generated MIDI or CSV file for download.

- `format` is `midi` or `csv`
- Returns 404 if job_id doesn't exist
- Files are stored in `uploads/{job_id}/` directory

### Error Handling

- 400 for unsupported file types
- 413 for files over 50MB
- 500 with message if transcription fails

### CORS

Allow `http://localhost:5173` (Vite dev server) in development.

## Frontend

### Tech Stack

- React 18+ with TypeScript
- Vite as build tool
- pnpm as package manager
- No component library — plain CSS for MVP

### Components

#### `UploadForm`

- File input accepting audio formats (`.mp3`, `.ogg`, `.wav`, `.flac`, `.m4a`)
- Click-to-select file picker
- Displays selected filename before upload
- Submit button triggers upload
- Shows validation error for unsupported formats

#### `ProgressBar`

- Simple indeterminate progress bar shown during transcription
- Displays "Transcribing..." text

#### `PianoRoll`

- HTML5 Canvas rendering
- X-axis: time in seconds
- Y-axis: MIDI pitch (0-127, but zoomed to the range of detected notes)
- Each note: colored rectangle
  - X position = start_time, width = duration
  - Y position = pitch_midi
  - Color intensity = velocity (brighter = louder)
- Grid lines at 1-second intervals on X-axis
- Pitch labels on Y-axis (e.g., C4, D4, E4)
- Mouse wheel to zoom, click-drag to pan

#### `ResultsPanel`

- Two download buttons: "Download MIDI" and "Download CSV"
- Note events table with columns: Pitch, Note Name, Start (s), End (s), Duration (s), Velocity
- Sortable by any column

### User Flow

1. User lands on page, sees upload form
2. Selects an audio file, clicks "Transcribe"
3. Progress bar appears while backend processes
4. On completion:
   - Piano roll renders with detected notes
   - Download buttons appear
   - Note events table populates below

### API Client (`api.ts`)

Single function:

```typescript
async function transcribe(file: File): Promise<TranscribeResponse>
```

Posts file to `/api/transcribe`, returns typed response.

## Data Types

### NoteEvent

```typescript
interface NoteEvent {
  start_time: number;
  end_time: number;
  pitch_midi: number;
  velocity: number;
  pitch_bend: number | null;
}

interface TranscribeResponse {
  job_id: string;
  midi_download_url: string;
  csv_download_url: string;
  note_events: NoteEvent[];
  duration: number;
}
```

## Non-Goals (for MVP)

- User accounts or saved history
- Real-time streaming transcription
- Audio playback synced with piano roll
- Multiple simultaneous file processing
- Deployment/containerization (local dev only for now)
- Drag-and-drop upload
- Tempo/beat detection grid lines

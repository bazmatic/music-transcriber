# Music Transcriber

Upload an audio file and get back a MIDI transcription with sheet music notation and a piano roll visualisation.

## What it does

- Accepts audio uploads (MP3, WAV, OGG, FLAC, M4A, up to 50MB)
- Transcribes audio to notes using [Basic Pitch](https://basicpitch.spotify.com/) (Spotify's ML model)
- Displays a piano roll and sheet music with selectable key signature
- Plays back the transcribed notes in the browser via Web Audio
- Exports MIDI and CSV note data

## Stack

| Layer | Tech |
|-------|------|
| Backend | Python, FastAPI, Basic Pitch |
| Frontend | React, TypeScript, Vite, VexFlow |

## Running locally

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn backend.main:app --reload
```

Runs on `http://localhost:8000`.

### Frontend

```bash
cd frontend
pnpm install
pnpm dev
```

Runs on `http://localhost:5173`.

## API

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/transcribe` | POST | Upload audio, returns note events + download URLs |
| `/api/download/{job_id}/midi` | GET | Download MIDI file |
| `/api/download/{job_id}/csv` | GET | Download CSV note events |

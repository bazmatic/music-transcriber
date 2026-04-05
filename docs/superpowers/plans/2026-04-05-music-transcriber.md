# Music Transcriber Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a web app where users upload audio and get MIDI transcription, CSV note events, and an interactive piano roll visualization.

**Architecture:** FastAPI backend wraps Spotify's basic-pitch model to transcribe uploaded audio files. React + Vite frontend provides upload UI, piano roll canvas, and download links. Communication via REST API with multipart file upload.

**Tech Stack:** Python 3.10+, FastAPI, basic-pitch, uvicorn; React 18, TypeScript, Vite, pnpm

---

## File Structure

```
music-transcriber/
├── backend/
│   ├── main.py              # FastAPI app: endpoints, CORS, file validation
│   ├── transcribe.py         # basic-pitch wrapper: predict, generate MIDI/CSV
│   ├── requirements.txt      # Python dependencies
│   ├── tests/
│   │   ├── test_transcribe.py  # Unit tests for transcription logic
│   │   └── test_api.py         # Integration tests for API endpoints
│   └── uploads/               # Temp storage (gitignored)
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── tsconfig.json
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx             # Root component, state management
│       ├── App.css             # Global styles
│       ├── api.ts              # Backend API client
│       └── components/
│           ├── UploadForm.tsx   # File picker + submit
│           ├── ProgressBar.tsx  # Indeterminate loading indicator
│           ├── PianoRoll.tsx    # Canvas-based note visualization
│           └── ResultsPanel.tsx # Download buttons + note events table
├── .gitignore
└── README.md
```

---

### Task 1: Project Scaffolding and Git Init

**Files:**
- Create: `.gitignore`
- Create: `backend/requirements.txt`
- Create: `frontend/` (via Vite scaffold)

- [ ] **Step 1: Initialize git repo**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
git init
```

- [ ] **Step 2: Create .gitignore**

```gitignore
# Python
__pycache__/
*.pyc
*.egg-info/
.venv/
backend/uploads/

# Node
node_modules/
dist/

# IDE
.vscode/
.idea/

# OS
.DS_Store
```

- [ ] **Step 3: Create backend requirements.txt**

```bash
mkdir -p backend
```

```
fastapi==0.115.12
uvicorn==0.34.2
python-multipart==0.0.20
basic-pitch==0.6.1
```

- [ ] **Step 4: Create Python virtual environment and install dependencies**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
```

- [ ] **Step 5: Scaffold React frontend with Vite**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
pnpm create vite frontend --template react-ts
cd frontend
pnpm install
```

- [ ] **Step 6: Create uploads directory**

```bash
mkdir -p backend/uploads
touch backend/uploads/.gitkeep
```

- [ ] **Step 7: Commit**

```bash
git add .gitignore backend/requirements.txt backend/uploads/.gitkeep frontend/
git commit -m "chore: scaffold project with FastAPI backend and React frontend"
```

---

### Task 2: Backend Transcription Module

**Files:**
- Create: `backend/transcribe.py`
- Create: `backend/tests/__init__.py`
- Create: `backend/tests/test_transcribe.py`

- [ ] **Step 1: Write the failing test for transcribe_audio**

Create `backend/tests/__init__.py` (empty file).

Create `backend/tests/test_transcribe.py`:

```python
import os
import tempfile
from pathlib import Path

import pytest


def test_transcribe_audio_returns_note_events_and_files():
    """Test that transcribe_audio returns note events, MIDI path, and CSV path."""
    from backend.transcribe import transcribe_audio

    # Use a short silent WAV as test input — basic-pitch handles it, returns empty/minimal notes
    # Generate a 1-second silent WAV file
    import wave
    import struct

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
        test_audio_path = f.name
        sample_rate = 22050
        duration = 1
        num_samples = sample_rate * duration
        with wave.open(f.name, "w") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(sample_rate)
            wav.writeframes(struct.pack(f"<{num_samples}h", *([0] * num_samples)))

    try:
        with tempfile.TemporaryDirectory() as output_dir:
            result = transcribe_audio(test_audio_path, output_dir)

            assert "note_events" in result
            assert "midi_path" in result
            assert "csv_path" in result
            assert "duration" in result
            assert isinstance(result["note_events"], list)
            assert os.path.exists(result["midi_path"])
            assert result["midi_path"].endswith(".mid")
            assert os.path.exists(result["csv_path"])
            assert result["csv_path"].endswith(".csv")
            assert isinstance(result["duration"], float)
            assert result["duration"] > 0
    finally:
        os.unlink(test_audio_path)


def test_transcribe_audio_note_event_structure():
    """Test that each note event has the expected fields."""
    from backend.transcribe import transcribe_audio

    import wave
    import struct
    import math
    import tempfile

    # Generate a 1-second WAV with a 440Hz sine wave (A4) to get at least one note
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
        test_audio_path = f.name
        sample_rate = 22050
        duration = 1
        num_samples = sample_rate * duration
        samples = [int(32767 * math.sin(2 * math.pi * 440 * t / sample_rate)) for t in range(num_samples)]
        with wave.open(f.name, "w") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(sample_rate)
            wav.writeframes(struct.pack(f"<{num_samples}h", *samples))

    try:
        with tempfile.TemporaryDirectory() as output_dir:
            result = transcribe_audio(test_audio_path, output_dir)

            if len(result["note_events"]) > 0:
                event = result["note_events"][0]
                assert "start_time" in event
                assert "end_time" in event
                assert "pitch_midi" in event
                assert "velocity" in event
                assert "pitch_bend" in event
                assert isinstance(event["start_time"], float)
                assert isinstance(event["end_time"], float)
                assert isinstance(event["pitch_midi"], int)
                assert isinstance(event["velocity"], int)
    finally:
        os.unlink(test_audio_path)
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
source backend/.venv/bin/activate
python -m pytest backend/tests/test_transcribe.py -v
```

Expected: FAIL with `ModuleNotFoundError: No module named 'backend.transcribe'`

- [ ] **Step 3: Implement transcribe.py**

Create `backend/transcribe.py`:

```python
import csv
import os
from pathlib import Path
from typing import Any

from basic_pitch.inference import predict, predict_and_save
from basic_pitch import ICASSP_2022_MODEL_PATH


def transcribe_audio(audio_path: str, output_dir: str) -> dict[str, Any]:
    """Run basic-pitch on an audio file and return note events + output file paths.

    Args:
        audio_path: Path to the input audio file.
        output_dir: Directory to write MIDI and CSV outputs.

    Returns:
        Dict with keys: note_events, midi_path, csv_path, duration.
    """
    model_output, midi_data, note_events = predict(audio_path)

    # Save MIDI
    midi_path = os.path.join(output_dir, "transcription.mid")
    midi_data.write(midi_path)

    # Build note event dicts
    note_event_dicts = []
    for start_time, end_time, pitch, velocity, pitch_bend_list in note_events:
        pitch_bend = pitch_bend_list if pitch_bend_list is not None else None
        note_event_dicts.append({
            "start_time": round(float(start_time), 4),
            "end_time": round(float(end_time), 4),
            "pitch_midi": int(pitch),
            "velocity": int(velocity),
            "pitch_bend": pitch_bend,
        })

    # Save CSV
    csv_path = os.path.join(output_dir, "note_events.csv")
    with open(csv_path, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["start_time", "end_time", "pitch_midi", "velocity", "pitch_bend"])
        writer.writeheader()
        writer.writerows(note_event_dicts)

    # Calculate duration from note events or model output
    duration = 0.0
    if note_event_dicts:
        duration = max(e["end_time"] for e in note_event_dicts)
    else:
        # Estimate from model output shape (frames * hop_size / sample_rate)
        # basic-pitch uses 22050 Hz sample rate and 256 hop size
        if hasattr(model_output, "get") and "note" in model_output:
            duration = float(len(model_output["note"]) * 256 / 22050)
        else:
            duration = 0.0

    return {
        "note_events": note_event_dicts,
        "midi_path": midi_path,
        "csv_path": csv_path,
        "duration": duration,
    }
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
source backend/.venv/bin/activate
PYTHONPATH=. python -m pytest backend/tests/test_transcribe.py -v
```

Expected: PASS (both tests)

- [ ] **Step 5: Commit**

```bash
git add backend/transcribe.py backend/tests/
git commit -m "feat: add transcription module wrapping basic-pitch"
```

---

### Task 3: Backend API Endpoints

**Files:**
- Create: `backend/main.py`
- Create: `backend/tests/test_api.py`

- [ ] **Step 1: Write failing tests for API endpoints**

Create `backend/tests/test_api.py`:

```python
import io
import math
import struct
import wave

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    from backend.main import app
    return TestClient(app)


@pytest.fixture
def sine_wav_bytes():
    """Generate a 1-second 440Hz sine WAV in memory."""
    buf = io.BytesIO()
    sample_rate = 22050
    duration = 1
    num_samples = sample_rate * duration
    samples = [int(32767 * math.sin(2 * math.pi * 440 * t / sample_rate)) for t in range(num_samples)]
    with wave.open(buf, "w") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(struct.pack(f"<{num_samples}h", *samples))
    buf.seek(0)
    return buf.read()


def test_transcribe_endpoint_returns_note_events(client, sine_wav_bytes):
    response = client.post(
        "/api/transcribe",
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 200
    data = response.json()
    assert "job_id" in data
    assert "midi_download_url" in data
    assert "csv_download_url" in data
    assert "note_events" in data
    assert "duration" in data
    assert isinstance(data["note_events"], list)


def test_transcribe_endpoint_rejects_unsupported_format(client):
    response = client.post(
        "/api/transcribe",
        files={"file": ("test.txt", b"not audio", "text/plain")},
    )
    assert response.status_code == 400
    assert "Unsupported" in response.json()["detail"]


def test_download_midi(client, sine_wav_bytes):
    # First transcribe
    response = client.post(
        "/api/transcribe",
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    job_id = response.json()["job_id"]

    # Then download MIDI
    response = client.get(f"/api/download/{job_id}/midi")
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/midi"


def test_download_csv(client, sine_wav_bytes):
    response = client.post(
        "/api/transcribe",
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    job_id = response.json()["job_id"]

    response = client.get(f"/api/download/{job_id}/csv")
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]


def test_download_nonexistent_job(client):
    response = client.get("/api/download/nonexistent/midi")
    assert response.status_code == 404
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
source backend/.venv/bin/activate
PYTHONPATH=. python -m pytest backend/tests/test_api.py -v
```

Expected: FAIL with `ModuleNotFoundError: No module named 'backend.main'`

- [ ] **Step 3: Implement main.py**

Create `backend/main.py`:

```python
import os
import uuid
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from backend.transcribe import transcribe_audio

app = FastAPI(title="Music Transcriber API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = Path(__file__).parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {".mp3", ".ogg", ".wav", ".flac", ".m4a"}
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB


@app.post("/api/transcribe")
async def transcribe(file: UploadFile = File(...)):
    # Validate extension
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}")

    # Read and check size
    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File too large (max 50MB)")

    # Save uploaded file
    job_id = str(uuid.uuid4())
    job_dir = UPLOAD_DIR / job_id
    job_dir.mkdir(parents=True)

    input_path = job_dir / f"input{ext}"
    input_path.write_bytes(contents)

    # Run transcription
    try:
        result = transcribe_audio(str(input_path), str(job_dir))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {e}")

    # Clean up input file
    input_path.unlink(missing_ok=True)

    return {
        "job_id": job_id,
        "midi_download_url": f"/api/download/{job_id}/midi",
        "csv_download_url": f"/api/download/{job_id}/csv",
        "note_events": result["note_events"],
        "duration": result["duration"],
    }


@app.get("/api/download/{job_id}/{format}")
async def download(job_id: str, format: str):
    job_dir = UPLOAD_DIR / job_id

    if not job_dir.exists():
        raise HTTPException(status_code=404, detail="Job not found")

    if format == "midi":
        file_path = job_dir / "transcription.mid"
        if not file_path.exists():
            raise HTTPException(status_code=404, detail="MIDI file not found")
        return FileResponse(file_path, media_type="audio/midi", filename="transcription.mid")
    elif format == "csv":
        file_path = job_dir / "note_events.csv"
        if not file_path.exists():
            raise HTTPException(status_code=404, detail="CSV file not found")
        return FileResponse(file_path, media_type="text/csv", filename="note_events.csv")
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported format: {format}")
```

- [ ] **Step 4: Install test dependencies and run tests**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
source backend/.venv/bin/activate
pip install pytest httpx
PYTHONPATH=. python -m pytest backend/tests/test_api.py -v
```

Expected: PASS (all 5 tests)

- [ ] **Step 5: Commit**

```bash
git add backend/main.py backend/tests/test_api.py
git commit -m "feat: add FastAPI endpoints for transcription and file download"
```

---

### Task 4: Backend Run Script

**Files:**
- Modify: `backend/main.py` (add `__main__` block)

- [ ] **Step 1: Add __main__ block to main.py**

Append to the bottom of `backend/main.py`:

```python

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
```

- [ ] **Step 2: Test that the server starts**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
source backend/.venv/bin/activate
PYTHONPATH=. timeout 5 python -m backend.main || true
```

Expected: Server starts and binds to port 8000 (timeout kills it after 5 seconds).

- [ ] **Step 3: Commit**

```bash
git add backend/main.py
git commit -m "feat: add uvicorn run script to backend"
```

---

### Task 5: Frontend API Client

**Files:**
- Create: `frontend/src/api.ts`

- [ ] **Step 1: Remove Vite boilerplate**

Delete the default Vite boilerplate files that won't be needed:

```bash
rm -f frontend/src/App.css frontend/src/index.css frontend/src/assets/react.svg frontend/public/vite.svg
```

- [ ] **Step 2: Create api.ts**

Create `frontend/src/api.ts`:

```typescript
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

const API_BASE = "http://localhost:8000";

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
```

- [ ] **Step 3: Commit**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
git add frontend/src/api.ts
git commit -m "feat: add API client for backend communication"
```

---

### Task 6: UploadForm Component

**Files:**
- Create: `frontend/src/components/UploadForm.tsx`

- [ ] **Step 1: Create UploadForm.tsx**

```tsx
import { useState, useRef } from "react";

const ALLOWED_EXTENSIONS = [".mp3", ".ogg", ".wav", ".flac", ".m4a"];

interface UploadFormProps {
  onSubmit: (file: File) => void;
  disabled: boolean;
}

export function UploadForm({ onSubmit, disabled }: UploadFormProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setError(null);

    if (file) {
      const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        setError(`Unsupported format: ${ext}. Use ${ALLOWED_EXTENSIONS.join(", ")}`);
        setSelectedFile(null);
        return;
      }
    }

    setSelectedFile(file);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedFile) {
      onSubmit(selectedFile);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ marginBottom: "1rem" }}>
      <div>
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_EXTENSIONS.join(",")}
          onChange={handleFileChange}
          disabled={disabled}
        />
      </div>
      {selectedFile && (
        <p style={{ margin: "0.5rem 0", color: "#666" }}>
          Selected: {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(1)} MB)
        </p>
      )}
      {error && <p style={{ color: "red", margin: "0.5rem 0" }}>{error}</p>}
      <button type="submit" disabled={disabled || !selectedFile}>
        Transcribe
      </button>
    </form>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/UploadForm.tsx
git commit -m "feat: add UploadForm component"
```

---

### Task 7: ProgressBar Component

**Files:**
- Create: `frontend/src/components/ProgressBar.tsx`

- [ ] **Step 1: Create ProgressBar.tsx**

```tsx
export function ProgressBar() {
  return (
    <div style={{ margin: "1rem 0" }}>
      <p>Transcribing...</p>
      <div
        style={{
          width: "100%",
          height: "8px",
          background: "#e0e0e0",
          borderRadius: "4px",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: "40%",
            height: "100%",
            background: "#4a90d9",
            borderRadius: "4px",
            animation: "progress-slide 1.5s ease-in-out infinite",
          }}
        />
      </div>
      <style>{`
        @keyframes progress-slide {
          0% { margin-left: 0; }
          50% { margin-left: 60%; }
          100% { margin-left: 0; }
        }
      `}</style>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/ProgressBar.tsx
git commit -m "feat: add ProgressBar component"
```

---

### Task 8: PianoRoll Component

**Files:**
- Create: `frontend/src/components/PianoRoll.tsx`

- [ ] **Step 1: Create PianoRoll.tsx**

```tsx
import { useRef, useEffect, useState, useCallback } from "react";
import type { NoteEvent } from "../api";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const note = NOTE_NAMES[midi % 12];
  return `${note}${octave}`;
}

interface PianoRollProps {
  noteEvents: NoteEvent[];
  duration: number;
}

export function PianoRoll({ noteEvents, duration }: PianoRollProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1 });
  const isDragging = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });

  // Compute pitch range from note events
  const minPitch = noteEvents.length > 0
    ? Math.min(...noteEvents.map((e) => e.pitch_midi)) - 2
    : 48;
  const maxPitch = noteEvents.length > 0
    ? Math.max(...noteEvents.map((e) => e.pitch_midi)) + 2
    : 84;
  const pitchRange = maxPitch - minPitch + 1;

  const LABEL_WIDTH = 50;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const drawWidth = width - LABEL_WIDTH;

    ctx.clearRect(0, 0, width, height);

    const pixelsPerSecond = (drawWidth / Math.max(duration, 1)) * view.scaleX;
    const noteHeight = (height / pitchRange) * view.scaleY;

    // Grid lines (seconds)
    ctx.strokeStyle = "#e0e0e0";
    ctx.lineWidth = 1;
    for (let t = 0; t <= duration; t++) {
      const x = LABEL_WIDTH + (t * pixelsPerSecond) + view.offsetX;
      if (x < LABEL_WIDTH || x > width) continue;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();

      // Time label
      ctx.fillStyle = "#999";
      ctx.font = "10px monospace";
      ctx.fillText(`${t}s`, x + 2, height - 4);
    }

    // Pitch labels
    ctx.fillStyle = "#666";
    ctx.font = "10px monospace";
    for (let p = minPitch; p <= maxPitch; p++) {
      const y = height - ((p - minPitch + 0.5) * noteHeight) + view.offsetY;
      if (y < 0 || y > height) continue;
      ctx.fillText(midiToNoteName(p), 4, y + 3);

      // Horizontal grid
      ctx.strokeStyle = p % 12 === 0 ? "#ccc" : "#f0f0f0";
      ctx.beginPath();
      ctx.moveTo(LABEL_WIDTH, y - noteHeight / 2);
      ctx.lineTo(width, y - noteHeight / 2);
      ctx.stroke();
    }

    // Draw notes
    for (const event of noteEvents) {
      const x = LABEL_WIDTH + (event.start_time * pixelsPerSecond) + view.offsetX;
      const w = (event.end_time - event.start_time) * pixelsPerSecond;
      const y = height - ((event.pitch_midi - minPitch + 1) * noteHeight) + view.offsetY;

      // Color by velocity (0-127 mapped to opacity)
      const intensity = Math.round(40 + (event.velocity / 127) * 215);
      ctx.fillStyle = `rgb(74, 144, ${intensity})`;
      ctx.fillRect(x, y, Math.max(w, 2), noteHeight * 0.8);

      // Border
      ctx.strokeStyle = "rgba(0, 0, 0, 0.3)";
      ctx.lineWidth = 0.5;
      ctx.strokeRect(x, y, Math.max(w, 2), noteHeight * 0.8);
    }
  }, [noteEvents, duration, view, minPitch, maxPitch, pitchRange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    draw();
  }, [draw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleResize = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      draw();
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [draw]);

  function handleWheel(e: React.WheelEvent) {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setView((v) => ({
      ...v,
      scaleX: Math.max(0.1, Math.min(20, v.scaleX * factor)),
    }));
  }

  function handleMouseDown(e: React.MouseEvent) {
    isDragging.current = true;
    lastMouse.current = { x: e.clientX, y: e.clientY };
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!isDragging.current) return;
    const dx = e.clientX - lastMouse.current.x;
    const dy = e.clientY - lastMouse.current.y;
    lastMouse.current = { x: e.clientX, y: e.clientY };
    setView((v) => ({
      ...v,
      offsetX: v.offsetX + dx,
      offsetY: v.offsetY + dy,
    }));
  }

  function handleMouseUp() {
    isDragging.current = false;
  }

  return (
    <div style={{ margin: "1rem 0" }}>
      <h3>Piano Roll</h3>
      <canvas
        ref={canvasRef}
        style={{
          width: "100%",
          height: "300px",
          border: "1px solid #ccc",
          borderRadius: "4px",
          cursor: isDragging.current ? "grabbing" : "grab",
        }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/PianoRoll.tsx
git commit -m "feat: add PianoRoll canvas component with pan/zoom"
```

---

### Task 9: ResultsPanel Component

**Files:**
- Create: `frontend/src/components/ResultsPanel.tsx`

- [ ] **Step 1: Create ResultsPanel.tsx**

```tsx
import { useState } from "react";
import type { NoteEvent, TranscribeResponse } from "../api";
import { getDownloadUrl } from "../api";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const note = NOTE_NAMES[midi % 12];
  return `${note}${octave}`;
}

type SortKey = "pitch_midi" | "start_time" | "end_time" | "velocity";

interface ResultsPanelProps {
  result: TranscribeResponse;
}

export function ResultsPanel({ result }: ResultsPanelProps) {
  const [sortKey, setSortKey] = useState<SortKey>("start_time");
  const [sortAsc, setSortAsc] = useState(true);

  const sorted = [...result.note_events].sort((a, b) => {
    const diff = a[sortKey] - b[sortKey];
    return sortAsc ? diff : -diff;
  });

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  function sortIndicator(key: SortKey): string {
    if (key !== sortKey) return "";
    return sortAsc ? " ▲" : " ▼";
  }

  return (
    <div>
      <div style={{ margin: "1rem 0", display: "flex", gap: "0.5rem" }}>
        <a
          href={getDownloadUrl(result.midi_download_url)}
          download="transcription.mid"
          style={{
            padding: "0.5rem 1rem",
            background: "#4a90d9",
            color: "white",
            textDecoration: "none",
            borderRadius: "4px",
          }}
        >
          Download MIDI
        </a>
        <a
          href={getDownloadUrl(result.csv_download_url)}
          download="note_events.csv"
          style={{
            padding: "0.5rem 1rem",
            background: "#4a90d9",
            color: "white",
            textDecoration: "none",
            borderRadius: "4px",
          }}
        >
          Download CSV
        </a>
      </div>

      <h3>Note Events ({result.note_events.length} notes)</h3>
      <div style={{ maxHeight: "400px", overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
          <thead>
            <tr style={{ position: "sticky", top: 0, background: "white" }}>
              <th style={thStyle} onClick={() => handleSort("pitch_midi")}>
                Pitch{sortIndicator("pitch_midi")}
              </th>
              <th style={thStyle}>Note</th>
              <th style={thStyle} onClick={() => handleSort("start_time")}>
                Start (s){sortIndicator("start_time")}
              </th>
              <th style={thStyle} onClick={() => handleSort("end_time")}>
                End (s){sortIndicator("end_time")}
              </th>
              <th style={thStyle}>Duration (s)</th>
              <th style={thStyle} onClick={() => handleSort("velocity")}>
                Velocity{sortIndicator("velocity")}
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((event, i) => (
              <tr key={i} style={{ borderBottom: "1px solid #eee" }}>
                <td style={tdStyle}>{event.pitch_midi}</td>
                <td style={tdStyle}>{midiToNoteName(event.pitch_midi)}</td>
                <td style={tdStyle}>{event.start_time.toFixed(3)}</td>
                <td style={tdStyle}>{event.end_time.toFixed(3)}</td>
                <td style={tdStyle}>{(event.end_time - event.start_time).toFixed(3)}</td>
                <td style={tdStyle}>{event.velocity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  textAlign: "left",
  padding: "0.5rem",
  borderBottom: "2px solid #ccc",
  cursor: "pointer",
  userSelect: "none",
};

const tdStyle: React.CSSProperties = {
  padding: "0.25rem 0.5rem",
};
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/ResultsPanel.tsx
git commit -m "feat: add ResultsPanel with download buttons and sortable table"
```

---

### Task 10: App Component — Wire Everything Together

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/main.tsx`

- [ ] **Step 1: Write App.tsx**

Replace `frontend/src/App.tsx` with:

```tsx
import { useState } from "react";
import { transcribe, type TranscribeResponse } from "./api";
import { UploadForm } from "./components/UploadForm";
import { ProgressBar } from "./components/ProgressBar";
import { PianoRoll } from "./components/PianoRoll";
import { ResultsPanel } from "./components/ResultsPanel";

function App() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranscribeResponse | null>(null);

  async function handleSubmit(file: File) {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const data = await transcribe(file);
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transcription failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: "900px", margin: "0 auto", padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>Music Transcriber</h1>
      <p style={{ color: "#666" }}>Upload an audio file to transcribe it to MIDI and note data.</p>

      <UploadForm onSubmit={handleSubmit} disabled={loading} />

      {loading && <ProgressBar />}

      {error && (
        <p style={{ color: "red", margin: "1rem 0" }}>Error: {error}</p>
      )}

      {result && (
        <>
          <PianoRoll noteEvents={result.note_events} duration={result.duration} />
          <ResultsPanel result={result} />
        </>
      )}
    </div>
  );
}

export default App;
```

- [ ] **Step 2: Update main.tsx to remove default CSS imports**

Replace `frontend/src/main.tsx` with:

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 3: Verify frontend builds**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber/frontend
pnpm build
```

Expected: Build succeeds with no TypeScript errors.

- [ ] **Step 4: Commit**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
git add frontend/src/App.tsx frontend/src/main.tsx
git commit -m "feat: wire up App with all components and state management"
```

---

### Task 11: Vite Dev Proxy Configuration

**Files:**
- Modify: `frontend/vite.config.ts`

- [ ] **Step 1: Update vite.config.ts to proxy API requests**

Replace `frontend/vite.config.ts` with:

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
});
```

- [ ] **Step 2: Update api.ts to use relative URLs (proxy handles routing)**

In `frontend/src/api.ts`, change `API_BASE` to empty string:

```typescript
const API_BASE = "";
```

- [ ] **Step 3: Verify frontend dev server starts**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber/frontend
timeout 5 pnpm dev || true
```

Expected: Vite dev server starts on port 5173.

- [ ] **Step 4: Commit**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
git add frontend/vite.config.ts frontend/src/api.ts
git commit -m "feat: add Vite proxy config for API requests"
```

---

### Task 12: End-to-End Manual Test

- [ ] **Step 1: Start the backend**

In one terminal:

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
source backend/.venv/bin/activate
PYTHONPATH=. python -m backend.main
```

- [ ] **Step 2: Start the frontend**

In another terminal:

```bash
cd /Users/barryearsman/projects/personal/music-transcriber/frontend
pnpm dev
```

- [ ] **Step 3: Test in browser**

Open `http://localhost:5173` and:
1. Upload a short audio file (.mp3 or .wav)
2. Verify the progress bar appears
3. Verify the piano roll renders with notes
4. Click "Download MIDI" and verify the file downloads
5. Click "Download CSV" and verify the file downloads
6. Verify the note events table is populated and sortable

- [ ] **Step 4: Run all backend tests**

```bash
cd /Users/barryearsman/projects/personal/music-transcriber
source backend/.venv/bin/activate
PYTHONPATH=. python -m pytest backend/tests/ -v
```

Expected: All tests pass.

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "chore: complete MVP music transcriber app"
```

import os
import re
import uuid
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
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

UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
)
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB


@app.post("/api/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    onset_threshold: Annotated[float, Form(ge=0.05, le=0.95)] = 0.6,
    frame_threshold: Annotated[float, Form(ge=0.05, le=0.95)] = 0.5,
    minimum_note_length: Annotated[float, Form(ge=10, le=500)] = 80.0,
):
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}")

    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File too large (max 50MB)")

    job_id = str(uuid.uuid4())
    job_dir = UPLOAD_DIR / job_id
    job_dir.mkdir(parents=True)

    input_path = job_dir / f"input{ext}"
    input_path.write_bytes(contents)

    try:
        result = transcribe_audio(
            str(input_path),
            str(job_dir),
            onset_threshold=onset_threshold,
            frame_threshold=frame_threshold,
            minimum_note_length=minimum_note_length,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {e}")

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
    if not UUID_RE.match(job_id):
        raise HTTPException(status_code=400, detail="Invalid job ID")
    job_dir = UPLOAD_DIR / job_id
    resolved = job_dir.resolve()
    try:
        resolved.relative_to(UPLOAD_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid job ID")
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


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)

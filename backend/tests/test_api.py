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
    response = client.post(
        "/api/transcribe",
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    job_id = response.json()["job_id"]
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


def test_download_invalid_job_id(client):
    response = client.get("/api/download/nonexistent/midi")
    assert response.status_code == 400


def test_download_nonexistent_job(client):
    response = client.get("/api/download/00000000-0000-4000-8000-000000000000/midi")
    assert response.status_code == 404


def test_transcribe_endpoint_accepts_sensitivity_params(client, sine_wav_bytes):
    """Endpoint should accept and apply sensitivity params."""
    response = client.post(
        "/api/transcribe",
        data={
            "onset_threshold": "0.2",
            "frame_threshold": "0.2",
            "minimum_note_length": "20",
        },
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 200
    data = response.json()
    assert "note_events" in data


def test_transcribe_endpoint_rejects_out_of_range_onset_threshold(client, sine_wav_bytes):
    response = client.post(
        "/api/transcribe",
        data={"onset_threshold": "1.5"},
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 422


def test_transcribe_endpoint_rejects_out_of_range_frame_threshold(client, sine_wav_bytes):
    response = client.post(
        "/api/transcribe",
        data={"frame_threshold": "0.0"},
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 422


def test_transcribe_endpoint_rejects_out_of_range_minimum_note_length(client, sine_wav_bytes):
    response = client.post(
        "/api/transcribe",
        data={"minimum_note_length": "5"},
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 422


def test_transcribe_endpoint_uses_defaults_when_params_omitted(client, sine_wav_bytes):
    """Omitting sensitivity params should work (defaults apply)."""
    response = client.post(
        "/api/transcribe",
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 200


def test_transcribe_endpoint_accepts_boundary_onset_threshold_min(client, sine_wav_bytes):
    """onset_threshold=0.05 (minimum) should be accepted."""
    response = client.post(
        "/api/transcribe",
        data={"onset_threshold": "0.05"},
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 200


def test_transcribe_endpoint_rejects_onset_threshold_just_below_min(client, sine_wav_bytes):
    """onset_threshold=0.04 (just below minimum) should be rejected."""
    response = client.post(
        "/api/transcribe",
        data={"onset_threshold": "0.04"},
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 422


def test_transcribe_endpoint_accepts_boundary_minimum_note_length_min(client, sine_wav_bytes):
    """minimum_note_length=10 (minimum) should be accepted."""
    response = client.post(
        "/api/transcribe",
        data={"minimum_note_length": "10"},
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 200


def test_transcribe_endpoint_rejects_minimum_note_length_just_below_min(client, sine_wav_bytes):
    """minimum_note_length=9 (just below minimum) should be rejected."""
    response = client.post(
        "/api/transcribe",
        data={"minimum_note_length": "9"},
        files={"file": ("test.wav", sine_wav_bytes, "audio/wav")},
    )
    assert response.status_code == 422

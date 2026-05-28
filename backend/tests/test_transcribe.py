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


def test_transcribe_audio_accepts_sensitivity_params():
    """transcribe_audio should accept and forward sensitivity params without error."""
    import wave, struct, math, tempfile, os
    from backend.transcribe import transcribe_audio

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
        test_audio_path = f.name
        sample_rate = 22050
        num_samples = sample_rate  # 1 second
        samples = [int(32767 * math.sin(2 * math.pi * 440 * t / sample_rate)) for t in range(num_samples)]
        with wave.open(f.name, "w") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(sample_rate)
            wav.writeframes(struct.pack(f"<{num_samples}h", *samples))

    try:
        with tempfile.TemporaryDirectory() as output_dir:
            result = transcribe_audio(
                test_audio_path,
                output_dir,
                onset_threshold=0.2,
                frame_threshold=0.2,
                minimum_note_length=20.0,
            )
            assert "note_events" in result
    finally:
        os.unlink(test_audio_path)

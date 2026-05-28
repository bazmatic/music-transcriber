import csv
import os
from pathlib import Path
from typing import Any

from basic_pitch.inference import predict


def transcribe_audio(
    audio_path: str,
    output_dir: str,
    onset_threshold: float = 0.6,
    frame_threshold: float = 0.5,
    minimum_note_length: float = 80.0,
) -> dict[str, Any]:
    """Run basic-pitch on an audio file and return note events + output file paths."""
    model_output, midi_data, note_events = predict(
        audio_path,
        onset_threshold=onset_threshold,
        frame_threshold=frame_threshold,
        minimum_note_length=minimum_note_length,
        melodia_trick=True,
    )

    # Save MIDI
    midi_path = os.path.join(output_dir, "transcription.mid")
    midi_data.write(midi_path)

    # Build note event dicts
    note_event_dicts = []
    for start_time, end_time, pitch, velocity, pitch_bend_list in note_events:
        if pitch_bend_list is not None:
            pitch_bend = [float(v) for v in pitch_bend_list]
        else:
            pitch_bend = None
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

    # Calculate duration
    duration = 0.0
    if note_event_dicts:
        duration = max(e["end_time"] for e in note_event_dicts)
    else:
        # Estimate from model output shape using the "note" key (frames * hop_size / sample_rate)
        if "note" in model_output:
            duration = float(len(model_output["note"]) * 256 / 22050)
        elif "onset" in model_output:
            duration = float(len(model_output["onset"]) * 256 / 22050)

    return {
        "note_events": note_event_dicts,
        "midi_path": midi_path,
        "csv_path": csv_path,
        "duration": duration,
    }

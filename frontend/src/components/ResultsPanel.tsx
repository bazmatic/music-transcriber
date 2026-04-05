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

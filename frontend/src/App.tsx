import { useState } from "react";
import { transcribe, cleanSlideArtifacts, type TranscribeResponse, type TranscribeParams } from "./api";
import { KEY_SIGNATURES } from "./notation";
import { UploadForm } from "./components/UploadForm";
import { ProgressBar } from "./components/ProgressBar";
import { PianoRoll } from "./components/PianoRoll";
import { PlaybackControls } from "./components/PlaybackControls";
import { SheetMusic } from "./components/SheetMusic";
import { ResultsPanel } from "./components/ResultsPanel";

function App() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranscribeResponse | null>(null);
  const [keySignature, setKeySignature] = useState("C");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);

  async function handleSubmit(file: File, params: TranscribeParams) {
    setUploadedFile(file);
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const data = await transcribe(file, params);
      data.note_events = cleanSlideArtifacts(data.note_events);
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
          <PlaybackControls
            noteEvents={result.note_events}
            duration={result.duration}
            audioFile={uploadedFile ?? undefined}
          />

          <div style={{ margin: "1rem 0", display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <label htmlFor="key-select" style={{ fontSize: "14px", fontWeight: 500 }}>
              Key:
            </label>
            <select
              id="key-select"
              value={keySignature}
              onChange={(e) => setKeySignature(e.target.value)}
              style={{
                padding: "0.4rem 0.6rem",
                borderRadius: "4px",
                border: "1px solid #ccc",
                fontSize: "14px",
              }}
            >
              {KEY_SIGNATURES.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>

          <SheetMusic
            noteEvents={result.note_events}
            duration={result.duration}
            keySignature={keySignature}
          />

          <ResultsPanel result={result} />
        </>
      )}
    </div>
  );
}

export default App;

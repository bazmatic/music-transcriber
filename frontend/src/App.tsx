import { useState } from "react";
import { transcribe, type TranscribeResponse } from "./api";
import { UploadForm } from "./components/UploadForm";
import { ProgressBar } from "./components/ProgressBar";
import { PianoRoll } from "./components/PianoRoll";
import { PlaybackControls } from "./components/PlaybackControls";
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
          <PlaybackControls noteEvents={result.note_events} duration={result.duration} />
          <ResultsPanel result={result} />
        </>
      )}
    </div>
  );
}

export default App;

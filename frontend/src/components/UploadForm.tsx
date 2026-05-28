import { useState, useRef } from "react";
import { DEFAULT_TRANSCRIBE_PARAMS, type TranscribeParams } from "../api";

function TooltipIcon({ text }: { text: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <span
      style={{ position: "relative", display: "inline-block", marginLeft: "0.3rem" }}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      <span style={{ cursor: "help", color: "#888", fontSize: "12px" }}>ⓘ</span>
      {visible && (
        <span style={{
          position: "absolute",
          bottom: "calc(100% + 4px)",
          left: "50%",
          transform: "translateX(-50%)",
          background: "#333",
          color: "#fff",
          padding: "5px 8px",
          borderRadius: "4px",
          fontSize: "12px",
          lineHeight: 1.4,
          width: "220px",
          zIndex: 10,
          pointerEvents: "none",
        }}>
          {text}
        </span>
      )}
    </span>
  );
}

const ALLOWED_EXTENSIONS = [".mp3", ".ogg", ".wav", ".flac", ".m4a"];

interface UploadFormProps {
  onSubmit: (file: File, params: TranscribeParams) => void;
  disabled: boolean;
}

export function UploadForm({ onSubmit, disabled }: UploadFormProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useState<TranscribeParams>(DEFAULT_TRANSCRIBE_PARAMS);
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
      onSubmit(selectedFile, params);
    }
  }

  function updateParam<K extends keyof TranscribeParams>(key: K, value: number) {
    setParams((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <form onSubmit={handleSubmit} style={{ marginBottom: "1rem" }}>
      <div style={{ marginBottom: "1rem" }}>
        <div style={{ marginBottom: "0.75rem" }}>
          <label htmlFor="onset-threshold" style={{ display: "block", fontSize: "14px", marginBottom: "0.25rem" }}>
            Note sensitivity: <strong>{params.onsetThreshold.toFixed(2)}</strong>
            <TooltipIcon text="How confident the model must be to detect a new note. Lower = more notes detected, useful for speech or quiet audio." />
          </label>
          <input
            id="onset-threshold"
            type="range"
            min={0.05}
            max={0.95}
            step={0.05}
            value={params.onsetThreshold}
            disabled={disabled}
            onChange={(e) => updateParam("onsetThreshold", parseFloat(e.target.value))}
            style={{ width: "200px" }}
          />
        </div>

        <div style={{ marginBottom: "0.75rem" }}>
          <label htmlFor="frame-threshold" style={{ display: "block", fontSize: "14px", marginBottom: "0.25rem" }}>
            Sustain sensitivity: <strong>{params.frameThreshold.toFixed(2)}</strong>
            <TooltipIcon text="How confident the model must be to keep a note active. Lower = notes last longer and more are kept." />
          </label>
          <input
            id="frame-threshold"
            type="range"
            min={0.05}
            max={0.95}
            step={0.01}
            value={params.frameThreshold}
            disabled={disabled}
            onChange={(e) => updateParam("frameThreshold", parseFloat(e.target.value))}
            style={{ width: "200px" }}
          />
        </div>

        <div style={{ marginBottom: "0.75rem" }}>
          <label htmlFor="minimum-note-length" style={{ display: "block", fontSize: "14px", marginBottom: "0.25rem" }}>
            Shortest note: <strong>{params.minimumNoteLength} ms</strong>
            <TooltipIcon text="Notes shorter than this are discarded. Lower values capture short sounds like consonants in speech." />
          </label>
          <input
            id="minimum-note-length"
            type="range"
            min={10}
            max={500}
            step={10}
            value={params.minimumNoteLength}
            disabled={disabled}
            onChange={(e) => updateParam("minimumNoteLength", parseInt(e.target.value, 10))}
            style={{ width: "200px" }}
          />
        </div>
      </div>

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

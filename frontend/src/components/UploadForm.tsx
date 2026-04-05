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

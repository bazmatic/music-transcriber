import { useState, useRef, useCallback, useEffect } from "react";
import type { NoteEvent } from "../api";
import { NotePlayer, INSTRUMENTS } from "../synth";

interface PlaybackControlsProps {
  noteEvents: NoteEvent[];
  duration: number;
  audioFile?: File;
}

export function PlaybackControls({ noteEvents, duration, audioFile }: PlaybackControlsProps) {
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportWithSource, setExportWithSource] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [withOriginalAudio, setWithOriginalAudio] = useState(false);
  const [instrumentKey, setInstrumentKey] = useState("piano");
  const [volume, setVolume] = useState(0.8);
  const [audioVolume, setAudioVolume] = useState(0.3);
  const [withSlide, setWithSlide] = useState(false);
  const playerRef = useRef<NotePlayer | null>(null);

  useEffect(() => {
    return () => {
      playerRef.current?.stop();
    };
  }, []);

  const handlePlay = useCallback(async () => {
    if (playing) {
      playerRef.current?.stop();
      setPlaying(false);
      setCurrentTime(0);
      return;
    }

    if (noteEvents.length === 0) return;

    const player = new NotePlayer();
    playerRef.current = player;
    setPlaying(true);

    await player.play(
      noteEvents,
      (time) => setCurrentTime(time),
      () => {
        setPlaying(false);
        setCurrentTime(0);
      },
      withOriginalAudio ? audioFile : undefined,
      INSTRUMENTS[instrumentKey],
      volume,
      withSlide,
      audioVolume,
    );
  }, [playing, noteEvents, withOriginalAudio, audioFile, instrumentKey, volume, withSlide, audioVolume]);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div style={{ margin: "1rem 0", display: "flex", alignItems: "center", gap: "0.75rem" }}>
      <button
        onClick={handlePlay}
        disabled={noteEvents.length === 0}
        style={{
          padding: "0.5rem 1rem",
          background: playing ? "#d9534f" : "#5cb85c",
          color: "white",
          border: "none",
          borderRadius: "4px",
          cursor: noteEvents.length === 0 ? "not-allowed" : "pointer",
          fontSize: "14px",
          minWidth: "80px",
        }}
      >
        {playing ? "Stop" : "Play"}
      </button>

      <button
        onClick={async () => {
          setExporting(true);
          try {
            const player = new NotePlayer();
            await player.renderToWav(
              noteEvents,
              INSTRUMENTS[instrumentKey],
              volume,
              withSlide,
              exportWithSource ? audioFile : undefined,
              audioVolume,
            );
          } finally {
            setExporting(false);
          }
        }}
        disabled={noteEvents.length === 0 || playing || exporting}
        style={{
          padding: "0.5rem 1rem",
          background: "#5b8dd9",
          color: "white",
          border: "none",
          borderRadius: "4px",
          cursor: noteEvents.length === 0 || playing || exporting ? "not-allowed" : "pointer",
          fontSize: "14px",
          opacity: exporting ? 0.7 : 1,
        }}
      >
        {exporting ? "Exporting…" : "Export WAV"}
      </button>

      {audioFile && (
        <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "13px", cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={exportWithSource}
            onChange={(e) => setExportWithSource(e.target.checked)}
            disabled={exporting}
          />
          Mix source
        </label>
      )}

      <select
        value={instrumentKey}
        onChange={(e) => setInstrumentKey(e.target.value)}
        disabled={playing}
        style={{ fontSize: "13px", padding: "0.25rem 0.4rem", borderRadius: "4px", border: "1px solid #ccc" }}
      >
        {Object.entries(INSTRUMENTS).map(([key, inst]) => (
          <option key={key} value={key}>{inst.label}</option>
        ))}
      </select>

      <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "13px" }}>
        Vol
        <input
          type="range"
          min={0}
          max={4}
          step={0.05}
          value={volume}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            setVolume(v);
            playerRef.current?.setVolume(v);
          }}
          style={{ width: "70px" }}
        />
      </label>

      <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "13px", cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={withSlide}
          onChange={(e) => setWithSlide(e.target.checked)}
          disabled={playing}
        />
        Slide
      </label>

      {audioFile && (
        <>
          <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "13px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={withOriginalAudio}
              onChange={(e) => setWithOriginalAudio(e.target.checked)}
              disabled={playing}
            />
            Play original audio
          </label>
          {withOriginalAudio && (
            <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "13px" }}>
              Audio vol
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioVolume}
                onChange={(e) => setAudioVolume(parseFloat(e.target.value))}
                disabled={playing}
                style={{ width: "70px" }}
              />
            </label>
          )}
        </>
      )}

      <div
        style={{
          flex: 1,
          height: "8px",
          background: "#e0e0e0",
          borderRadius: "4px",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: "100%",
            background: "#5cb85c",
            borderRadius: "4px",
            transition: "width 0.1s linear",
          }}
        />
      </div>

      <span style={{ fontSize: "13px", color: "#666", minWidth: "90px", textAlign: "right" }}>
        {currentTime.toFixed(1)}s / {duration.toFixed(1)}s
      </span>
    </div>
  );
}

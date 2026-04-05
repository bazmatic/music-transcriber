import { useRef, useEffect, useState, useCallback } from "react";
import type { NoteEvent } from "../api";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const note = NOTE_NAMES[midi % 12];
  return `${note}${octave}`;
}

interface PianoRollProps {
  noteEvents: NoteEvent[];
  duration: number;
}

export function PianoRoll({ noteEvents, duration }: PianoRollProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1 });
  const isDragging = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });

  const minPitch = noteEvents.length > 0
    ? Math.min(...noteEvents.map((e) => e.pitch_midi)) - 2
    : 48;
  const maxPitch = noteEvents.length > 0
    ? Math.max(...noteEvents.map((e) => e.pitch_midi)) + 2
    : 84;
  const pitchRange = maxPitch - minPitch + 1;

  const LABEL_WIDTH = 50;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const drawWidth = width - LABEL_WIDTH;

    ctx.clearRect(0, 0, width, height);

    const pixelsPerSecond = (drawWidth / Math.max(duration, 1)) * view.scaleX;
    const noteHeight = (height / pitchRange) * view.scaleY;

    // Grid lines (seconds)
    ctx.strokeStyle = "#e0e0e0";
    ctx.lineWidth = 1;
    for (let t = 0; t <= duration; t++) {
      const x = LABEL_WIDTH + (t * pixelsPerSecond) + view.offsetX;
      if (x < LABEL_WIDTH || x > width) continue;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();

      ctx.fillStyle = "#999";
      ctx.font = "10px monospace";
      ctx.fillText(`${t}s`, x + 2, height - 4);
    }

    // Pitch labels
    ctx.fillStyle = "#666";
    ctx.font = "10px monospace";
    for (let p = minPitch; p <= maxPitch; p++) {
      const y = height - ((p - minPitch + 0.5) * noteHeight) + view.offsetY;
      if (y < 0 || y > height) continue;
      ctx.fillText(midiToNoteName(p), 4, y + 3);

      ctx.strokeStyle = p % 12 === 0 ? "#ccc" : "#f0f0f0";
      ctx.beginPath();
      ctx.moveTo(LABEL_WIDTH, y - noteHeight / 2);
      ctx.lineTo(width, y - noteHeight / 2);
      ctx.stroke();
    }

    // Draw notes
    for (const event of noteEvents) {
      const x = LABEL_WIDTH + (event.start_time * pixelsPerSecond) + view.offsetX;
      const w = (event.end_time - event.start_time) * pixelsPerSecond;
      const y = height - ((event.pitch_midi - minPitch + 1) * noteHeight) + view.offsetY;

      const intensity = Math.round(40 + (event.velocity / 127) * 215);
      ctx.fillStyle = `rgb(74, 144, ${intensity})`;
      ctx.fillRect(x, y, Math.max(w, 2), noteHeight * 0.8);

      ctx.strokeStyle = "rgba(0, 0, 0, 0.3)";
      ctx.lineWidth = 0.5;
      ctx.strokeRect(x, y, Math.max(w, 2), noteHeight * 0.8);
    }
  }, [noteEvents, duration, view, minPitch, maxPitch, pitchRange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    draw();
  }, [draw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleResize = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      draw();
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [draw]);

  function handleWheel(e: React.WheelEvent) {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setView((v) => ({
      ...v,
      scaleX: Math.max(0.1, Math.min(20, v.scaleX * factor)),
    }));
  }

  function handleMouseDown(e: React.MouseEvent) {
    isDragging.current = true;
    lastMouse.current = { x: e.clientX, y: e.clientY };
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!isDragging.current) return;
    const dx = e.clientX - lastMouse.current.x;
    const dy = e.clientY - lastMouse.current.y;
    lastMouse.current = { x: e.clientX, y: e.clientY };
    setView((v) => ({
      ...v,
      offsetX: v.offsetX + dx,
      offsetY: v.offsetY + dy,
    }));
  }

  function handleMouseUp() {
    isDragging.current = false;
  }

  return (
    <div style={{ margin: "1rem 0" }}>
      <h3>Piano Roll</h3>
      <canvas
        ref={canvasRef}
        style={{
          width: "100%",
          height: "300px",
          border: "1px solid #ccc",
          borderRadius: "4px",
          cursor: isDragging.current ? "grabbing" : "grab",
        }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />
    </div>
  );
}

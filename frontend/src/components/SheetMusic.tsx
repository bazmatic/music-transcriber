import { useRef, useEffect } from "react";
import {
  Renderer,
  Stave,
  StaveNote,
  Voice,
  Formatter,
  Accidental,
  Beam,
  Barline,
} from "vexflow";
import type { NoteEvent } from "../api";
import { eventsToMeasures } from "../notation";

// VexFlow key signature strings — minor keys map to their relative major
const KEY_SIG_MAP: Record<string, string> = {
  C: "C", G: "G", D: "D", A: "A", E: "E", B: "B", "F#": "F#",
  F: "F", Bb: "Bb", Eb: "Eb", Ab: "Ab", Db: "Db",
  Am: "C", Em: "G", Bm: "D", "F#m": "A", "C#m": "E",
  Dm: "F", Gm: "Bb", Cm: "Eb", Fm: "Ab", Bbm: "Db", Ebm: "Gb",
};

interface SheetMusicProps {
  noteEvents: NoteEvent[];
  duration: number;
  keySignature: string;
}

export function SheetMusic({ noteEvents, duration, keySignature }: SheetMusicProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || noteEvents.length === 0) return;

    container.innerHTML = "";

    const bpm = 120;
    const beatsPerMeasure = 4;
    const measures = eventsToMeasures(noteEvents, bpm, keySignature, beatsPerMeasure);

    if (measures.length === 0) return;

    const staveWidth = 280;
    const staveHeight = 120;
    const leftMargin = 10;
    const containerWidth = container.clientWidth || 900;
    const stavesPerLine = Math.max(1, Math.floor((containerWidth - leftMargin) / staveWidth));
    const numLines = Math.ceil(measures.length / stavesPerLine);
    const totalWidth = Math.min(containerWidth, leftMargin + stavesPerLine * staveWidth + 20);
    const totalHeight = numLines * staveHeight + 40;

    const renderer = new Renderer(container, Renderer.Backends.SVG);
    renderer.resize(totalWidth, totalHeight);
    const context = renderer.getContext();

    const vexKeySig = KEY_SIG_MAP[keySignature] ?? "C";

    measures.forEach((measure, i) => {
      const col = i % stavesPerLine;
      const row = Math.floor(i / stavesPerLine);
      const x = leftMargin + col * staveWidth;
      const y = row * staveHeight;

      const stave = new Stave(x, y, staveWidth);

      // Remove barlines — continuous notation without bar divisions
      stave.setBegBarType(Barline.type.NONE);
      stave.setEndBarType(Barline.type.NONE);

      if (i === 0) {
        stave.addClef("treble");
        if (vexKeySig !== "C") {
          stave.addKeySignature(vexKeySig);
        }
      } else if (col === 0) {
        stave.addClef("treble");
      }

      stave.setContext(context).draw();

      if (measure.notes.length === 0) return;

      const staveNotes: StaveNote[] = measure.notes.map((n) => {
        const sn = new StaveNote({
          keys: n.keys,
          duration: n.duration,
        });
        return sn;
      });

      // Use non-strict voice to tolerate slight quantization mismatches
      const voice = new Voice({ numBeats: beatsPerMeasure, beatValue: 4 });
      voice.setStrict(false);
      voice.addTickables(staveNotes);

      // Auto-apply accidentals based on key
      Accidental.applyAccidentals([voice], vexKeySig);

      // Beam eighth notes and shorter
      const beamableNotes = staveNotes.filter(
        (n) => !n.isRest() && ["8", "16", "32"].includes(n.getDuration()),
      );
      const beams: Beam[] = [];
      if (beamableNotes.length >= 2) {
        try {
          beams.push(...Beam.generateBeams(beamableNotes));
        } catch {
          // Beam generation can fail on edge cases — skip
        }
      }

      new Formatter().joinVoices([voice]).format([voice], staveWidth - 40);
      voice.draw(context, stave);
      beams.forEach((beam) => beam.setContext(context).draw());
    });
  }, [noteEvents, duration, keySignature]);

  if (noteEvents.length === 0) return null;

  return (
    <div style={{ margin: "1rem 0" }}>
      <h3>Sheet Music</h3>
      <div
        ref={containerRef}
        style={{
          overflowX: "auto",
          border: "1px solid #ccc",
          borderRadius: "4px",
          padding: "0.5rem",
          background: "white",
        }}
      />
    </div>
  );
}

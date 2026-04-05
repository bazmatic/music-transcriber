export function ProgressBar() {
  return (
    <div style={{ margin: "1rem 0" }}>
      <p>Transcribing...</p>
      <div
        style={{
          width: "100%",
          height: "8px",
          background: "#e0e0e0",
          borderRadius: "4px",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: "40%",
            height: "100%",
            background: "#4a90d9",
            borderRadius: "4px",
            animation: "progress-slide 1.5s ease-in-out infinite",
          }}
        />
      </div>
      <style>{`
        @keyframes progress-slide {
          0% { margin-left: 0; }
          50% { margin-left: 60%; }
          100% { margin-left: 0; }
        }
      `}</style>
    </div>
  );
}

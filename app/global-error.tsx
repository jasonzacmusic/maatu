"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0A0D16",
          color: "#F2EDE2",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: 24,
          textAlign: "center",
        }}
      >
        <div
          style={{
            maxWidth: 420,
            width: "100%",
            background: "#131926",
            border: "1px solid rgba(242,237,226,0.12)",
            borderRadius: 20,
            padding: 28,
          }}
        >
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 500 }}>Maatu ran into a problem</h1>
          <p style={{ marginTop: 12, fontSize: 14, lineHeight: 1.5, color: "#B8B2A6" }}>
            Your saved phrases and progress remain on your device. Tap below to reload Maatu.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: 20,
              background: "#FFB35C",
              color: "#0A0D16",
              border: 0,
              borderRadius: 12,
              padding: "12px 20px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reload Maatu
          </button>
        </div>
      </body>
    </html>
  );
}

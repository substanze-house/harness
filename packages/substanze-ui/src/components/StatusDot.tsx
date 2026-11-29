export function StatusDot({
  tone = "accent",
  pulse = false,
  label,
}: {
  tone?: "accent" | "muted" | "ok" | "warn";
  pulse?: boolean;
  label?: string;
}) {
  const color =
    tone === "ok"
      ? "var(--mint, #34d399)"
      : tone === "warn"
        ? "#f59e0b"
        : tone === "muted"
          ? "var(--ui-fg-dim)"
          : "var(--ui-accent)";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: 9999,
          background: color,
          position: "relative",
        }}
      >
        {pulse && (
          <span
            style={{
              position: "absolute",
              inset: -3,
              borderRadius: 9999,
              background: color,
              opacity: 0.5,
              animation: "ui-pulse 2s var(--ui-ease-out) infinite",
            }}
          />
        )}
      </span>
      {label && <span style={{ fontSize: 12, color: "var(--ui-fg-muted)" }}>{label}</span>}
      <style>{`@keyframes ui-pulse { 0%{transform:scale(.6);opacity:.6} 70%{transform:scale(1.6);opacity:0} 100%{opacity:0} }`}</style>
    </span>
  );
}

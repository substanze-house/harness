import type { ReactNode } from "react";
import { Reveal, Stagger, StaggerItem, MotionCard, StatusDot } from "@substanze-ui";

const swatches: Array<[string, string]> = [
  ["Acento", "var(--ui-accent)"],
  ["Fondo", "var(--ui-bg)"],
  ["Elevado", "var(--ui-bg-elev)"],
  ["Panel", "var(--ui-bg-panel)"],
  ["Texto", "var(--ui-fg)"],
  ["Atenuado", "var(--ui-fg-muted)"],
];

const radii = ["sm", "md", "lg", "xl", "full"] as const;
const shadows = ["xs", "sm", "md", "lg"] as const;
const durations: Array<[string, string]> = [
  ["instant", "90ms"],
  ["fast", "140ms"],
  ["base", "220ms"],
  ["slow", "360ms"],
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-4" style={{ color: "var(--ui-fg)" }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function DesignView() {
  return (
    <div className="workspace-page h-full overflow-y-auto">
      <div className="max-w-5xl mx-auto w-full p-6 sm:p-10 space-y-12">
        <header>
          <p className="text-xs uppercase tracking-[0.22em]" style={{ color: "var(--ui-fg-dim)" }}>
            Sistema de diseño
          </p>
          <h1 className="text-4xl font-semibold mt-1" style={{ color: "var(--ui-fg)" }}>
            SUBSTANZE UI
          </h1>
          <p className="text-sm mt-3" style={{ color: "var(--ui-fg-muted)" }}>
            Tokens y componentes compartidos por Harness, Studio y substanze.ai. Colores, radio,
            elevación y movimiento con una única fuente de verdad.
          </p>
        </header>

        <Section title="Color">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {swatches.map(([name, value]) => (
              <div
                key={name}
                className="rounded-lg p-3"
                style={{ border: "1px solid var(--ui-border)", background: "var(--ui-bg-elev)" }}
              >
                <div
                  className="h-12 rounded-md"
                  style={{ background: value, border: "1px solid var(--ui-border-strong)" }}
                />
                <p className="text-xs mt-2" style={{ color: "var(--ui-fg-muted)" }}>
                  {name}
                </p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Tipografía">
          <div className="space-y-1">
            <p className="text-3xl font-semibold" style={{ color: "var(--ui-fg)" }}>
              Display — 30
            </p>
            <p className="text-xl" style={{ color: "var(--ui-fg)" }}>
              Title — 20
            </p>
            <p className="text-base" style={{ color: "var(--ui-fg)" }}>
              Body — 16
            </p>
            <p className="text-sm" style={{ color: "var(--ui-fg-muted)" }}>
              Muted — 14
            </p>
          </div>
        </Section>

        <Section title="Radio y elevación">
          <div className="flex gap-4 flex-wrap items-start">
            {radii.map((r) => (
              <div
                key={`r-${r}`}
                className="w-20 h-20"
                style={{
                  borderRadius: `var(--ui-radius-${r})`,
                  border: "1px solid var(--ui-border)",
                  background: "var(--ui-bg-elev)",
                }}
              />
            ))}
            {shadows.map((s) => (
              <div
                key={`s-${s}`}
                className="w-20 h-20 rounded-lg"
                style={{ background: "var(--ui-bg-elev)", boxShadow: `var(--ui-shadow-${s})` }}
              />
            ))}
          </div>
        </Section>

        <Section title="Movimiento">
          <div className="grid sm:grid-cols-2 gap-4">
            <Stagger className="space-y-2">
              {durations.map(([name, ms]) => (
                <StaggerItem key={name}>
                  <div
                    className="rounded-md px-3 py-2 flex justify-between"
                    style={{ border: "1px solid var(--ui-border)", background: "var(--ui-bg-elev)" }}
                  >
                    <span className="text-sm" style={{ color: "var(--ui-fg)" }}>
                      {name}
                    </span>
                    <span className="text-xs" style={{ color: "var(--ui-fg-dim)" }}>
                      {ms}
                    </span>
                  </div>
                </StaggerItem>
              ))}
            </Stagger>
            <div className="space-y-4 rounded-xl p-4" style={{ border: "1px solid var(--ui-border)", background: "var(--ui-bg-elev)" }}>
              <StatusDot tone="accent" pulse label="Pulso · acento" />
              <StatusDot tone="ok" label="OK · activo" />
              <StatusDot tone="warn" label="Aviso" />
              <StatusDot tone="muted" label="Inactivo" />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 mt-4">
            {["Chat", "Orquestador", "Estudios", "Archivos", "Sitios", "Ajustes"].map((t) => (
              <MotionCard key={t}>
                <div
                  className="p-4"
                  style={{ border: "1px solid var(--ui-border)", background: "var(--ui-bg-elev)", borderRadius: "var(--ui-radius-lg)" }}
                >
                  <p className="text-sm" style={{ color: "var(--ui-fg)" }}>
                    {t}
                  </p>
                  <p className="text-xs mt-1" style={{ color: "var(--ui-fg-dim)" }}>
                    Hover y tap con spring
                  </p>
                </div>
              </MotionCard>
            ))}
          </div>
        </Section>

        <Reveal>
          <p className="text-xs" style={{ color: "var(--ui-fg-dim)" }}>
            Todas las animaciones respetan <code>prefers-reduced-motion</code>. Los valores de color
            toman la marca activa (house) y caen a estos fallbacks fuera del Harness.
          </p>
        </Reveal>
      </div>
    </div>
  );
}

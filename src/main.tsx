import "./lib/persist";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import "../packages/substanze-ui/src/tokens.css";
import "./styles/workspace.css";
import "./styles/workspace-sections.css";
import "./styles/workspace-studios.css";
import "./styles/studio-direction.css";
import "./styles/workbench.css";
import "./styles/umbral.css";
import "./styles/robot.css";
import { Toaster } from "sonner";
import { useHouse } from "@/stores/house";
import { useSettings } from "@/stores/settings";
import { ThemeProvider } from "@/components/ThemeProvider";
import { initKeysFile } from "@/lib/keys-file";

// apply house on load (uses persisted state, falls back to default)
const initialHouse = useHouse.getState().house;
// small delay to ensure CSS is loaded
queueMicrotask(() => {
  // dynamic import to avoid circular dep
  import("@/lib/house").then(({ applyHouse }) => applyHouse(initialHouse));
});

function ToasterWithTheme() {
  const theme = useSettings((s) => s.theme);
  const toasterTheme = theme === "system" ? "system" : theme;
  return (
    <Toaster
      position="bottom-right"
      theme={toasterTheme}
      richColors
      closeButton
      toastOptions={{
        style: {
          background: "hsl(var(--card))",
          border: "1px solid hsl(var(--border))",
          color: "hsl(var(--foreground))",
        },
      }}
    />
  );
}

// Cargar las keys del archivo runtime (keys.env/.env vía Rust) ANTES de
// renderizar: lectura local, rápido; si falla (navegador puro), sigue igual.
initKeysFile().finally(() => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <BrowserRouter>
        <ThemeProvider>
          <App />
          <ToasterWithTheme />
        </ThemeProvider>
      </BrowserRouter>
    </React.StrictMode>
  );
});

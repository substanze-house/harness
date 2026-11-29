import { useEffect } from "react";
import { useSettings } from "@/stores/settings";
import { useHouse } from "@/stores/house";
import { applyHouse } from "@/lib/house";

/**
 * ThemeProvider — el glue que falta entre el store de settings y el DOM.
 *
 * El store ya tenía `theme: "dark" | "light" | "system"`, y el toggle ya
 * llamaba a `setTheme()`. Lo que NO existía era nadie que reaccionara al
 * cambio y aplicara/quita la clase `dark` del <html>. Sin clase, Tailwind
 * (`darkMode: ["class"]`) y las reglas `.dark` de index.css no se activan.
 *
 * Además, applyHouse() pisa las vars de fondo/texto según si `.dark` está
 * o no — así que al cambiar el theme hay que re-aplicar el house para que
 * las vars se ajusten al modo nuevo.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSettings((s) => s.theme);
  const house = useHouse((s) => s.house);

  useEffect(() => {
    const root = document.documentElement;
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const isDark = theme === "dark" || (theme === "system" && prefersDark);

    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
    // Las vars del house dependen de si .dark está puesto → re-aplicar.
    applyHouse(house);
  }, [theme, house]);

  // Reaccionar a cambios del sistema si el theme es "system".
  useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => {
      const root = document.documentElement;
      root.classList.toggle("dark", mq.matches);
      root.style.colorScheme = mq.matches ? "dark" : "light";
      applyHouse(house);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [theme, house]);

  return <>{children}</>;
}

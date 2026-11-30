import { useEffect } from "react";
import { useSettings } from "@/stores/settings";
import { useHouse } from "@/stores/house";
import { applyHouse } from "@/lib/house";
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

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
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      const root = document.documentElement;
      root.classList.toggle('dark', isDark);
      root.style.colorScheme = isDark ? 'dark' : 'light';
      applyHouse(house);
      // CSS does not theme Windows' native caption or its window buttons.
      if (isTauri()) {
        void getCurrentWindow().setTheme(isDark ? 'dark' : 'light').catch(error => {
          console.warn('No se pudo sincronizar el tema de la ventana.', error);
        });
      }
    };
    applyTheme();
    if (theme !== 'system') return;
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [theme, house]);

  return <>{children}</>;
}

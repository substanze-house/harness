# substanze-ui

Sistema de diseño compartido de SUBSTANZE. Vive dentro del repo del Harness
(`packages/substanze-ui`) para resolver las dependencias sin fricción; es un
paquete real (`package.json`) y se extraerá a un paquete publicado cuando
Studio y la web también lo consuman.

## Qué contiene

- `src/tokens.css` — tokens CSS: color (con fallback), radio, elevación y
  **movimiento** (duración + easing), más `prefers-reduced-motion`.
- `src/motion.ts` — espejo TypeScript de los tokens de movimiento y variantes
  reutilizables (`fade`, `fadeUp`, `scaleIn`, `staggerContainer`, `staggerItem`).
- `src/components/` — `Reveal`, `Stagger`/`StaggerItem`, `MotionCard`, `StatusDot`.
- `src/index.ts` — barril público (`@substanze-ui`).

## Uso en el Harness

```ts
import { Reveal, Stagger, StaggerItem, MotionCard, StatusDot } from "@substanze-ui";
```

La galería vive en `harness/src/views/DesignView.tsx` (ruta `/design`).

## Enlazado

- Vite: `resolve.alias` (`@substanze-ui` → `packages/substanze-ui/src`).
- TS: `tsconfig.app.json` → `paths` + `include`.
- Tailwind: `content` incluye `packages/substanze-ui/src`.
- CSS: `main.tsx` importa `tokens.css`.

## Siguiente

1. Añadir `assistant-ui` para el chat (tema shadcn) y Motion Primitives.
2. Extraer el paquete a su propio workspace y publicarlo para Studio/web.

/**
 * SUBSTANZE — Tokens de movimiento (TypeScript).
 * Espejo de `tokens.css` para usar dentro de framer-motion / React.
 */
import type { Transition, Variants } from "framer-motion";

export const motionDuration = {
  instant: 0.1,
  fast: 0.1,
  base: 0.2,
  slow: 0.3,
} as const;

export const motionEase = {
  standard: [0.4, 0, 0.2, 1] as const,
  out: [0.4, 0, 0.2, 1] as const,
  inOut: [0.4, 0, 0.2, 1] as const,
  spring: [0.34, 1.3, 0.64, 1] as const,
};

export const tween = (duration: number = motionDuration.base, ease: readonly number[] = motionEase.standard): Transition => ({
  type: "tween",
  duration,
  ease: [...ease],
});

export const spring: Transition = { type: "spring", stiffness: 380, damping: 30, mass: 1 };

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: motionDuration.base, ease: [...motionEase.out] } },
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: motionDuration.base, ease: [...motionEase.out] } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: { duration: motionDuration.fast, ease: [...motionEase.out] } },
};

export const staggerContainer = (staggerChildren = 0.06, delayChildren = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren, delayChildren } },
});

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: motionDuration.base, ease: [...motionEase.out] } },
};

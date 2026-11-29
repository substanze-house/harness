import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { motionDuration, motionEase, tween } from "../motion";

export function Reveal({
  children,
  delay = 0,
  y = 10,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={tween(motionDuration.slow, motionEase.out)}
      style={{ transitionDelay: delay ? `${delay}s` : undefined }}
    >
      {children}
    </motion.div>
  );
}

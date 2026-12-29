"use client";
import { AnimatePresence, type HTMLMotionProps, motion, type MotionValue, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { createContext, use } from "react";
import { cn } from "@/lib/cn";
import { SPRING } from "./presets";

/** The same element on two screens or in two states: Motion carries it from one place to the other. */
export function Morph({ id, className, children, ...props }: HTMLMotionProps<"div"> & { id: string }) {
  return <motion.div layoutId={id} transition={SPRING.soft} className={className} {...props}>{children}</motion.div>;
}

/** Cross-fades between states that share a place (add to cart → quantity, loading → done). `state` names the current one. */
export function Swap({ state, children, className }: { state: string; children: React.ReactNode; className?: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div key={state} className={className} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={SPRING.press}>{children}</motion.div>
    </AnimatePresence>
  );
}

/** A number that rolls when it changes. */
export function Ticker({ value, className }: { value: string; className?: string }) {
  return (
    <span className={cn("relative inline-grid overflow-hidden", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} initial={{ y: "70%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "-70%", opacity: 0 }} transition={SPRING.press}>{value}</motion.span>
      </AnimatePresence>
    </span>
  );
}

const TiltContext = createContext<{ x: MotionValue<number>; y: MotionValue<number> } | null>(null);
const MAX = 5;

/** Leans a few degrees towards the mouse and springs back. Touch, pen and reduced motion get a still card. */
export function Tilt({ className, children, ...props }: HTMLMotionProps<"article">) {
  const still = useReducedMotion();
  const px = useMotionValue(0), py = useMotionValue(0);
  const x = useSpring(px, SPRING.tilt), y = useSpring(py, SPRING.tilt);
  const rotateY = useTransform(x, [-0.5, 0.5], [-MAX, MAX]), rotateX = useTransform(y, [-0.5, 0.5], [MAX, -MAX]);
  const reset = () => { px.set(0); py.set(0); };
  return (
    <TiltContext value={{ x, y }}>
      <motion.article {...props} style={{ rotateX, rotateY, transformPerspective: 900 }} className={cn("transition-shadow duration-300 hover:shadow-lift", className)}
        onPointerMove={(e) => {
          if (still || e.pointerType !== "mouse") return;
          const box = e.currentTarget.getBoundingClientRect();
          px.set((e.clientX - box.left) / box.width - 0.5);
          py.set((e.clientY - box.top) / box.height - 0.5);
        }}
        onPointerLeave={reset} onPointerCancel={reset}>
        {children}
      </motion.article>
    </TiltContext>
  );
}

/** Content that floats a little above its tilting card. */
export function TiltLayer({ depth = 10, className, children }: { depth?: number; className?: string; children: React.ReactNode }) {
  const tilt = use(TiltContext), zero = useMotionValue(0);
  const x = useTransform(tilt?.x ?? zero, [-0.5, 0.5], [-depth, depth]), y = useTransform(tilt?.y ?? zero, [-0.5, 0.5], [-depth, depth]);
  return <motion.div style={{ x, y }} className={className}>{children}</motion.div>;
}

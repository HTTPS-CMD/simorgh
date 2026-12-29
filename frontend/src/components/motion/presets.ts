/** Every movement in the product uses one of these springs, so it feels like one material. */
export const SPRING = {
  /** Buttons and small controls. */
  press: { type: "spring", stiffness: 520, damping: 28, mass: 0.6 },
  /** Indicators, morphs and shared elements. */
  soft: { type: "spring", stiffness: 340, damping: 34, mass: 0.9 },
  /** Cards that follow the pointer. */
  tilt: { stiffness: 220, damping: 22, mass: 0.7 },
} as const;

export const PRESS = { whileHover: { scale: 1.02 }, whileTap: { scale: 0.965 }, transition: SPRING.press } as const;

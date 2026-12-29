"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { type HTMLMotionProps, motion } from "motion/react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/cn";
import { PRESS } from "../motion/presets";

export const buttonStyles = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow] duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-button font-bold text-button-ink hover:bg-button-hover hover:shadow-[0_10px_24px_-12px_var(--color-button)]",
        navy: "bg-button2 text-button2-ink hover:bg-button2-hover",
        outline: "border border-line bg-card text-title hover:border-navy/40 hover:bg-page",
        ghost: "text-title hover:bg-navy/6",
        danger: "bg-bad text-on-bad hover:bg-bad/90",
        dangerOutline: "border border-bad/30 bg-card text-bad hover:bg-bad-soft",
        onDark: "border border-white/30 text-white hover:bg-white/10",
      },
      size: { sm: "h-9 px-3 text-sm", md: "h-11 px-5 text-sm", lg: "h-12 px-6 text-base", icon: "size-10", iconSm: "size-9" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

const MotionSlot = motion.create(Slot.Root);

type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonStyles> & { asChild?: boolean; loading?: boolean };

export function Button({ className, variant, size, asChild, loading, disabled, children, type = "button", ...props }: Props) {
  // React's own drag and animation handlers have other types in Motion; no button uses them.
  const rest = props as HTMLMotionProps<"button">;
  if (asChild) return <MotionSlot {...PRESS} className={cn(buttonStyles({ variant, size }), className)} {...(rest as object)}>{children}</MotionSlot>;
  return (
    <motion.button {...PRESS} type={type} className={cn(buttonStyles({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </motion.button>
  );
}

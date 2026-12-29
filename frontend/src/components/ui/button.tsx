"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/cn";

export const buttonStyles = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-orange text-navy-deep hover:bg-orange-deep",
        navy: "bg-navy text-white hover:bg-navy-soft",
        outline: "border border-line bg-white text-navy hover:border-navy/40 hover:bg-page",
        ghost: "text-navy hover:bg-navy/6",
        danger: "bg-bad text-white hover:bg-bad/90",
        dangerOutline: "border border-bad/30 bg-white text-bad hover:bg-bad-soft",
        onDark: "border border-white/30 text-white hover:bg-white/10",
      },
      size: { sm: "h-9 px-3 text-sm", md: "h-11 px-5 text-sm", lg: "h-12 px-6 text-base", icon: "size-10", iconSm: "size-9" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonStyles> & { asChild?: boolean; loading?: boolean };

export function Button({ className, variant, size, asChild, loading, disabled, children, type = "button", ...props }: Props) {
  if (asChild) return <Slot.Root className={cn(buttonStyles({ variant, size }), className)} {...props}>{children}</Slot.Root>;
  return (
    <button type={type} className={cn(buttonStyles({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

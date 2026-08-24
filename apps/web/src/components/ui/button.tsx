import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

/**
 * Variants pair each background with its on-colour. That pairing is the whole point:
 * cream text on lime measures 1.06:1, so "bright background + default foreground" has
 * to be impossible to express by accident rather than merely discouraged.
 */
const variants: Record<Variant, string> = {
  primary:
    "bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-active shadow-[0_1px_0_rgba(255,255,255,0.25)_inset]",
  secondary:
    "bg-panel-raised text-foreground border border-border hover:bg-panel hover:border-primary/60",
  ghost:
    "bg-transparent text-foreground-muted hover:text-foreground hover:bg-panel/70",
  danger: "bg-danger text-on-danger hover:brightness-110 active:brightness-95",
};

const sizes: Record<Size, string> = {
  sm: "h-11 px-3.5 text-sm rounded-lg",
  md: "h-11 px-5 text-[0.9375rem] rounded-xl",
  lg: "h-14 px-7 text-base rounded-2xl",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={[
        "inline-flex items-center justify-center gap-2 font-semibold tracking-tight",
        "transition-[background-color,border-color,filter,transform] duration-150",
        "active:translate-y-px disabled:pointer-events-none disabled:opacity-45",
        variants[variant],
        sizes[size],
        className,
      ].join(" ")}
      {...rest}
    >
      {children}
    </button>
  );
}

import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "soft" | "secondary" | "danger" | "ghost";
export type ButtonSize = "xs" | "sm" | "md";

/** Props for the shared accessible Button primitive. */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style variant matching the FarmShare AI color palette. */
  variant?: ButtonVariant;
  /** Spacing and font-size preset. */
  size?: ButtonSize;
  /** Button content. */
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#15803D] hover:bg-[#14532D] disabled:bg-slate-200 disabled:text-slate-700 text-white",
  soft: "bg-[#DCFCE7] hover:bg-emerald-200 text-[#14532D]",
  secondary: "bg-white hover:bg-slate-50 border border-slate-300 text-slate-800",
  danger: "bg-red-50 hover:bg-red-100 text-red-700",
  ghost: "bg-transparent hover:bg-slate-100 text-slate-700",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "px-2.5 py-1 text-xs rounded-md",
  sm: "px-3.5 py-2 text-xs rounded-lg",
  md: "px-4 py-2.5 text-sm rounded-lg",
};

/** Shared button component with consistent focus, disabled, and pointer states. */
export function Button({
  variant = "primary",
  size = "sm",
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

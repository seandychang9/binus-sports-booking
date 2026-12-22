// Class builder shared by <button> and <Link> so both look identical.
// Sizes keep a 44px minimum touch target on md/lg.

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "dangerSoft";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 select-none";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand text-on-brand hover:bg-brand-strong",
  accent: "bg-accent text-on-accent hover:brightness-95",
  secondary: "border border-line bg-surface text-ink hover:bg-surface-2",
  ghost: "text-muted hover:bg-surface-2 hover:text-ink",
  danger: "bg-danger text-white hover:brightness-95 dark:text-[#1a0505]",
  dangerSoft: "border border-danger/30 bg-danger-soft text-danger hover:border-danger/60",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-xs",
  md: "h-11 px-4 text-sm",
  lg: "h-12 px-5 text-base",
};

export function buttonClass(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  extra = ""
): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim();
}

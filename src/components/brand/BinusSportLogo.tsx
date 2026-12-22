interface BinusSportLogoProps {
  /** Rendered height of the wordmark in px. */
  height?: number;
  subtitle?: boolean;
  /** Subtitle colour context: "auto" follows the theme, "light" is for dark photo/brand backgrounds. */
  tone?: "auto" | "light";
  className?: string;
}

export function BinusSportLogo({
  height = 28,
  subtitle = false,
  tone = "auto",
  className = "",
}: BinusSportLogoProps) {
  return (
    <span className={`inline-flex flex-col leading-none ${className}`}>
      <span
        className="inline-flex items-center gap-[0.375em] whitespace-nowrap font-extrabold leading-none tracking-tight"
        style={{ fontSize: `${Math.max(15, Math.round(height * 0.68))}px` }}
      >
        <span className={tone === "light" ? "text-white" : "text-[#006BA6] dark:text-white"}>
          BINUS
        </span>
        <span className="text-[#F3A823]">SPORT</span>
      </span>
      {subtitle && (
        <span
          className={`mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${
            tone === "light" ? "text-white/75" : "text-muted"
          }`}
        >
          Multipurpose Hall BINUS @Malang
        </span>
      )}
    </span>
  );
}

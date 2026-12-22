import type { SlotAvailabilityState } from "@/lib/booking-service";

// Harmonized with the BINUS@Malang Multifunction Hall court green and warm stone palette.
// Every state pairs color with text labels and passes WCAG AA contrast in both Light and Dark modes.
export const SLOT_STYLE: Record<SlotAvailabilityState, string> = {
  AVAILABLE:
    "border-[#1E563F]/30 bg-[#EBF5EE] text-[#14532D] hover:border-[#1E563F] hover:bg-[#1E563F] hover:text-white dark:border-emerald-400/35 dark:bg-[#0F2922] dark:text-[#A7F3D0] dark:hover:border-emerald-400 dark:hover:bg-emerald-500 dark:hover:text-[#081A14] cursor-pointer",
  BOOKED_BY_YOU:
    "border-[#005F92] bg-[#005F92] text-white hover:bg-[#004A73] cursor-pointer",
  UNAVAILABLE:
    "border-[#DDD5C7] bg-[#F1ECE2] text-[#4A5568] dark:border-white/12 dark:bg-white/[0.06] dark:text-[#A6B4C4] cursor-not-allowed",
  USER_CONFLICT:
    "border-[#D97706]/45 bg-[#FEF3C7] text-[#92400E] dark:border-amber-400/40 dark:bg-[#2B2111] dark:text-[#FDE68A] font-semibold cursor-not-allowed",
  PAST:
    "border-dashed border-[#DDD5C7] bg-transparent text-[#64748B] dark:border-white/15 dark:text-[#94A3B8] cursor-not-allowed",
  CLOSED:
    "border-dashed border-danger/35 bg-transparent text-danger/85 cursor-not-allowed",
};

export function isSlotClickable(state: SlotAvailabilityState): boolean {
  return state === "AVAILABLE" || state === "BOOKED_BY_YOU";
}

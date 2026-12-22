// Availability level for a day or a court, shared by the calendar dots and facility cards.
// Rules: more than half the slots open = "high" (green), some open = "low" (amber),
// none open / closed / past = "none" (red).

import type { FacilityScheduleDTO, SlotAvailabilityState } from "@/lib/booking-service";

export type AvailabilityLevel = "high" | "low" | "none";

export interface DayAvailability {
  date: string;
  open: number;
  total: number;
  level: AvailabilityLevel;
}

// A slot counts as open while nobody holds it: USER_CONFLICT is open for everyone else.
const OPEN_STATES: SlotAvailabilityState[] = ["AVAILABLE", "USER_CONFLICT"];

export function levelFor(open: number, total: number): AvailabilityLevel {
  if (total === 0 || open === 0) return "none";
  return open / total > 0.5 ? "high" : "low";
}

export function summarise(date: string, facilities: Pick<FacilityScheduleDTO, "slots">[]): DayAvailability {
  const slots = facilities.flatMap((f) => f.slots);
  const open = slots.filter((s) => OPEN_STATES.includes(s.status)).length;
  return { date, open, total: slots.length, level: levelFor(open, slots.length) };
}

export const LEVEL_DOT: Record<AvailabilityLevel, string> = {
  high: "bg-dot-high",
  low: "bg-dot-low",
  none: "bg-dot-none",
};

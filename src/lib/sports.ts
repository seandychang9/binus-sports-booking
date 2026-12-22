import { Basketball, Dumbbell, Feather, Goal, Volleyball, type LucideIcon } from "lucide-react";
import type { DictKey } from "@/i18n/dictionaries";

export interface SportMeta {
  icon: LucideIcon;
  labelKey: DictKey | null;
  photo: string | null;
  // Tailwind classes for the small sport chip/stripe; tuned for both themes.
  tint: string;
  stripe: string;
}

// Free-licence Unsplash photos, served from images.unsplash.com with size params.
// Swap these for real photos of the BINUS Malang hall when available.
const UNSPLASH = (id: string, w: number) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;

export const HALL_PHOTO = (w = 1600) => UNSPLASH("photo-1572454181157-0b40dd7667fe", w);
export const LOGIN_PHOTO = (w = 1600) => UNSPLASH("photo-1549081231-203e069916f0", w);

const SPORTS: Record<string, Omit<SportMeta, "photo"> & { photoId: string }> = {
  basketball: {
    icon: Basketball,
    labelKey: "sport.Basketball",
    photoId: "photo-1546519638-68e109498ffc",
    tint: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
    stripe: "bg-orange-500",
  },
  futsal: {
    icon: Goal,
    labelKey: "sport.Futsal",
    photoId: "photo-1763775594018-4a84eeadd83d",
    tint: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
    stripe: "bg-emerald-500",
  },
  volleyball: {
    icon: Volleyball,
    labelKey: "sport.Volleyball",
    photoId: "photo-1547347298-4074fc3086f0",
    tint: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
    stripe: "bg-sky-500",
  },
  badminton: {
    icon: Feather,
    labelKey: "sport.Badminton",
    photoId: "photo-1626224583764-f87db24ac4ea",
    tint: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
    stripe: "bg-violet-500",
  },
};

// Facilities are admin-editable, so unknown names fall back to a generic look.
export function getSportMeta(facilityName: string, photoWidth = 800): SportMeta {
  const entry = SPORTS[facilityName.trim().toLowerCase()];
  if (!entry) {
    return {
      icon: Dumbbell,
      labelKey: null,
      photo: null,
      tint: "bg-surface-2 text-muted",
      stripe: "bg-brand",
    };
  }
  const { photoId, ...rest } = entry;
  return { ...rest, photo: UNSPLASH(photoId, photoWidth) };
}

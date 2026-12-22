import { cookies } from "next/headers";
import type { Lang } from "@/i18n/dictionaries";

export type Theme = "light" | "dark";

export const LANG_COOKIE = "lang";
export const THEME_COOKIE = "theme";

// Read on the server so the first HTML already has the right language and theme (no flash).
export async function getPreferences(): Promise<{ lang: Lang; theme: Theme }> {
  const store = await cookies();
  const lang = store.get(LANG_COOKIE)?.value === "en" ? "en" : "id";
  const theme = store.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return { lang, theme };
}

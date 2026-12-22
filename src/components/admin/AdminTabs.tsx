"use client";

import { BarChart3, CalendarRange, Clock, LandPlot, Users, type LucideIcon } from "lucide-react";
import type { DictKey } from "@/i18n/dictionaries";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import type { AdminTab } from "./types";

export const ADMIN_TABS: { id: AdminTab; labelKey: DictKey; icon: LucideIcon }[] = [
  { id: "BOOKINGS", labelKey: "admin.tab.bookings", icon: CalendarRange },
  { id: "FACILITIES", labelKey: "admin.tab.facilities", icon: LandPlot },
  { id: "SCHEDULE", labelKey: "admin.tab.schedule", icon: Clock },
  { id: "REPORTS", labelKey: "admin.tab.reports", icon: BarChart3 },
  { id: "USERS", labelKey: "admin.tab.users", icon: Users },
];

export const tabId = (tab: AdminTab) => `admin-tab-${tab}`;
export const panelId = (tab: AdminTab) => `admin-panel-${tab}`;

interface AdminTabsProps {
  active: AdminTab;
  onSelect: (tab: AdminTab) => void;
}

// Scrollable pill row on phones, segmented control from md up. Sticks under the app header (h-16).
export function AdminTabs({ active, onSelect }: AdminTabsProps) {
  const { t } = usePreferences();

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = ADMIN_TABS.findIndex((tab) => tab.id === active);
    const last = ADMIN_TABS.length - 1;
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? last
          : event.key === "ArrowRight"
            ? (index + 1) % ADMIN_TABS.length
            : (index - 1 + ADMIN_TABS.length) % ADMIN_TABS.length;
    const next = ADMIN_TABS[nextIndex].id;
    onSelect(next);
    document.getElementById(tabId(next))?.focus();
  }

  return (
    <div className="sticky top-16 z-30 -mx-4 bg-canvas/90 px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6">
      <div
        role="tablist"
        aria-label={t("admin.tabs.label")}
        onKeyDown={handleKeyDown}
        className="no-scrollbar flex gap-2 overflow-x-auto md:w-fit md:gap-1 md:rounded-2xl md:border md:border-line md:bg-surface md:p-1 md:shadow-card"
      >
        {ADMIN_TABS.map(({ id, labelKey, icon: Icon }) => {
          const selected = id === active;
          return (
            <button
              key={id}
              id={tabId(id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId(id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(id)}
              className={`flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors md:rounded-xl ${
                selected
                  ? "bg-brand text-on-brand"
                  : "border border-line bg-surface text-muted hover:text-ink md:border-transparent md:bg-transparent md:hover:bg-surface-2"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t(labelKey)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { useCallback, useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { AdminFacilityDTO, AdminUserDTO } from "@/lib/admin-service";
import { formatDate } from "@/lib/format";
import { Notice } from "@/components/ui/Notice";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { ADMIN_TABS, AdminTabs, panelId, tabId } from "./AdminTabs";
import { fetchFacilities, fetchUsers } from "./api";
import { BookingsTab } from "./BookingsTab";
import { FacilitiesTab } from "./FacilitiesTab";
import { ReportsTab } from "./ReportsTab";
import { ScheduleTab } from "./ScheduleTab";
import { SummaryStrip } from "./SummaryStrip";
import type { AdminConsoleClientProps, AdminTab, BannerState } from "./types";
import { UsersTab } from "./UsersTab";

export type { AdminConsoleClientProps } from "./types";

export function AdminConsoleClient({
  admin,
  todayDate,
  initialFacilities,
  initialSchedules,
  initialBookings,
  initialReport,
  initialUsers,
}: AdminConsoleClientProps) {
  const { t, lang } = usePreferences();
  const [activeTab, setActiveTab] = useState<AdminTab>("BOOKINGS");
  const [banner, setBanner] = useState<BannerState | null>(null);
  // Facilities and users are shared by several tabs and the summary strip, so they live here.
  const [facilities, setFacilities] = useState<AdminFacilityDTO[]>(initialFacilities);
  const [users, setUsers] = useState<AdminUserDTO[]>(initialUsers);

  const refreshFacilities = useCallback(async () => {
    const next = await fetchFacilities();
    if (next) setFacilities(next);
  }, []);

  const refreshUsers = useCallback(async () => {
    const next = await fetchUsers();
    if (next) setUsers(next);
  }, []);

  function selectTab(tab: AdminTab) {
    setActiveTab(tab);
    setBanner(null);
  }

  // Every panel stays mounted (only hidden) so filters, drafts and the generated report
  // survive tab switches, as they did when the console was one component.
  const panels: Record<AdminTab, React.ReactNode> = {
    BOOKINGS: (
      <BookingsTab facilities={facilities} initialBookings={initialBookings} notify={setBanner} />
    ),
    FACILITIES: (
      <FacilitiesTab
        facilities={facilities}
        canAddFacility={admin.role === "FACILITY_MANAGER"}
        refreshFacilities={refreshFacilities}
        notify={setBanner}
      />
    ),
    SCHEDULE: (
      <ScheduleTab
        facilities={facilities}
        initialSchedules={initialSchedules}
        todayDate={todayDate}
        notify={setBanner}
      />
    ),
    REPORTS: <ReportsTab initialReport={initialReport} todayDate={todayDate} notify={setBanner} />,
    USERS: (
      <UsersTab adminId={admin.id} users={users} refreshUsers={refreshUsers} notify={setBanner} />
    ),
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {t("admin.access", { role: t(`role.${admin.role}`) })}
          </p>
          <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight">
            {t("admin.title")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">{t("admin.lead")}</p>
        </div>
        <p className="text-sm text-muted">{formatDate(todayDate, lang, "long")}</p>
      </header>

      <SummaryStrip todayReport={initialReport} facilities={facilities} users={users} />

      <AdminTabs active={activeTab} onSelect={selectTab} />

      {ADMIN_TABS.map(({ id }) => (
        <div
          key={id}
          id={panelId(id)}
          role="tabpanel"
          aria-labelledby={tabId(id)}
          hidden={activeTab !== id}
        >
          {panels[id]}
        </div>
      ))}

      {banner && (
        <div className="fixed inset-x-4 bottom-24 z-40 rounded-2xl shadow-card md:bottom-6 md:left-auto md:right-6 md:w-[26rem]">
          <Notice
            tone={banner.tone}
            title={banner.title}
            onDismiss={() => setBanner(null)}
            dismissLabel={t("common.close")}
          />
        </div>
      )}
    </div>
  );
}

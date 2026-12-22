"use client";

import type { AdminReportDTO } from "@/lib/admin-service";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { formatCount } from "./format";
import { CARD_CLASS, EmptyState, FacilityChip, TH_CLASS } from "./ui";

interface ReportBreakdownProps {
  rows: AdminReportDTO["byFacility"];
  periodLabel: string;
}

export function ReportBreakdown({ rows, periodLabel }: ReportBreakdownProps) {
  const { t, lang } = usePreferences();
  const n = (value: number) => formatCount(value, lang);

  return (
    <section aria-labelledby="admin-breakdown-title" className={`${CARD_CLASS} p-4 sm:p-5`}>
      <h3 id="admin-breakdown-title" className="font-display text-xl font-bold tracking-tight">
        {t("admin.reports.breakdown")}
      </h3>
      <p className="mb-4 text-sm text-muted">{periodLabel}</p>

      {rows.length === 0 ? (
        <EmptyState message={t("admin.reports.empty")} />
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line">
                <tr>
                  <th scope="col" className={`${TH_CLASS} pl-0`}>{t("admin.col.facility")}</th>
                  <th scope="col" className={`${TH_CLASS} text-right`}>{t("status.ACTIVE")}</th>
                  <th scope="col" className={`${TH_CLASS} text-right`}>{t("status.COMPLETED")}</th>
                  <th scope="col" className={`${TH_CLASS} text-right`}>{t("status.CANCELLED")}</th>
                  <th scope="col" className={`${TH_CLASS} pr-0 text-right`}>{t("admin.reports.total")}</th>
                </tr>
              </thead>
              <tbody className="tabular divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.facilityId}>
                    <td className="py-3 pr-4">
                      <FacilityChip name={row.facilityName} />
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-ok">{n(row.active)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-brand">{n(row.completed)}</td>
                    <td className="px-4 py-3 text-right text-muted">{n(row.cancelled)}</td>
                    <td className="py-3 pl-4 text-right font-display text-lg font-bold">{n(row.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-2 md:hidden">
            {rows.map((row) => (
              <li key={row.facilityId} className="rounded-2xl bg-surface-2 p-3">
                <div className="flex items-center justify-between gap-3">
                  <FacilityChip name={row.facilityName} />
                  <span className="tabular shrink-0 text-sm text-muted">
                    {t("admin.reports.total")}{" "}
                    <span className="font-display text-xl font-bold text-ink">{n(row.total)}</span>
                  </span>
                </div>
                <dl className="tabular mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-ok-soft px-2 py-1.5">
                    <dt className="text-muted">{t("status.ACTIVE")}</dt>
                    <dd className="text-base font-bold text-ok">{n(row.active)}</dd>
                  </div>
                  <div className="rounded-xl bg-brand-soft px-2 py-1.5">
                    <dt className="text-muted">{t("status.COMPLETED")}</dt>
                    <dd className="text-base font-bold text-brand">{n(row.completed)}</dd>
                  </div>
                  <div className="rounded-xl bg-surface px-2 py-1.5">
                    <dt className="text-muted">{t("status.CANCELLED")}</dt>
                    <dd className="text-base font-bold text-muted">{n(row.cancelled)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

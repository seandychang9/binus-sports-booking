"use client";

import { useId, useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import type { AdminReportDTO } from "@/lib/admin-service";
import { buttonClass } from "@/components/ui/button";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { readJson } from "./api";
import { formatCount, formatReportPeriod } from "./format";
import { downloadReportCsv } from "./report-csv";
import { ReportBreakdown } from "./ReportBreakdown";
import type { Notify } from "./types";
import { CARD_CLASS, Field, FormError, INPUT_CLASS, SectionHeader } from "./ui";

type ReportType = "daily" | "monthly";

interface ReportsTabProps {
  initialReport: AdminReportDTO;
  todayDate: string;
  notify: Notify;
}

export function ReportsTab({ initialReport, todayDate, notify }: ReportsTabProps) {
  const { t, lang } = usePreferences();
  const uid = useId();
  const [reportType, setReportType] = useState<ReportType>("daily");
  const [reportDate, setReportDate] = useState(todayDate);
  const [reportMonth, setReportMonth] = useState(todayDate.slice(0, 7));
  const [report, setReport] = useState<AdminReportDTO>(initialReport);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate(nextType: ReportType = reportType, nextPeriod?: string) {
    setLoading(true);
    setError(null);
    notify(null);
    try {
      const period = nextPeriod ?? (nextType === "daily" ? reportDate : reportMonth);
      const query =
        nextType === "daily"
          ? `type=daily&date=${encodeURIComponent(period)}`
          : `type=monthly&month=${encodeURIComponent(period)}`;
      const res = await fetch(`/api/admin/reports?${query}`, { cache: "no-store" });
      const data = await readJson<{ report: AdminReportDTO; error: string }>(res);
      if (!res.ok || !data.report) {
        setError(data.error ?? t("admin.reports.failed"));
        return;
      }
      setReport(data.report);
    } catch (err) {
      console.error("Generating report failed:", err);
      setError(t("common.networkError"));
    } finally {
      setLoading(false);
    }
  }

  function switchType(next: ReportType) {
    setReportType(next);
    void generate(next, next === "daily" ? reportDate : reportMonth);
  }

  const totals = [
    { label: t("admin.reports.total"), value: report.totalBookings, tone: "border border-line bg-surface", text: "" },
    { label: t("status.ACTIVE"), value: report.totalActive, tone: "bg-ok-soft", text: "text-ok" },
    { label: t("status.COMPLETED"), value: report.totalCompleted, tone: "bg-brand-soft", text: "text-brand" },
    { label: t("status.CANCELLED"), value: report.totalCancelled, tone: "bg-surface-2", text: "text-muted" },
  ];

  const periodLabel = formatReportPeriod(report.type, report.period, lang);

  return (
    <div className="space-y-5">
      <SectionHeader title={t("admin.reports.title")} lead={t("admin.reports.lead")} />

      <div className={`${CARD_CLASS} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-auto">
            <span id={`${uid}-type`} className="mb-1.5 block text-sm font-semibold">
              {t("admin.reports.type")}
            </span>
            <div
              role="group"
              aria-labelledby={`${uid}-type`}
              className="grid h-11 grid-cols-2 rounded-xl bg-surface-2 p-1"
            >
              {(["daily", "monthly"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={reportType === type}
                  disabled={loading}
                  onClick={() => switchType(type)}
                  className={`cursor-pointer rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${
                    reportType === type ? "bg-surface text-brand shadow-card" : "text-muted hover:text-ink"
                  }`}
                >
                  {type === "daily" ? t("admin.reports.daily") : t("admin.reports.monthly")}
                </button>
              ))}
            </div>
          </div>

          {reportType === "daily" ? (
            <Field label={t("admin.reports.date")} htmlFor={`${uid}-date`} className="flex-1 sm:max-w-52">
              <input
                id={`${uid}-date`}
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
          ) : (
            <Field label={t("admin.reports.month")} htmlFor={`${uid}-month`} className="flex-1 sm:max-w-52">
              <input
                id={`${uid}-month`}
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
          )}

          <div className="flex w-full gap-2 sm:w-auto">
            <button
              type="button"
              disabled={loading}
              onClick={() => void generate()}
              className={buttonClass("primary", "md", "flex-1 sm:flex-none")}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              {loading ? t("admin.reports.generating") : t("admin.reports.generate")}
            </button>
            <button
              type="button"
              onClick={() => downloadReportCsv(report)}
              className={buttonClass("secondary", "md", "flex-1 sm:flex-none")}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t("admin.reports.export")}
            </button>
          </div>
        </div>
        <FormError message={error} />
      </div>

      <section aria-labelledby={`${uid}-totals`} aria-busy={loading}>
        <h3 id={`${uid}-totals`} className="mb-3 text-sm font-semibold text-muted">
          {t(report.type === "daily" ? "admin.reports.periodDaily" : "admin.reports.periodMonthly", {
            period: periodLabel,
          })}
        </h3>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {totals.map((s) => (
            <li key={s.label} className={`rounded-2xl p-4 ${s.tone}`}>
              <p className="text-sm text-muted">{s.label}</p>
              <p className={`tabular mt-1 text-3xl font-bold leading-none ${s.text}`}>
                {formatCount(s.value, lang)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <ReportBreakdown rows={report.byFacility} periodLabel={periodLabel} />
    </div>
  );
}

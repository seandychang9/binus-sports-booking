import type { AdminReportDTO } from "@/lib/admin-service";

const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;

// Column headers stay English on purpose: the CSV is consumed by spreadsheets and other tools.
export function buildReportCsv(report: AdminReportDTO): string {
  const header = [
    "Booking Code",
    "Date",
    "Start",
    "End",
    "Facility",
    "User Name",
    "Campus ID",
    "Role",
    "Status",
    "Notes",
  ];
  const lines = [
    header.join(","),
    ...report.bookings.map((b) =>
      [
        b.bookingCode,
        b.bookingDate,
        b.startTime,
        b.endTime,
        quote(b.facility.name),
        quote(b.user.fullName),
        b.user.campusId,
        b.user.role,
        b.status,
        quote(b.notes ?? ""),
      ].join(",")
    ),
  ];
  return lines.join("\n");
}

export function downloadReportCsv(report: AdminReportDTO): void {
  const blob = new Blob([buildReportCsv(report)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `binus-sports-report-${report.type}-${report.period}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ScheduleLoading() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center">
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface/85 px-5 py-3 text-sm font-semibold text-ink shadow-sm">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-[#0066A4] border-t-transparent dark:border-[#0098DB]"
          aria-hidden="true"
        />
        <span>Loading schedule...</span>
      </div>
    </div>
  );
}

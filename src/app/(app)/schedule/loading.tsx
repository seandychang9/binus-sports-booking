export default function ScheduleLoading() {
  return (
    <div className="space-y-5" aria-hidden="true">
      {/* Header row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <div className="skeleton-shimmer h-10 w-24 rounded-full" />
          <div className="skeleton-shimmer h-8 w-44 rounded-xl" />
          <div className="skeleton-shimmer h-4 w-56 rounded-lg" />
        </div>
        <div className="skeleton-shimmer h-7 w-28 rounded-full" />
      </div>

      {/* Sport filter bar */}
      <div className="flex gap-2.5 overflow-hidden">
        <div className="skeleton-shimmer h-11 w-28 shrink-0 rounded-full" />
        <div className="skeleton-shimmer h-11 w-32 shrink-0 rounded-full" />
        <div className="skeleton-shimmer h-11 w-28 shrink-0 rounded-full" />
        <div className="skeleton-shimmer h-11 w-24 shrink-0 rounded-full" />
        <div className="skeleton-shimmer h-11 w-28 shrink-0 rounded-full" />
      </div>

      {/* Main 2-column schedule layout */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[296px_1fr] xl:grid-cols-[324px_1fr]">
        <div className="space-y-3">
          <div className="skeleton-shimmer h-[340px] rounded-3xl" />
          <div className="skeleton-shimmer h-[210px] rounded-3xl" />
        </div>
        <div className="space-y-3.5">
          <div className="skeleton-shimmer h-44 rounded-2xl" />
          <div className="skeleton-shimmer h-44 rounded-2xl" />
          <div className="skeleton-shimmer h-44 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

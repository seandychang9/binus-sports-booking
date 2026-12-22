export default function BookingsLoading() {
  return (
    <div className="space-y-6" aria-hidden="true">
      {/* Greeting banner */}
      <div className="skeleton-shimmer h-44 rounded-3xl" />

      {/* 3-column summary grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="skeleton-shimmer h-56 rounded-2xl" />
        <div className="skeleton-shimmer h-56 rounded-2xl" />
        <div className="skeleton-shimmer h-56 rounded-2xl" />
      </div>

      {/* Booking tickets */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="skeleton-shimmer h-6 w-32 rounded-lg" />
          <div className="skeleton-shimmer h-10 w-60 rounded-full" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="skeleton-shimmer h-48 rounded-2xl" />
          <div className="skeleton-shimmer h-48 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

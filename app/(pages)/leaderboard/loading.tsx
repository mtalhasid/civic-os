export default function LeaderboardLoading() {
  return (
    <main className="min-w-0 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto w-full max-w-[1400px] space-y-8">
        <div className="space-y-3">
          <div className="h-4 w-32 rounded bg-muted animate-pulse" />
          <div className="h-8 w-64 rounded bg-muted animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded bg-muted animate-pulse" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-border bg-card animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <div className="h-80 rounded-2xl border border-border bg-card animate-pulse xl:col-span-1" />
          <div className="h-80 rounded-2xl border border-border bg-card animate-pulse xl:col-span-2" />
        </div>
      </div>
    </main>
  );
}

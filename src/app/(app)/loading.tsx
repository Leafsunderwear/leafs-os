/** Shown instantly while a page's data loads, so navigation never feels stuck. */
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-8" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-3">
        <div className="h-3 w-28 rounded bg-bg-muted" />
        <div className="h-7 w-72 rounded bg-bg-muted" />
        <div className="h-4 w-96 max-w-full rounded bg-bg-muted" />
      </div>
      <div className="grid grid-cols-1 gap-6 border-y border-line py-6 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-3">
            <div className="h-3 w-20 rounded bg-bg-muted" />
            <div className="h-4 w-full rounded bg-bg-muted" />
            <div className="h-4 w-5/6 rounded bg-bg-muted" />
            <div className="h-4 w-2/3 rounded bg-bg-muted" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-10 w-full rounded bg-bg-muted" />)}
      </div>
    </div>
  );
}

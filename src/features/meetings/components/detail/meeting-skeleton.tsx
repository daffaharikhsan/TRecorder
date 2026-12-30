export function MeetingSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      <div className="h-4 w-64 rounded-full bg-card" />
      <div className="h-9 w-96 max-w-full rounded-full bg-card" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 rounded-3xl border bg-card" />)}
      </div>
      <div className="h-96 rounded-[28px] border bg-card" />
    </div>
  );
}

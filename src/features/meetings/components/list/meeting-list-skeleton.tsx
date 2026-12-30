export function MeetingListSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-1 pt-2" aria-hidden>
      <div className="h-10 rounded-full border bg-card" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-14 rounded-2xl bg-card/60" />
      ))}
    </div>
  );
}

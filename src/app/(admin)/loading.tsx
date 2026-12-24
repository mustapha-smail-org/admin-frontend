export default function Loading() {
  return (
    <div role="status" aria-label="Chargement" className="flex flex-col gap-6">
      <div className="skeleton h-11 w-4/5 max-w-[420px]" />
      <div className="skeleton h-4 w-3/5 max-w-[280px]" />
      <div className="skeleton h-24" />
      <div className="grid gap-6 lg:grid-cols-2"><div className="skeleton h-60" /><div className="skeleton h-60" /></div>
    </div>
  );
}

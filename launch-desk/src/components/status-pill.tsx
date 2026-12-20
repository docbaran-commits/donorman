const tones: Record<string, string> = {
  preparing: "bg-amber-50 text-amber-800",
  soon: "bg-blue-50 text-blue-800",
  live: "bg-emerald-50 text-emerald-800",
  open: "bg-slate-100 text-slate-700",
};

export function StatusPill({ status, label }: { status: string; label: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.06em] ${tones[status] ?? tones.open}`}>
      {label}
    </span>
  );
}

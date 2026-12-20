import { Suspense } from "react";
import { connection } from "next/server";
import { ChecklistList } from "@/components/checklist-list";
import { LaunchNav } from "@/components/launch-nav";
import { SignInRequired } from "@/components/sign-in-required";
import { getChecklist } from "@/lib/queries";
import { currentViewer } from "@/lib/viewer";

export default function ChecklistPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading checklist…</p>}>
      <ChecklistContent />
    </Suspense>
  );
}

async function ChecklistContent() {
  await connection();
  if (!(await currentViewer())) return <SignInRequired />;
  const items = await getChecklist();
  const openCount = items.filter((item) => !item.done).length;

  return (
    <div className="grid gap-5">
      <LaunchNav />
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Checklist</p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl text-[var(--navy)]">Launch items</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          {openCount} open. Mark an item done or leave a note. Both save to this desk.
        </p>
      </header>
      <ChecklistList items={items} />
    </div>
  );
}

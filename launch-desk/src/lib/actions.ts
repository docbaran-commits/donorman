"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";

const idPattern = /^[a-z0-9-]{1,64}$/;

function refresh() {
  revalidatePath("/");
  revalidatePath("/launch");
  revalidatePath("/checklist");
  revalidatePath("/work");
  revalidatePath("/products", "layout");
}

export async function setChecklistDone(id: string, done: boolean) {
  if (!idPattern.test(id)) {
    throw new Error("Unknown checklist item");
  }
  const rows = await sql<{ id: string }>(
    "update checklist_items set done = $2, updated_at = now() where id = $1 returning id",
    [id, done],
  );
  if (rows.length === 0) {
    throw new Error("Unknown checklist item");
  }
  refresh();
}

export async function saveChecklistNote(id: string, note: string) {
  if (!idPattern.test(id)) {
    throw new Error("Unknown checklist item");
  }
  const trimmed = note.trim();
  if (trimmed.length > 500) {
    throw new Error("Note is too long");
  }
  const rows = await sql<{ id: string }>(
    "update checklist_items set note = $2, updated_at = now() where id = $1 returning id",
    [id, trimmed],
  );
  if (rows.length === 0) {
    throw new Error("Unknown checklist item");
  }
  refresh();
}

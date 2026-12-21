"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { cleanHttpsUrl, cleanOnePasswordUrl } from "@/lib/partner-url";

const idPattern = /^[a-z0-9-]{1,64}$/;

function refresh() {
  revalidatePath("/");
  revalidatePath("/launch");
  revalidatePath("/checklist");
  revalidatePath("/work");
  revalidatePath("/products", "layout");
  revalidatePath("/partners");
}

export type PartnerInput = {
  id?: string;
  name: string;
  purpose: string;
  siteUrl: string;
  onePasswordUrl: string;
  owner: string;
  renewalOn: string;
  status: string;
  notes: string;
};

const statuses = new Set(["active", "renew soon", "paused"]);

function partnerFields(input: PartnerInput) {
  const name = input.name.trim();
  const purpose = input.purpose.trim();
  const owner = input.owner.trim();
  const notes = input.notes.trim();
  const status = input.status.trim();
  const siteUrl = cleanHttpsUrl(input.siteUrl);
  const onePasswordUrl = cleanOnePasswordUrl(input.onePasswordUrl);
  const renewalOn = input.renewalOn.trim();

  if (name.length < 1 || name.length > 80) throw new Error("Enter a partner name");
  if (purpose.length > 240) throw new Error("Purpose is too long");
  if (owner.length > 80) throw new Error("Owner is too long");
  if (notes.length > 500) throw new Error("Note is too long");
  if (!statuses.has(status)) throw new Error("Unknown status");
  if (siteUrl === null) throw new Error("Site link must be an https address");
  if (onePasswordUrl === null) throw new Error("Use a private 1Password item link");
  if (renewalOn !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(renewalOn)) throw new Error("Renewal date must be YYYY-MM-DD");

  return { name, purpose, owner, notes, status, siteUrl, onePasswordUrl, renewalOn: renewalOn === "" ? null : renewalOn };
}

export async function savePartner(input: PartnerInput): Promise<{ error?: string }> {
  let fields: ReturnType<typeof partnerFields>;
  try {
    fields = partnerFields(input);
  } catch (caught) {
    return { error: caught instanceof Error ? caught.message : "Could not save" };
  }
  if (input.id) {
    if (!idPattern.test(input.id)) return { error: "Unknown partner" };
    const rows = await sql<{ id: string }>(
      `update partners
       set name = $2, purpose = $3, site_url = $4, one_password_url = $5, owner = $6,
           renewal_on = $7, status = $8, notes = $9, updated_at = now()
       where id = $1
       returning id`,
      [input.id, fields.name, fields.purpose, fields.siteUrl, fields.onePasswordUrl, fields.owner, fields.renewalOn, fields.status, fields.notes],
    );
    if (rows.length === 0) return { error: "Unknown partner" };
  } else {
    const id = `partner-${crypto.randomUUID().slice(0, 8)}`;
    await sql(
      `insert into partners (id, name, purpose, site_url, one_password_url, owner, renewal_on, status, notes, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, (select coalesce(max(sort_order), 0) + 1 from partners))`,
      [id, fields.name, fields.purpose, fields.siteUrl, fields.onePasswordUrl, fields.owner, fields.renewalOn, fields.status, fields.notes],
    );
  }
  refresh();
  return {};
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

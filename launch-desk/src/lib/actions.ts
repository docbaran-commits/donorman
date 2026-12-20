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
  revalidatePath("/money");
  revalidatePath("/requests");
}

const requestSources = new Set(["email", "app-store", "conversation", "other"]);
const requestStatuses = new Set(["new", "planned", "done", "declined"]);

export async function saveFeatureRequest(formData: FormData): Promise<{ error?: string }> {
  const title = String(formData.get("title") ?? "").trim();
  const productId = String(formData.get("productId") ?? "").trim();
  const source = String(formData.get("source") ?? "");
  const requestedOn = parseDay(String(formData.get("requestedOn") ?? ""));
  const notes = String(formData.get("notes") ?? "").trim();

  if (title.length < 1 || title.length > 120) return { error: "Enter the request" };
  if (!idPattern.test(productId)) return { error: "Choose a product" };
  if (!requestSources.has(source)) return { error: "Choose a source" };
  if (!requestedOn) return { error: "Enter the date" };
  if (notes.length > 500) return { error: "Note is too long" };

  const products = await sql<{ id: string }>("select id from products where id = $1", [productId]);
  if (products.length === 0) return { error: "Choose a product" };

  await sql(
    `insert into feature_requests (id, title, product_id, source, status, notes, requested_on)
     values ($1, $2, $3, $4, 'new', $5, $6)`,
    [`request-${crypto.randomUUID().slice(0, 8)}`, title, productId, source, notes, requestedOn],
  );
  refresh();
  return {};
}

export async function setFeatureRequestStatus(id: string, status: string): Promise<{ error?: string }> {
  if (!idPattern.test(id)) return { error: "Unknown request" };
  if (!requestStatuses.has(status)) return { error: "Choose a status" };
  const rows = await sql<{ id: string }>(
    "update feature_requests set status = $2, updated_at = now() where id = $1 returning id",
    [id, status],
  );
  if (rows.length === 0) return { error: "Unknown request" };
  refresh();
  return {};
}

const expenseCategories = new Set(["hosting", "domains", "email", "apple", "software", "equipment", "other"]);
const incomeSources = new Set(["app-store", "other"]);
const receiptTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

function parseAmountCents(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const cents = Math.round(Number(trimmed) * 100);
  if (!Number.isFinite(cents) || cents <= 0 || cents > 100_000_000) return null;
  return cents;
}

function parseDay(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export async function saveExpense(formData: FormData): Promise<{ error?: string }> {
  const spentOn = parseDay(String(formData.get("spentOn") ?? ""));
  const vendor = String(formData.get("vendor") ?? "").trim();
  const amountCents = parseAmountCents(String(formData.get("amount") ?? ""));
  const category = String(formData.get("category") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const receipt = formData.get("receipt");

  if (!spentOn) return { error: "Enter the expense date" };
  if (vendor.length < 1 || vendor.length > 80) return { error: "Enter a vendor" };
  if (amountCents === null) return { error: "Enter an amount in dollars" };
  if (!expenseCategories.has(category)) return { error: "Choose a category" };
  if (paymentMethod.length > 40) return { error: "Payment method is too long" };
  if (notes.length > 500) return { error: "Note is too long" };

  let receiptMime: string | null = null;
  let receiptBytes: Buffer | null = null;
  if (receipt instanceof File && receipt.size > 0) {
    if (!receiptTypes.has(receipt.type)) return { error: "Receipt must be a JPEG, PNG, WebP, or PDF" };
    if (receipt.size > 3_500_000) return { error: "Receipt must be under 3.5 MB" };
    receiptMime = receipt.type;
    receiptBytes = Buffer.from(await receipt.arrayBuffer());
  }

  await sql(
    `insert into expenses (id, spent_on, vendor, amount_cents, category, payment_method, notes, receipt_mime, receipt_bytes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [`expense-${crypto.randomUUID().slice(0, 8)}`, spentOn, vendor, amountCents, category, paymentMethod, notes, receiptMime, receiptBytes],
  );
  refresh();
  return {};
}

export async function saveIncome(formData: FormData): Promise<{ error?: string }> {
  const receivedOn = parseDay(String(formData.get("receivedOn") ?? ""));
  const source = String(formData.get("source") ?? "");
  const product = String(formData.get("product") ?? "").trim();
  const amountCents = parseAmountCents(String(formData.get("amount") ?? ""));
  const notes = String(formData.get("notes") ?? "").trim();

  if (!receivedOn) return { error: "Enter the income date" };
  if (!incomeSources.has(source)) return { error: "Choose a source" };
  if (product.length > 40) return { error: "Product is too long" };
  if (amountCents === null) return { error: "Enter an amount in dollars" };
  if (notes.length > 500) return { error: "Note is too long" };

  await sql(
    `insert into income_entries (id, received_on, source, product, amount_cents, notes)
     values ($1, $2, $3, $4, $5, $6)`,
    [`income-${crypto.randomUUID().slice(0, 8)}`, receivedOn, source, product, amountCents, notes],
  );
  refresh();
  return {};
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

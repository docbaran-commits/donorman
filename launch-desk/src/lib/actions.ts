"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { cleanHttpsUrl, cleanOnePasswordUrl } from "@/lib/partner-url";
import { getExpenseReceiptSize, getReceiptStorage } from "@/lib/queries";
import { writerError } from "@/lib/viewer";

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
  revalidatePath("/reminders");
}

const requestSources = new Set(["email", "app-store", "conversation", "other"]);
const requestStatuses = new Set(["new", "planned", "done", "declined"]);

export async function saveFeatureRequest(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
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

export async function updateFeatureRequest(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  const id = String(formData.get("id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const productId = String(formData.get("productId") ?? "").trim();
  const source = String(formData.get("source") ?? "");
  const requestedOn = parseDay(String(formData.get("requestedOn") ?? ""));
  const notes = String(formData.get("notes") ?? "").trim();

  if (!idPattern.test(id)) return { error: "Unknown request" };
  if (title.length < 1 || title.length > 120) return { error: "Enter the request" };
  if (!idPattern.test(productId)) return { error: "Choose a product" };
  if (!requestSources.has(source)) return { error: "Choose a source" };
  if (!requestedOn) return { error: "Enter the date" };
  if (notes.length > 500) return { error: "Note is too long" };

  const products = await sql<{ id: string }>("select id from products where id = $1", [productId]);
  if (products.length === 0) return { error: "Choose a product" };

  const rows = await sql<{ id: string }>(
    `update feature_requests
     set title = $2, product_id = $3, source = $4, notes = $5, requested_on = $6, updated_at = now()
     where id = $1
     returning id`,
    [id, title, productId, source, notes, requestedOn],
  );
  if (rows.length === 0) return { error: "Unknown request" };
  refresh();
  return {};
}

export async function deleteFeatureRequest(id: string): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  if (!idPattern.test(id)) return { error: "Unknown request" };
  const rows = await sql<{ id: string }>("delete from feature_requests where id = $1 returning id", [id]);
  if (rows.length === 0) return { error: "Unknown request" };
  refresh();
  return {};
}

export async function setFeatureRequestStatus(id: string, status: string): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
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
const receiptCountLimit = 200;
const receiptBytesLimit = 80_000_000;

function receiptMatches(mime: string, bytes: Buffer): boolean {
  if (mime === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") {
    return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mime === "image/webp") {
    return bytes.length > 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
  }
  if (mime === "application/pdf") return bytes.length > 4 && bytes.subarray(0, 4).toString("ascii") === "%PDF";
  return false;
}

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

async function paymentMethodAllowed(name: string, existing = ""): Promise<boolean> {
  if (name.length < 1 || name.length > 40) return false;
  if (existing !== "" && name === existing) return true;
  const rows = await sql<{ id: string }>("select id from payment_methods where name = $1", [name]);
  return rows.length > 0;
}

export async function savePaymentMethod(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 40) return { error: "Enter a card name" };
  if (/\d{12,}/.test(name.replace(/[\s-]/g, ""))) return { error: "Use a card name, not the card number" };

  const existing = await sql<{ id: string }>("select id from payment_methods where lower(name) = lower($1)", [name]);
  if (existing.length > 0) return { error: "That payment method is already saved" };

  await sql(
    `insert into payment_methods (id, name, kind, sort_order)
     values ($1, $2, 'card', (select coalesce(max(sort_order), 0) + 1 from payment_methods))`,
    [`card-${crypto.randomUUID().slice(0, 8)}`, name],
  );
  refresh();
  return {};
}

export async function deletePaymentMethod(id: string): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  if (!idPattern.test(id)) return { error: "Unknown payment method" };
  const rows = await sql<{ id: string }>("delete from payment_methods where id = $1 returning id", [id]);
  if (rows.length === 0) return { error: "Unknown payment method" };
  refresh();
  return {};
}

export async function saveExpense(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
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
  if (!(await paymentMethodAllowed(paymentMethod))) return { error: "Choose a credit card, Zelle, or ACH / wire" };
  if (notes.length > 500) return { error: "Note is too long" };

  let receiptMime: string | null = null;
  let receiptBytes: Buffer | null = null;
  if (receipt instanceof File && receipt.size > 0) {
    if (!receiptTypes.has(receipt.type)) return { error: "Receipt must be a JPEG, PNG, WebP, or PDF" };
    if (receipt.size > 3_500_000) return { error: "Receipt must be under 3.5 MB" };
    receiptBytes = Buffer.from(await receipt.arrayBuffer());
    if (!receiptMatches(receipt.type, receiptBytes)) return { error: "Receipt must be a JPEG, PNG, WebP, or PDF" };
    const stored = await getReceiptStorage();
    if (stored.count >= receiptCountLimit) return { error: "Receipt storage is full" };
    if (stored.bytes + receiptBytes.length > receiptBytesLimit) return { error: "Receipt storage is full" };
    receiptMime = receipt.type;
  }

  await sql(
    `insert into expenses (id, spent_on, vendor, amount_cents, category, payment_method, notes, receipt_mime, receipt_bytes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [`expense-${crypto.randomUUID().slice(0, 8)}`, spentOn, vendor, amountCents, category, paymentMethod, notes, receiptMime, receiptBytes],
  );
  refresh();
  return {};
}

export async function updateExpense(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  const id = String(formData.get("id") ?? "");
  const spentOn = parseDay(String(formData.get("spentOn") ?? ""));
  const vendor = String(formData.get("vendor") ?? "").trim();
  const amountCents = parseAmountCents(String(formData.get("amount") ?? ""));
  const category = String(formData.get("category") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const receipt = formData.get("receipt");
  const removeReceipt = String(formData.get("removeReceipt") ?? "") === "yes";

  if (!idPattern.test(id)) return { error: "Unknown expense" };
  if (!spentOn) return { error: "Enter the expense date" };
  if (vendor.length < 1 || vendor.length > 80) return { error: "Enter a vendor" };
  if (amountCents === null) return { error: "Enter an amount in dollars" };
  if (!expenseCategories.has(category)) return { error: "Choose a category" };
  const existingMethod = await sql<{ payment_method: string }>("select payment_method from expenses where id = $1", [id]);
  if (existingMethod.length === 0) return { error: "Unknown expense" };
  if (!(await paymentMethodAllowed(paymentMethod, existingMethod[0]?.payment_method ?? ""))) {
    return { error: "Choose a credit card, Zelle, or ACH / wire" };
  }
  if (notes.length > 500) return { error: "Note is too long" };

  const existingBytes = await getExpenseReceiptSize(id);
  if (existingBytes === null) return { error: "Unknown expense" };

  let receiptMime: string | null | undefined;
  let receiptBytes: Buffer | null | undefined;
  if (receipt instanceof File && receipt.size > 0) {
    if (!receiptTypes.has(receipt.type)) return { error: "Receipt must be a JPEG, PNG, WebP, or PDF" };
    if (receipt.size > 3_500_000) return { error: "Receipt must be under 3.5 MB" };
    receiptBytes = Buffer.from(await receipt.arrayBuffer());
    if (!receiptMatches(receipt.type, receiptBytes)) return { error: "Receipt must be a JPEG, PNG, WebP, or PDF" };
    const stored = await getReceiptStorage();
    const nextCount = stored.count + (existingBytes > 0 ? 0 : 1);
    const nextBytes = stored.bytes - existingBytes + receiptBytes.length;
    if (nextCount > receiptCountLimit) return { error: "Receipt storage is full" };
    if (nextBytes > receiptBytesLimit) return { error: "Receipt storage is full" };
    receiptMime = receipt.type;
  } else if (removeReceipt) {
    receiptMime = null;
    receiptBytes = null;
  }

  const rows =
    receiptMime === undefined
      ? await sql<{ id: string }>(
          `update expenses
           set spent_on = $2, vendor = $3, amount_cents = $4, category = $5, payment_method = $6, notes = $7
           where id = $1
           returning id`,
          [id, spentOn, vendor, amountCents, category, paymentMethod, notes],
        )
      : await sql<{ id: string }>(
          `update expenses
           set spent_on = $2, vendor = $3, amount_cents = $4, category = $5, payment_method = $6, notes = $7,
               receipt_mime = $8, receipt_bytes = $9
           where id = $1
           returning id`,
          [id, spentOn, vendor, amountCents, category, paymentMethod, notes, receiptMime, receiptBytes ?? null],
        );
  if (rows.length === 0) return { error: "Unknown expense" };
  refresh();
  return {};
}

export async function deleteExpense(id: string): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  if (!idPattern.test(id)) return { error: "Unknown expense" };
  const rows = await sql<{ id: string }>("delete from expenses where id = $1 returning id", [id]);
  if (rows.length === 0) return { error: "Unknown expense" };
  refresh();
  return {};
}

export async function saveIncome(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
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

export async function updateIncome(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  const id = String(formData.get("id") ?? "");
  const receivedOn = parseDay(String(formData.get("receivedOn") ?? ""));
  const source = String(formData.get("source") ?? "");
  const product = String(formData.get("product") ?? "").trim();
  const amountCents = parseAmountCents(String(formData.get("amount") ?? ""));
  const notes = String(formData.get("notes") ?? "").trim();

  if (!idPattern.test(id)) return { error: "Unknown income" };
  if (!receivedOn) return { error: "Enter the income date" };
  if (!incomeSources.has(source)) return { error: "Choose a source" };
  if (product.length > 40) return { error: "Product is too long" };
  if (amountCents === null) return { error: "Enter an amount in dollars" };
  if (notes.length > 500) return { error: "Note is too long" };

  const rows = await sql<{ id: string }>(
    `update income_entries
     set received_on = $2, source = $3, product = $4, amount_cents = $5, notes = $6
     where id = $1
     returning id`,
    [id, receivedOn, source, product, amountCents, notes],
  );
  if (rows.length === 0) return { error: "Unknown income" };
  refresh();
  return {};
}

export async function deleteIncome(id: string): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  if (!idPattern.test(id)) return { error: "Unknown income" };
  const rows = await sql<{ id: string }>("delete from income_entries where id = $1 returning id", [id]);
  if (rows.length === 0) return { error: "Unknown income" };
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
  const denied = await writerError();
  if (denied) return { error: denied };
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
  const denied = await writerError();
  if (denied) throw new Error(denied);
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
  const denied = await writerError();
  if (denied) throw new Error(denied);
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

function reminderFields(formData: FormData): { title: string; dueOn: string; repeatYearly: boolean; remindDays: number; notes: string } | { error: string } {
  const title = String(formData.get("title") ?? "").trim();
  const dueOn = parseDay(String(formData.get("dueOn") ?? ""));
  const repeatYearly = String(formData.get("repeatYearly") ?? "") === "yes";
  const remindDays = Number(String(formData.get("remindDays") ?? ""));
  const notes = String(formData.get("notes") ?? "").trim();

  if (title.length < 1 || title.length > 120) return { error: "Enter the reminder" };
  if (!dueOn) return { error: "Enter the date" };
  if (!Number.isInteger(remindDays) || remindDays < 0 || remindDays > 60) return { error: "Remind between 0 and 60 days before" };
  if (notes.length > 500) return { error: "Note is too long" };
  return { title, dueOn, repeatYearly, remindDays, notes };
}

export async function saveReminder(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  const fields = reminderFields(formData);
  if ("error" in fields) return fields;

  await sql(
    `insert into reminders (id, title, due_on, repeat_yearly, remind_days, notes)
     values ($1, $2, $3, $4, $5, $6)`,
    [`reminder-${crypto.randomUUID().slice(0, 8)}`, fields.title, fields.dueOn, fields.repeatYearly, fields.remindDays, fields.notes],
  );
  refresh();
  return {};
}

export async function updateReminder(formData: FormData): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  const id = String(formData.get("id") ?? "");
  if (!idPattern.test(id)) return { error: "Unknown reminder" };
  const fields = reminderFields(formData);
  if ("error" in fields) return fields;

  const rows = await sql<{ id: string }>(
    `update reminders
     set title = $2, due_on = $3, repeat_yearly = $4, remind_days = $5, notes = $6, updated_at = now()
     where id = $1
     returning id`,
    [id, fields.title, fields.dueOn, fields.repeatYearly, fields.remindDays, fields.notes],
  );
  if (rows.length === 0) return { error: "Unknown reminder" };
  refresh();
  return {};
}

export async function deleteReminder(id: string): Promise<{ error?: string }> {
  const denied = await writerError();
  if (denied) return { error: denied };
  if (!idPattern.test(id)) return { error: "Unknown reminder" };
  const rows = await sql<{ id: string }>("delete from reminders where id = $1 returning id", [id]);
  if (rows.length === 0) return { error: "Unknown reminder" };
  refresh();
  return {};
}

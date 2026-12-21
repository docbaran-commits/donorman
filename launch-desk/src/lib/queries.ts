import { sql } from "@/lib/db";
import type { ChecklistItem, Partner, Product, ProductProgress, WorkItem } from "@/lib/types";

export async function getProducts(): Promise<Product[]> {
  return sql<Product>("select * from products order by sort_order");
}

export async function getProduct(id: string): Promise<Product | null> {
  const rows = await sql<Product>("select * from products where id = $1", [id]);
  return rows[0] ?? null;
}

export async function getChecklist(productId?: string): Promise<ChecklistItem[]> {
  if (productId) {
    return sql<ChecklistItem>(
      "select * from checklist_items where product_id = $1 order by sort_order",
      [productId],
    );
  }
  return sql<ChecklistItem>("select * from checklist_items order by sort_order");
}

export async function getWork(productId?: string): Promise<WorkItem[]> {
  if (productId) {
    return sql<WorkItem>("select * from work_items where product_id = $1 order by sort_order", [productId]);
  }
  return sql<WorkItem>("select * from work_items order by sort_order");
}

export async function getPartners(): Promise<Partner[]> {
  return sql<Partner>(
    `select id, name, purpose, site_url, one_password_url, owner,
            to_char(renewal_on, 'YYYY-MM-DD') as renewal_on,
            status, notes, sort_order, updated_at
     from partners
     order by sort_order, name`,
  );
}

export async function getProgress(): Promise<ProductProgress[]> {
  return sql<ProductProgress>(`
    select
      p.*,
      count(c.id) filter (where c.done = false)::int as open_count,
      count(c.id) filter (where c.done = true)::int as done_count,
      count(c.id)::int as total_count
    from products p
    left join checklist_items c on c.product_id = p.id
    group by p.id
    order by p.sort_order
  `);
}

import { requireIdentity } from "../../../../../cursor/identity";
import { getReceipt } from "@/lib/queries";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  if (!/^[a-z0-9-]{1,64}$/.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  const receipt = await getReceipt(id);
  if (!receipt) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(receipt.bytes), {
    headers: {
      "content-type": receipt.mime,
      "cache-control": "private, no-store",
      "content-disposition": "inline",
    },
  });
}

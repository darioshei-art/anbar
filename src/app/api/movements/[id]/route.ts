import { get } from "@/lib/db";
import { bad, idFrom, ok } from "@/lib/api";
import type { Movement } from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  const movement = get<Movement>(
    `SELECT m.*, p.name AS product_name, p.sku AS product_sku, p.unit AS product_unit,
       w.name AS warehouse_name, w2.name AS to_warehouse_name,
       s.name AS supplier_name, c.name AS customer_name
     FROM movements m
     JOIN products p ON p.id = m.product_id
     JOIN warehouses w ON w.id = m.warehouse_id
     LEFT JOIN warehouses w2 ON w2.id = m.to_warehouse_id
     LEFT JOIN suppliers s ON s.id = m.supplier_id
     LEFT JOIN customers c ON c.id = m.customer_id
     WHERE m.id = ?`,
    id
  );
  if (!movement) return bad("گردش پیدا نشد.", 404);
  return ok({ movement });
}

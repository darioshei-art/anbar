import { all } from "@/lib/db";
import { bad, errorMessage, intOrNull, ok, readJson } from "@/lib/api";
import { applyMovement } from "@/lib/movements";
import type { Movement } from "@/lib/types";

export const dynamic = "force-dynamic";

const SQL = `
  SELECT m.*, p.name AS product_name, p.sku AS product_sku, p.unit AS product_unit,
    w.name AS warehouse_name, w2.name AS to_warehouse_name,
    s.name AS supplier_name, c.name AS customer_name
  FROM movements m
  JOIN products p ON p.id = m.product_id
  JOIN warehouses w ON w.id = m.warehouse_id
  LEFT JOIN warehouses w2 ON w2.id = m.to_warehouse_id
  LEFT JOIN suppliers s ON s.id = m.supplier_id
  LEFT JOIN customers c ON c.id = m.customer_id
`;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const where: string[] = [];
  const params: unknown[] = [];

  const type = searchParams.get("type");
  if (type) {
    where.push("m.type = ?");
    params.push(type);
  }
  const productId = intOrNull(searchParams.get("product_id"));
  if (productId) {
    where.push("m.product_id = ?");
    params.push(productId);
  }
  const warehouseId = intOrNull(searchParams.get("warehouse_id"));
  if (warehouseId) {
    where.push("(m.warehouse_id = ? OR m.to_warehouse_id = ?)");
    params.push(warehouseId, warehouseId);
  }
  const from = searchParams.get("from");
  if (from) {
    where.push("date(m.created_at) >= date(?)");
    params.push(from);
  }
  const to = searchParams.get("to");
  if (to) {
    where.push("date(m.created_at) <= date(?)");
    params.push(to);
  }
  const q = (searchParams.get("q") ?? "").trim();
  if (q) {
    where.push("(p.name LIKE ? OR p.sku LIKE ? OR m.reference LIKE ? OR m.note LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  const limitRaw = intOrNull(searchParams.get("limit"));
  const limit = limitRaw && limitRaw > 0 ? Math.min(limitRaw, 1000) : 200;

  const sql = `${SQL} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY m.created_at DESC, m.id DESC LIMIT ?`;
  const movements = all<Movement>(sql, ...params, limit);
  return ok({ movements });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  try {
    const result = applyMovement({
      type: String(body.type ?? ""),
      product_id: Number(body.product_id),
      warehouse_id: Number(body.warehouse_id),
      to_warehouse_id: body.to_warehouse_id === null || body.to_warehouse_id === undefined ? null : Number(body.to_warehouse_id),
      quantity: Number(body.quantity),
      unit_price: body.unit_price === null || body.unit_price === undefined || body.unit_price === "" ? null : Number(body.unit_price),
      reference: body.reference as string | undefined,
      note: body.note as string | undefined,
      supplier_id: body.supplier_id === null || body.supplier_id === undefined || body.supplier_id === "" ? null : Number(body.supplier_id),
      customer_id: body.customer_id === null || body.customer_id === undefined || body.customer_id === "" ? null : Number(body.customer_id),
    });
    return ok({ result }, 201);
  } catch (err) {
    return bad(errorMessage(err));
  }
}

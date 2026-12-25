import { all, get } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const products = all<{
    id: number;
    name: string;
    sku: string;
    unit: string;
    category_name: string | null;
    cost_price: number;
    sale_price: number;
    min_stock: number;
    stock: number;
  }>(
    `SELECT p.id, p.name, p.sku, p.unit, p.cost_price, p.sale_price, p.min_stock,
       c.name AS category_name,
       COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) AS stock
     FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.is_active = 1`
  );

  const withStatus = products.map((p) => ({
    ...p,
    stock: Number(p.stock),
    status: p.stock <= 0 ? "out" : p.stock <= p.min_stock ? "low" : "ok",
    stock_value: Number(p.stock) * p.cost_price,
  }));

  const totalUnits = withStatus.reduce((s, p) => s + p.stock, 0);
  const stockValue = withStatus.reduce((s, p) => s + p.stock_value, 0);
  const saleValue = withStatus.reduce((s, p) => s + p.stock * p.sale_price, 0);
  const lowStock = withStatus
    .filter((p) => p.status !== "ok")
    .sort((a, b) => a.stock - a.min_stock - (b.stock - b.min_stock))
    .slice(0, 8);
  const topProducts = [...withStatus].sort((a, b) => b.stock_value - a.stock_value).slice(0, 5);

  const counts = {
    products: withStatus.length,
    low: withStatus.filter((p) => p.status === "low").length,
    out: withStatus.filter((p) => p.status === "out").length,
    categories: get<{ c: number }>("SELECT COUNT(*) AS c FROM categories")?.c ?? 0,
    warehouses: get<{ c: number }>("SELECT COUNT(*) AS c FROM warehouses")?.c ?? 0,
    suppliers: get<{ c: number }>("SELECT COUNT(*) AS c FROM suppliers")?.c ?? 0,
    customers: get<{ c: number }>("SELECT COUNT(*) AS c FROM customers")?.c ?? 0,
    todayMovements: get<{ c: number }>("SELECT COUNT(*) AS c FROM movements WHERE date(created_at) = date('now')")?.c ?? 0,
  };

  const byWarehouse = all(
    `SELECT w.id, w.name, w.code,
       COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.warehouse_id = w.id), 0) AS units,
       COALESCE((SELECT SUM(s.quantity * p.cost_price) FROM stock s JOIN products p ON p.id = s.product_id WHERE s.warehouse_id = w.id), 0) AS value
     FROM warehouses w ORDER BY units DESC`
  );

  const recent = all(
    `SELECT m.id, m.type, m.quantity, m.created_at, m.reference, m.balance_after,
       p.name AS product_name, p.unit AS product_unit,
       w.name AS warehouse_name, w2.name AS to_warehouse_name
     FROM movements m
     JOIN products p ON p.id = m.product_id
     JOIN warehouses w ON w.id = m.warehouse_id
     LEFT JOIN warehouses w2 ON w2.id = m.to_warehouse_id
     ORDER BY m.created_at DESC, m.id DESC LIMIT 8`
  );

  const rawDaily = all<{ d: string; type: string; q: number }>(
    `SELECT date(created_at) AS d, type, SUM(quantity) AS q FROM movements
     WHERE date(created_at) >= date('now', '-13 days') GROUP BY d, type`
  );
  const map = new Map<string, { in: number; out: number }>();
  for (const r of rawDaily) {
    const item = map.get(r.d) ?? { in: 0, out: 0 };
    if (r.type === "in") item.in = Number(r.q);
    if (r.type === "out") item.out = Number(r.q);
    map.set(r.d, item);
  }
  const daily: { date: string; in: number; out: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    const item = map.get(d) ?? { in: 0, out: 0 };
    daily.push({ date: d, in: item.in, out: item.out });
  }

  return ok({
    counts,
    totals: { totalUnits, stockValue, saleValue },
    lowStock,
    topProducts,
    byWarehouse,
    recent,
    daily,
  });
}

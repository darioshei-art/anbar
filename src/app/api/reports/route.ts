import { all, get } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

function today(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const to = searchParams.get("to") || today();
  const from = searchParams.get("from") || today(-29);

  const flow = all<{ type: string; c: number; q: number; amount: number }>(
    `SELECT type, COUNT(*) AS c, COALESCE(SUM(quantity), 0) AS q, COALESCE(SUM(quantity * unit_price), 0) AS amount
     FROM movements WHERE date(created_at) BETWEEN date(?) AND date(?) GROUP BY type`,
    from,
    to
  );
  const totals = {
    inQty: 0,
    inAmount: 0,
    outQty: 0,
    outAmount: 0,
    transferQty: 0,
    transferCount: 0,
    adjustNet: 0,
    adjustCount: 0,
    movements: 0,
  };
  for (const f of flow) {
    totals.movements += Number(f.c);
    if (f.type === "in") {
      totals.inQty = Number(f.q);
      totals.inAmount = Number(f.amount);
    } else if (f.type === "out") {
      totals.outQty = Number(f.q);
      totals.outAmount = Number(f.amount);
    } else if (f.type === "transfer") {
      totals.transferQty = Number(f.q);
      totals.transferCount = Number(f.c);
    } else if (f.type === "adjust") {
      totals.adjustNet = Number(f.q);
      totals.adjustCount = Number(f.c);
    }
  }

  const perProduct = all<{
    id: number;
    sku: string;
    name: string;
    unit: string;
    category_name: string | null;
    cost_price: number;
    sale_price: number;
    stock: number;
    min_stock: number;
    in_qty: number;
    in_amount: number;
    out_qty: number;
    out_amount: number;
    adjust_qty: number;
    transfer_qty: number;
  }>(
    `SELECT p.id, p.sku, p.name, p.unit, p.cost_price, p.sale_price, p.min_stock, c.name AS category_name,
       COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) AS stock,
       COALESCE(SUM(CASE WHEN m.type = 'in' THEN m.quantity ELSE 0 END), 0) AS in_qty,
       COALESCE(SUM(CASE WHEN m.type = 'in' THEN m.quantity * m.unit_price ELSE 0 END), 0) AS in_amount,
       COALESCE(SUM(CASE WHEN m.type = 'out' THEN m.quantity ELSE 0 END), 0) AS out_qty,
       COALESCE(SUM(CASE WHEN m.type = 'out' THEN m.quantity * m.unit_price ELSE 0 END), 0) AS out_amount,
       COALESCE(SUM(CASE WHEN m.type = 'adjust' THEN m.quantity ELSE 0 END), 0) AS adjust_qty,
       COALESCE(SUM(CASE WHEN m.type = 'transfer' THEN m.quantity ELSE 0 END), 0) AS transfer_qty
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN movements m ON m.product_id = p.id AND date(m.created_at) BETWEEN date(?) AND date(?)
     WHERE p.is_active = 1
     GROUP BY p.id
     ORDER BY p.name COLLATE NOCASE`,
    from,
    to
  );

  const stockByWarehouse = all(
    `SELECT w.id, w.name, w.code,
       COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.warehouse_id = w.id), 0) AS units,
       COALESCE((SELECT SUM(s.quantity * p.cost_price) FROM stock s JOIN products p ON p.id = s.product_id WHERE s.warehouse_id = w.id), 0) AS value
     FROM warehouses w ORDER BY w.name COLLATE NOCASE`
  );

  const valuation = all(
    `SELECT w.name AS warehouse_name, p.sku, p.name AS product_name, c.name AS category_name,
       s.quantity, p.unit, p.cost_price, s.quantity * p.cost_price AS value
     FROM stock s
     JOIN products p ON p.id = s.product_id
     JOIN warehouses w ON w.id = s.warehouse_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE s.quantity > 0
     ORDER BY w.name, p.name COLLATE NOCASE`
  );

  const lowStock = all(
    `SELECT p.id, p.sku, p.name, p.unit, p.min_stock, c.name AS category_name,
       COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) AS stock
     FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.is_active = 1
       AND COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) <= p.min_stock
     ORDER BY (COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) - p.min_stock) ASC`
  );

  const rawDaily = all<{ d: string; type: string; q: number; amount: number }>(
    `SELECT date(created_at) AS d, type, SUM(quantity) AS q, SUM(quantity * unit_price) AS amount
     FROM movements WHERE date(created_at) BETWEEN date(?) AND date(?) GROUP BY d, type`,
    from,
    to
  );
  const map = new Map<string, { inQty: number; outQty: number; inAmount: number; outAmount: number }>();
  for (const r of rawDaily) {
    const item = map.get(r.d) ?? { inQty: 0, outQty: 0, inAmount: 0, outAmount: 0 };
    if (r.type === "in") {
      item.inQty = Number(r.q);
      item.inAmount = Number(r.amount);
    }
    if (r.type === "out") {
      item.outQty = Number(r.q);
      item.outAmount = Number(r.amount);
    }
    map.set(r.d, item);
  }
  const daily: { date: string; inQty: number; outQty: number; inAmount: number; outAmount: number }[] = [];
  const start = new Date(from + "T00:00:00Z").getTime();
  const end = new Date(to + "T00:00:00Z").getTime();
  const days = Math.min(120, Math.max(1, Math.round((end - start) / 86400000) + 1));
  for (let i = 0; i < days; i++) {
    const d = new Date(start + i * 86400000).toISOString().slice(0, 10);
    daily.push({ date: d, ...(map.get(d) ?? { inQty: 0, outQty: 0, inAmount: 0, outAmount: 0 }) });
  }

  const stockTotals = {
    units: perProduct.reduce((s, p) => s + Number(p.stock), 0),
    value: perProduct.reduce((s, p) => s + Number(p.stock) * p.cost_price, 0),
    saleValue: perProduct.reduce((s, p) => s + Number(p.stock) * Number(p.sale_price), 0),
  };
  const totalProducts = get<{ c: number }>("SELECT COUNT(*) AS c FROM products WHERE is_active = 1")?.c ?? 0;

  return ok({ range: { from, to }, totals, perProduct, stockByWarehouse, valuation, lowStock, daily, stockTotals, totalProducts });
}

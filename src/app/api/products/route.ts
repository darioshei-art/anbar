import { all, get, run } from "@/lib/db";
import { bad, errorMessage, intOrNull, nonNegInt, ok, readJson, str } from "@/lib/api";
import { applyMovement } from "@/lib/movements";
import type { Product } from "@/lib/types";

export const dynamic = "force-dynamic";

const BASE_SQL = `
  SELECT p.*, c.name AS category_name,
    COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) AS stock
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
`;

function withStatus(rows: Product[]): Product[] {
  return rows.map((p) => {
    const stock = Number(p.stock ?? 0);
    p.stock = stock;
    p.stock_value = stock * p.cost_price;
    p.status = stock <= 0 ? "out" : stock <= p.min_stock ? "low" : "ok";
    return p;
  });
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const category = searchParams.get("category");
  const status = searchParams.get("status");
  const warehouse = searchParams.get("warehouse");
  const includeInactive = searchParams.get("all") === "1";

  let rows = all<Product>(BASE_SQL + " ORDER BY p.name COLLATE NOCASE");
  rows = withStatus(rows);

  if (!includeInactive) rows = rows.filter((p) => p.is_active === 1);
  if (q) {
    rows = rows.filter((p) =>
      [p.name, p.sku, p.barcode, p.category_name ?? ""].some((v) => String(v).toLowerCase().includes(q))
    );
  }
  if (category) rows = rows.filter((p) => String(p.category_id) === category);
  if (status) rows = rows.filter((p) => p.status === status);

  if (warehouse) {
    const stockRows = all<{ product_id: number; quantity: number }>(
      "SELECT product_id, quantity FROM stock WHERE warehouse_id = ?",
      Number(warehouse)
    );
    const map = new Map(stockRows.map((s) => [s.product_id, s.quantity]));
    rows = rows.map((p) => {
      const stock = map.get(p.id) ?? 0;
      return {
        ...p,
        stock,
        stock_value: stock * p.cost_price,
        status: stock <= 0 ? "out" : stock <= p.min_stock ? "low" : "ok",
      };
    });
  }

  return ok({ products: rows });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  try {
    const name = str(body.name, 160);
    const sku = str(body.sku, 60).toUpperCase();
    if (!name) return bad("نام کالا الزامی است.");
    if (!sku) return bad("کد کالا (SKU) الزامی است.");
    const dup = get<{ id: number }>("SELECT id FROM products WHERE sku = ?", sku);
    if (dup) return bad("این کد کالا قبلاً ثبت شده است.");

    const categoryId = intOrNull(body.category_id);
    if (categoryId && !get("SELECT id FROM categories WHERE id = ?", categoryId)) {
      return bad("دسته‌بندی انتخاب‌شده پیدا نشد.");
    }

    const res = run(
      `INSERT INTO products (sku, barcode, name, description, category_id, unit, cost_price, sale_price, min_stock, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      sku,
      str(body.barcode, 60),
      name,
      str(body.description, 1000),
      categoryId,
      str(body.unit, 30) || "عدد",
      nonNegInt(body.cost_price),
      nonNegInt(body.sale_price),
      nonNegInt(body.min_stock),
      body.is_active === 0 ? 0 : 1
    );
    const id = Number(res.lastInsertRowid);

    const initialStock = nonNegInt(body.initial_stock);
    if (initialStock > 0) {
      const warehouseId = intOrNull(body.warehouse_id);
      if (!warehouseId) {
        run("DELETE FROM products WHERE id = ?", id);
        return bad("برای ثبت موجودی اولیه، انبار را انتخاب کنید.");
      }
      try {
        applyMovement({
          type: "in",
          product_id: id,
          warehouse_id: warehouseId,
          quantity: initialStock,
          unit_price: nonNegInt(body.cost_price),
          reference: "INIT",
          note: "موجودی اولیه",
        });
      } catch (err) {
        run("DELETE FROM products WHERE id = ?", id);
        return bad(errorMessage(err));
      }
    }

    const product = get<Product>(BASE_SQL + " WHERE p.id = ?", id);
    return ok({ product }, 201);
  } catch (err) {
    return bad(errorMessage(err));
  }
}

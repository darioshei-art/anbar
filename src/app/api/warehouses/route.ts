import { all, get, run } from "@/lib/db";
import { bad, errorMessage, ok, readJson, str } from "@/lib/api";
import type { Warehouse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const warehouses = all<Warehouse>(
    `SELECT w.*,
       COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.warehouse_id = w.id), 0) AS stock_units,
       COALESCE((SELECT SUM(s.quantity * p.cost_price) FROM stock s JOIN products p ON p.id = s.product_id WHERE s.warehouse_id = w.id), 0) AS stock_value,
       COALESCE((SELECT COUNT(*) FROM stock s WHERE s.warehouse_id = w.id AND s.quantity > 0), 0) AS product_count
     FROM warehouses w ORDER BY w.is_default DESC, w.name COLLATE NOCASE`
  );
  return ok({ warehouses });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  const name = str(body.name, 120);
  const code = str(body.code, 30).toUpperCase();
  if (!name) return bad("نام انبار الزامی است.");
  if (!code) return bad("کد انبار الزامی است.");
  try {
    if (get("SELECT id FROM warehouses WHERE code = ?", code)) return bad("این کد انبار قبلاً ثبت شده است.");
    const isDefault = body.is_default === true || body.is_default === 1 ? 1 : 0;
    if (isDefault) run("UPDATE warehouses SET is_default = 0");
    const res = run(
      "INSERT INTO warehouses (name, code, address, manager, is_default) VALUES (?, ?, ?, ?, ?)",
      name,
      code,
      str(body.address, 300),
      str(body.manager, 120),
      isDefault
    );
    return ok({ id: Number(res.lastInsertRowid) }, 201);
  } catch (err) {
    return bad(errorMessage(err));
  }
}

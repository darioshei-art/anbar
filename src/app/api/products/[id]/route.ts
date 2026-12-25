import { all, get, run } from "@/lib/db";
import { bad, errorMessage, idFrom, intOrNull, nonNegInt, ok, readJson, str } from "@/lib/api";
import type { Product } from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  const product = get<Product>(
    `SELECT p.*, c.name AS category_name,
       COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) AS stock
     FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
    id
  );
  if (!product) return bad("کالا پیدا نشد.", 404);
  const byWarehouse = all(
    `SELECT w.name AS warehouse_name, s.quantity FROM stock s JOIN warehouses w ON w.id = s.warehouse_id
     WHERE s.product_id = ? ORDER BY w.name`,
    id
  );
  return ok({ product, stockByWarehouse: byWarehouse });
}

export async function PUT(req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  const existing = get<Product>("SELECT * FROM products WHERE id = ?", id);
  if (!existing) return bad("کالا پیدا نشد.", 404);

  const body = await readJson(req);
  try {
    const name = str(body.name, 160);
    const sku = str(body.sku, 60).toUpperCase();
    if (!name) return bad("نام کالا الزامی است.");
    if (!sku) return bad("کد کالا (SKU) الزامی است.");
    const dup = get<{ id: number }>("SELECT id FROM products WHERE sku = ? AND id <> ?", sku, id);
    if (dup) return bad("این کد کالا قبلاً ثبت شده است.");

    const categoryId = intOrNull(body.category_id);
    if (categoryId && !get("SELECT id FROM categories WHERE id = ?", categoryId)) {
      return bad("دسته‌بندی انتخاب‌شده پیدا نشد.");
    }

    run(
      `UPDATE products SET sku = ?, barcode = ?, name = ?, description = ?, category_id = ?, unit = ?,
         cost_price = ?, sale_price = ?, min_stock = ?, is_active = ? WHERE id = ?`,
      sku,
      str(body.barcode, 60),
      name,
      str(body.description, 1000),
      categoryId,
      str(body.unit, 30) || "عدد",
      nonNegInt(body.cost_price),
      nonNegInt(body.sale_price),
      nonNegInt(body.min_stock),
      body.is_active === 0 || body.is_active === false ? 0 : 1,
      id
    );

    const product = get<Product>(
      `SELECT p.*, c.name AS category_name,
         COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) AS stock
       FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
      id
    );
    return ok({ product });
  } catch (err) {
    return bad(errorMessage(err));
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  const existing = get<Product>("SELECT * FROM products WHERE id = ?", id);
  if (!existing) return bad("کالا پیدا نشد.", 404);

  const stock = get<{ q: number }>("SELECT COALESCE(SUM(quantity), 0) AS q FROM stock WHERE product_id = ?", id);
  if ((stock?.q ?? 0) > 0) {
    return bad("این کالا موجودی دارد. ابتدا موجودی آن را صفر کنید یا کالا را غیرفعال کنید.", 409);
  }
  const moves = get<{ c: number }>("SELECT COUNT(*) AS c FROM movements WHERE product_id = ?", id);
  if ((moves?.c ?? 0) > 0) {
    return bad("این کالا سابقه گردش دارد و قابل حذف نیست. می‌توانید آن را غیرفعال کنید.", 409);
  }
  run("DELETE FROM stock WHERE product_id = ?", id);
  run("DELETE FROM products WHERE id = ?", id);
  return ok({ deleted: true });
}

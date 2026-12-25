import { get, run } from "@/lib/db";
import { bad, errorMessage, idFrom, ok, readJson, str } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  if (!get("SELECT id FROM warehouses WHERE id = ?", id)) return bad("انبار پیدا نشد.", 404);
  const body = await readJson(req);
  const name = str(body.name, 120);
  const code = str(body.code, 30).toUpperCase();
  if (!name) return bad("نام انبار الزامی است.");
  if (!code) return bad("کد انبار الزامی است.");
  try {
    if (get("SELECT id FROM warehouses WHERE code = ? AND id <> ?", code, id)) {
      return bad("این کد انبار قبلاً ثبت شده است.");
    }
    const isDefault = body.is_default === true || body.is_default === 1 ? 1 : 0;
    if (isDefault) run("UPDATE warehouses SET is_default = 0");
    run(
      "UPDATE warehouses SET name = ?, code = ?, address = ?, manager = ?, is_default = ? WHERE id = ?",
      name,
      code,
      str(body.address, 300),
      str(body.manager, 120),
      isDefault,
      id
    );
    return ok({ updated: true });
  } catch (err) {
    return bad(errorMessage(err));
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  if (!get("SELECT id FROM warehouses WHERE id = ?", id)) return bad("انبار پیدا نشد.", 404);

  const stock = get<{ q: number }>("SELECT COALESCE(SUM(quantity), 0) AS q FROM stock WHERE warehouse_id = ?", id);
  if ((stock?.q ?? 0) > 0) return bad("این انبار موجودی دارد و قابل حذف نیست.", 409);
  const moves = get<{ c: number }>(
    "SELECT COUNT(*) AS c FROM movements WHERE warehouse_id = ? OR to_warehouse_id = ?",
    id,
    id
  );
  if ((moves?.c ?? 0) > 0) return bad("این انبار سابقه گردش دارد و قابل حذف نیست.", 409);

  run("DELETE FROM stock WHERE warehouse_id = ?", id);
  run("DELETE FROM warehouses WHERE id = ?", id);
  const remaining = get<{ c: number }>("SELECT COUNT(*) AS c FROM warehouses");
  if ((remaining?.c ?? 0) > 0 && !get("SELECT id FROM warehouses WHERE is_default = 1")) {
    run("UPDATE warehouses SET is_default = 1 WHERE id = (SELECT MIN(id) FROM warehouses)");
  }
  return ok({ deleted: true });
}

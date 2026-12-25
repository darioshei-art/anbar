import { get, run } from "@/lib/db";
import { bad, errorMessage, idFrom, ok, readJson, str } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  if (!get("SELECT id FROM categories WHERE id = ?", id)) return bad("دسته‌بندی پیدا نشد.", 404);
  const body = await readJson(req);
  const name = str(body.name, 100);
  if (!name) return bad("نام دسته‌بندی الزامی است.");
  try {
    if (get("SELECT id FROM categories WHERE name = ? AND id <> ?", name, id)) {
      return bad("این دسته‌بندی قبلاً ثبت شده است.");
    }
    run("UPDATE categories SET name = ?, description = ? WHERE id = ?", name, str(body.description, 500), id);
    return ok({ updated: true });
  } catch (err) {
    return bad(errorMessage(err));
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  if (!get("SELECT id FROM categories WHERE id = ?", id)) return bad("دسته‌بندی پیدا نشد.", 404);
  const products = get<{ c: number }>("SELECT COUNT(*) AS c FROM products WHERE category_id = ?", id);
  if ((products?.c ?? 0) > 0) {
    return bad("این دسته‌بندی کالا دارد. ابتدا کالاها را به دسته دیگری منتقل کنید.", 409);
  }
  run("DELETE FROM categories WHERE id = ?", id);
  return ok({ deleted: true });
}

import { all, get, run } from "@/lib/db";
import { bad, errorMessage, ok, readJson, str } from "@/lib/api";
import type { Category } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const categories = all<Category>(
    `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
     FROM categories c ORDER BY c.name COLLATE NOCASE`
  );
  return ok({ categories });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  const name = str(body.name, 100);
  if (!name) return bad("نام دسته‌بندی الزامی است.");
  try {
    if (get("SELECT id FROM categories WHERE name = ?", name)) return bad("این دسته‌بندی قبلاً ثبت شده است.");
    const res = run("INSERT INTO categories (name, description) VALUES (?, ?)", name, str(body.description, 500));
    return ok({ id: Number(res.lastInsertRowid) }, 201);
  } catch (err) {
    return bad(errorMessage(err));
  }
}

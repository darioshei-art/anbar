const BOM = "\uFEFF";

function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function csv(rows: unknown[][]): string {
  return BOM + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // lazy import so node:sqlite is only loaded at request time
  const { all } = await import("@/lib/db");
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "products";
  const statusLabel: Record<string, string> = { ok: "موجود", low: "کمبود موجودی", out: "ناموجود" };
  const typeLabel: Record<string, string> = { in: "ورود کالا", out: "خروج کالا", transfer: "انتقال", adjust: "تعدیل شمارش" };

  let rows: unknown[][] = [];
  let filename = "export.csv";

  if (type === "products" || type === "lowstock") {
    type ProdRow = {
      id: number;
      sku: string;
      barcode: string;
      name: string;
      category_name: string | null;
      unit: string;
      cost_price: number;
      sale_price: number;
      stock: number;
      min_stock: number;
      is_active: number;
    };
    const products = all<ProdRow>(
      `SELECT p.*, c.name AS category_name,
         COALESCE((SELECT SUM(s.quantity) FROM stock s WHERE s.product_id = p.id), 0) AS stock
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       ORDER BY p.name COLLATE NOCASE`
    );
    const enriched = products.map((p) => {
      const stock = Number(p.stock);
      const min = Number(p.min_stock);
      const status: "ok" | "low" | "out" = stock <= 0 ? "out" : stock <= min ? "low" : "ok";
      return { ...p, stock, status };
    });
    const list = type === "lowstock" ? enriched.filter((p) => p.status !== "ok") : enriched;
    filename = type === "lowstock" ? "low-stock.csv" : "products.csv";
    rows = [
      ["کد کالا", "بارکد", "نام کالا", "دسته‌بندی", "واحد", "قیمت خرید (تومان)", "قیمت فروش (تومان)", "موجودی", "حداقل موجودی", "وضعیت", "ارزش موجودی (تومان)", "فعال"],
      ...list.map((p) => [
        p.sku,
        p.barcode,
        p.name,
        p.category_name ?? "",
        p.unit,
        p.cost_price,
        p.sale_price,
        p.stock,
        p.min_stock,
        statusLabel[String(p.status)],
        Number(p.stock) * Number(p.cost_price),
        Number(p.is_active) ? "بله" : "خیر",
      ]),
    ];
  } else if (type === "stock") {
    const list = all<Record<string, unknown>>(
      `SELECT w.name AS warehouse_name, w.code AS warehouse_code, p.sku, p.name AS product_name,
         c.name AS category_name, p.unit, s.quantity, p.cost_price, s.quantity * p.cost_price AS value
       FROM stock s
       JOIN products p ON p.id = s.product_id
       JOIN warehouses w ON w.id = s.warehouse_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE s.quantity <> 0
       ORDER BY w.name, p.name COLLATE NOCASE`
    );
    filename = "stock.csv";
    rows = [
      ["انبار", "کد انبار", "کد کالا", "نام کالا", "دسته‌بندی", "واحد", "تعداد", "قیمت خرید (تومان)", "ارزش (تومان)"],
      ...list.map((r) => [
        r.warehouse_name,
        r.warehouse_code,
        r.sku,
        r.product_name,
        r.category_name ?? "",
        r.unit,
        r.quantity,
        r.cost_price,
        r.value,
      ]),
    ];
  } else if (type === "movements") {
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const where: string[] = [];
    const params: unknown[] = [];
    if (from) {
      where.push("date(m.created_at) >= date(?)");
      params.push(from);
    }
    if (to) {
      where.push("date(m.created_at) <= date(?)");
      params.push(to);
    }
    const list = all<Record<string, unknown>>(
      `SELECT m.*, p.name AS product_name, p.sku AS product_sku, p.unit AS product_unit,
         w.name AS warehouse_name, w2.name AS to_warehouse_name, s.name AS supplier_name, c.name AS customer_name
       FROM movements m
       JOIN products p ON p.id = m.product_id
       JOIN warehouses w ON w.id = m.warehouse_id
       LEFT JOIN warehouses w2 ON w2.id = m.to_warehouse_id
       LEFT JOIN suppliers s ON s.id = m.supplier_id
       LEFT JOIN customers c ON c.id = m.customer_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY m.created_at DESC, m.id DESC`,
      ...params
    );
    filename = "movements.csv";
    rows = [
      ["تاریخ", "نوع گردش", "کد کالا", "نام کالا", "انبار", "انبار مقصد", "تعداد", "واحد", "قیمت واحد (تومان)", "مبلغ (تومان)", "شماره سند", "طرف حساب", "یادداشت", "موجودی پس از گردش"],
      ...list.map((m) => [
        m.created_at,
        typeLabel[String(m.type)],
        m.product_sku,
        m.product_name,
        m.warehouse_name,
        m.to_warehouse_name ?? "",
        m.quantity,
        m.product_unit,
        m.unit_price,
        Number(m.quantity) * Number(m.unit_price),
        m.reference,
        m.supplier_name ?? m.customer_name ?? "",
        m.note ?? "",
        m.balance_after,
      ]),
    ];
  } else {
    return new Response(JSON.stringify({ error: "نوع خروجی نامعتبر است." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(csv(rows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

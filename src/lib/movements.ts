import { db, get, run } from "./db";
import type { MovementType } from "./types";

export interface MovementInput {
  type: string;
  product_id: number;
  warehouse_id: number;
  to_warehouse_id?: number | null;
  quantity: number;
  unit_price?: number | null;
  reference?: string | null;
  note?: string | null;
  supplier_id?: number | null;
  customer_id?: number | null;
  created_at?: string | null;
}

interface ProductRow {
  id: number;
  name: string;
  cost_price: number;
  sale_price: number;
}

const TYPES: MovementType[] = ["in", "out", "transfer", "adjust"];
const REF_PREFIX: Record<MovementType, string> = { in: "PO", out: "INV", transfer: "TR", adjust: "ADJ" };

function stockOf(productId: number, warehouseId: number): number {
  const row = get<{ quantity: number }>(
    "SELECT quantity FROM stock WHERE product_id = ? AND warehouse_id = ?",
    productId,
    warehouseId
  );
  return row?.quantity ?? 0;
}

function setStock(productId: number, warehouseId: number, quantity: number): void {
  run(
    `INSERT INTO stock (product_id, warehouse_id, quantity) VALUES (?, ?, ?)
     ON CONFLICT(product_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity`,
    productId,
    warehouseId,
    quantity
  );
}

function cleanInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : Number.NaN;
}

/**
 * Validate and apply a stock movement. Returns the created movement row.
 * Throws Error with a Persian message when validation fails.
 */
export function applyMovement(input: MovementInput) {
  const type = String(input.type) as MovementType;
  if (!TYPES.includes(type)) throw new Error("نوع گردش نامعتبر است.");

  const productId = Number(input.product_id);
  const warehouseId = Number(input.warehouse_id);
  const product = get<ProductRow>("SELECT id, name, cost_price, sale_price FROM products WHERE id = ?", productId);
  if (!product) throw new Error("کالای انتخاب‌شده پیدا نشد.");
  const warehouse = get<{ id: number }>("SELECT id FROM warehouses WHERE id = ?", warehouseId);
  if (!warehouse) throw new Error("انبار انتخاب‌شده پیدا نشد.");

  const quantity = cleanInt(input.quantity);
  if (quantity === null || Number.isNaN(quantity)) throw new Error("تعداد را وارد کنید.");
  if (type !== "adjust" && quantity <= 0) throw new Error("تعداد باید بزرگ‌تر از صفر باشد.");
  if (type === "adjust" && quantity < 0) throw new Error("موجودی واقعی نمی‌تواند منفی باشد.");

  const unitPrice = cleanInt(input.unit_price) ?? (type === "out" ? product.sale_price : product.cost_price);
  if (Number.isNaN(unitPrice) || unitPrice < 0) throw new Error("قیمت واحد نامعتبر است.");

  let toWarehouseId: number | null = null;
  if (type === "transfer") {
    toWarehouseId = cleanInt(input.to_warehouse_id);
    if (!toWarehouseId) throw new Error("انبار مقصد را انتخاب کنید.");
    if (toWarehouseId === warehouseId) throw new Error("انبار مبدأ و مقصد نباید یکی باشند.");
    const dest = get<{ id: number }>("SELECT id FROM warehouses WHERE id = ?", toWarehouseId);
    if (!dest) throw new Error("انبار مقصد پیدا نشد.");
  }

  const supplierId = cleanInt(input.supplier_id);
  const customerId = cleanInt(input.customer_id);
  const note = String(input.note ?? "").trim();
  let reference = String(input.reference ?? "").trim();
  if (!reference) reference = `${REF_PREFIX[type]}-${String(Date.now()).slice(-6)}`;

  let balanceAfter: number;
  let storedQty = quantity;

  db.exec("BEGIN");
  try {
    const current = stockOf(productId, warehouseId);
    if (type === "in") {
      balanceAfter = current + quantity;
      setStock(productId, warehouseId, balanceAfter);
    } else if (type === "out") {
      if (current < quantity) throw new Error(`موجودی کافی نیست. موجودی فعلی: ${current}`);
      balanceAfter = current - quantity;
      setStock(productId, warehouseId, balanceAfter);
    } else if (type === "transfer") {
      if (current < quantity) throw new Error(`موجودی کافی در انبار مبدأ نیست. موجودی فعلی: ${current}`);
      balanceAfter = current - quantity;
      setStock(productId, warehouseId, balanceAfter);
      setStock(productId, toWarehouseId!, stockOf(productId, toWarehouseId!) + quantity);
    } else {
      storedQty = quantity - current;
      if (storedQty === 0) throw new Error("موجودی شمارش‌شده با موجودی فعلی برابر است.");
      balanceAfter = quantity;
      setStock(productId, warehouseId, balanceAfter);
    }

    const createdAt = input.created_at?.trim() || null;
    const res = run(
      `INSERT INTO movements (type, product_id, warehouse_id, to_warehouse_id, quantity, unit_price, reference, note, supplier_id, customer_id, balance_after, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
      type,
      productId,
      warehouseId,
      toWarehouseId,
      storedQty,
      unitPrice,
      reference,
      note,
      type === "in" ? supplierId : null,
      type === "out" ? customerId : null,
      balanceAfter,
      createdAt
    );
    db.exec("COMMIT");
    return { id: Number(res.lastInsertRowid), balance_after: balanceAfter, quantity: storedQty, reference };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

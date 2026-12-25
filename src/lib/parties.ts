import { all, get, run } from "./db";
import type { Party } from "./types";
import { str } from "./api";

export type PartyTable = "suppliers" | "customers";

const COLUMN: Record<PartyTable, string> = { suppliers: "supplier_id", customers: "customer_id" };

export function listParties(table: PartyTable): Party[] {
  return all<Party>(
    `SELECT p.*, (SELECT COUNT(*) FROM movements m WHERE m.${COLUMN[table]} = p.id) AS movement_count
     FROM ${table} p ORDER BY p.name COLLATE NOCASE`
  );
}

function partyFields(body: Record<string, unknown>) {
  return {
    name: str(body.name, 120),
    contact: str(body.contact, 120),
    phone: str(body.phone, 40),
    email: str(body.email, 120),
    address: str(body.address, 300),
  };
}

export function createParty(table: PartyTable, body: Record<string, unknown>) {
  const f = partyFields(body);
  if (!f.name) throw new Error(table === "suppliers" ? "نام تأمین‌کننده الزامی است." : "نام مشتری الزامی است.");
  const res = run(
    `INSERT INTO ${table} (name, contact, phone, email, address) VALUES (?, ?, ?, ?, ?)`,
    f.name,
    f.contact,
    f.phone,
    f.email,
    f.address
  );
  return { id: Number(res.lastInsertRowid) };
}

export function updateParty(table: PartyTable, id: number, body: Record<string, unknown>) {
  const f = partyFields(body);
  if (!f.name) throw new Error("نام الزامی است.");
  const res = run(
    `UPDATE ${table} SET name = ?, contact = ?, phone = ?, email = ?, address = ? WHERE id = ?`,
    f.name,
    f.contact,
    f.phone,
    f.email,
    f.address,
    id
  );
  if (res.changes === 0) throw new Error("رکورد پیدا نشد.");
}

export function deleteParty(table: PartyTable, id: number): void {
  const used = get<{ c: number }>(`SELECT COUNT(*) AS c FROM movements WHERE ${COLUMN[table]} = ?`, id);
  if ((used?.c ?? 0) > 0) {
    throw new Error("این رکورد در گردش‌های انبار استفاده شده و قابل حذف نیست.");
  }
  const res = run(`DELETE FROM ${table} WHERE id = ?`, id);
  if (res.changes === 0) throw new Error("رکورد پیدا نشد.");
}

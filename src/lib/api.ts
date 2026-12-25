import { NextResponse } from "next/server";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === "object") return body as Record<string, unknown>;
    return {};
  } catch {
    return {};
  }
}

export function str(value: unknown, max = 500): string {
  return String(value ?? "").trim().slice(0, max);
}

export function intOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

export function nonNegInt(value: unknown, fallback = 0): number {
  const n = intOrNull(value);
  if (n === null) return fallback;
  return n < 0 ? 0 : n;
}

export function idFrom(value: string): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    if (err.message.includes("UNIQUE constraint failed: products.sku")) return "این کد کالا قبلاً ثبت شده است.";
    if (err.message.includes("UNIQUE constraint failed: categories.name")) return "این دسته‌بندی قبلاً ثبت شده است.";
    if (err.message.includes("UNIQUE constraint failed: warehouses.code")) return "این کد انبار قبلاً ثبت شده است.";
    return err.message;
  }
  return "خطای ناشناخته";
}

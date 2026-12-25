export const faNum = (n: number | null | undefined): string => {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "۰";
  return new Intl.NumberFormat("fa-IR").format(Number(n));
};

export const faMoney = (n: number | null | undefined): string => `${faNum(Math.round(Number(n ?? 0)))} تومان`;

export const faDate = (value: string | null | undefined): string => {
  if (!value) return "—";
  const normalized = value.includes("T") ? value : value.replace(" ", "T") + "Z";
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" }).format(date);
};

export const faDateTime = (value: string | null | undefined): string => {
  if (!value) return "—";
  const normalized = value.includes("T") ? value : value.replace(" ", "T") + "Z";
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export const movementTypeLabel: Record<string, string> = {
  in: "ورود کالا",
  out: "خروج کالا",
  transfer: "انتقال",
  adjust: "تعدیل شمارش",
};

export const statusLabel: Record<string, string> = {
  ok: "موجود",
  low: "کمبود موجودی",
  out: "ناموجود",
};

export function toToman(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const n = Number(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : 0;
}

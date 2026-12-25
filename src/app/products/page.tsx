"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Modal from "@/components/Modal";
import { api, confirmDelete } from "@/lib/client";
import { faMoney, faNum, statusLabel } from "@/lib/format";
import type { Category, Product, Warehouse } from "@/lib/types";

interface ProductForm {
  id: number | null;
  sku: string;
  barcode: string;
  name: string;
  description: string;
  category_id: string;
  unit: string;
  cost_price: string;
  sale_price: string;
  min_stock: string;
  is_active: boolean;
  initial_stock: string;
  warehouse_id: string;
}

const EMPTY_FORM: ProductForm = {
  id: null,
  sku: "",
  barcode: "",
  name: "",
  description: "",
  category_id: "",
  unit: "عدد",
  cost_price: "",
  sale_price: "",
  min_stock: "",
  is_active: true,
  initial_stock: "",
  warehouse_id: "",
};

const statusBadge: Record<string, string> = { ok: "badge-green", low: "badge-amber", out: "badge-red" };

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showInactive, setShowInactive] = useState(true);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [p, c, w] = await Promise.all([
        api<{ products: Product[] }>("/api/products?all=1"),
        api<{ categories: Category[] }>("/api/categories"),
        api<{ warehouses: Warehouse[] }>("/api/warehouses"),
      ]);
      setProducts(p.products);
      setCategories(c.categories);
      setWarehouses(w.warehouses);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter((p) => {
      if (!showInactive && p.is_active !== 1) return false;
      if (categoryFilter && String(p.category_id) !== categoryFilter) return false;
      if (statusFilter && p.status !== statusFilter) return false;
      if (term) {
        const hay = [p.name, p.sku, p.barcode, p.category_name ?? ""].join(" ").toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [products, q, categoryFilter, statusFilter, showInactive]);

  const summary = useMemo(() => {
    return {
      count: filtered.length,
      units: filtered.reduce((s, p) => s + Number(p.stock ?? 0), 0),
      value: filtered.reduce((s, p) => s + Number(p.stock ?? 0) * p.cost_price, 0),
    };
  }, [filtered]);

  const openCreate = () => {
    const def = warehouses.find((w) => w.is_default === 1) ?? warehouses[0];
    setForm({ ...EMPTY_FORM, warehouse_id: def ? String(def.id) : "" });
    setFormError("");
  };

  const openEdit = (p: Product) => {
    setForm({
      id: p.id,
      sku: p.sku,
      barcode: p.barcode,
      name: p.name,
      description: p.description,
      category_id: p.category_id ? String(p.category_id) : "",
      unit: p.unit,
      cost_price: String(p.cost_price),
      sale_price: String(p.sale_price),
      min_stock: String(p.min_stock),
      is_active: p.is_active === 1,
      initial_stock: "",
      warehouse_id: "",
    });
    setFormError("");
  };

  const setField = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError("");
    const payload = {
      sku: form.sku,
      barcode: form.barcode,
      name: form.name,
      description: form.description,
      category_id: form.category_id || null,
      unit: form.unit,
      cost_price: form.cost_price,
      sale_price: form.sale_price,
      min_stock: form.min_stock,
      is_active: form.is_active ? 1 : 0,
      initial_stock: form.initial_stock,
      warehouse_id: form.warehouse_id || null,
    };
    try {
      if (form.id) {
        await api(`/api/products/${form.id}`, { method: "PUT", body: JSON.stringify(payload) });
        flash("کالا با موفقیت ویرایش شد.");
      } else {
        await api("/api/products", { method: "POST", body: JSON.stringify(payload) });
        flash("کالای جدید ثبت شد.");
      }
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "خطا در ذخیره کالا");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: Product) => {
    try {
      await api(`/api/products/${p.id}`, {
        method: "PUT",
        body: JSON.stringify({
          sku: p.sku,
          barcode: p.barcode,
          name: p.name,
          description: p.description,
          category_id: p.category_id,
          unit: p.unit,
          cost_price: p.cost_price,
          sale_price: p.sale_price,
          min_stock: p.min_stock,
          is_active: p.is_active === 1 ? 0 : 1,
        }),
      });
      flash(p.is_active === 1 ? "کالا غیرفعال شد." : "کالا فعال شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در تغییر وضعیت");
    }
  };

  const remove = async (p: Product) => {
    if (!confirmDelete(`کالای «${p.name}» حذف شود؟ این کار قابل بازگشت نیست.`)) return;
    try {
      await api(`/api/products/${p.id}`, { method: "DELETE" });
      flash("کالا حذف شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف کالا");
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>کالاها</h1>
          <p>مدیریت کالاها، قیمت‌ها، حداقل موجودی و وضعیت هر کالا</p>
        </div>
        <div className="head-actions">
          <a className="btn" href="/api/export?type=products" download>
            ⬇ خروجی CSV
          </a>
          <button className="btn btn-primary" onClick={openCreate}>
            ＋ کالای جدید
          </button>
        </div>
      </div>

      {notice && <div className="alert alert-success">✅ {notice}</div>}
      {error && (
        <div className="alert alert-error">
          ⚠️ {error}
          <button className="btn btn-sm" onClick={() => setError("")} style={{ marginRight: "auto" }}>
            بستن
          </button>
        </div>
      )}

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-body">
          <div className="filter-row">
            <div className="field" style={{ flex: "2 1 240px" }}>
              <label>جستجو</label>
              <input
                className="input"
                placeholder="نام کالا، کد کالا، بارکد یا دسته‌بندی…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="field">
              <label>دسته‌بندی</label>
              <select className="select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="">همه دسته‌ها</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field narrow">
              <label>وضعیت موجودی</label>
              <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">همه</option>
                <option value="ok">موجود</option>
                <option value="low">کمبود موجودی</option>
                <option value="out">ناموجود</option>
              </select>
            </div>
            <div className="field narrow" style={{ flexGrow: 0 }}>
              <label>نمایش</label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.84rem", paddingTop: 8, cursor: "pointer" }}>
                <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
                کالاهای غیرفعال
              </label>
            </div>
          </div>
          <div className="text-muted" style={{ fontSize: "0.8rem", marginTop: 12 }}>
            {faNum(summary.count)} کالا • مجموع موجودی {faNum(summary.units)} واحد • ارزش موجودی {faMoney(summary.value)}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body flush">
          {loading ? (
            <div className="spinner-wrap">
              <div style={{ textAlign: "center" }}>
                <div className="spinner" style={{ margin: "0 auto 10px" }} />
                در حال بارگذاری…
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty">
              <div className="big">📦</div>
              {products.length === 0 ? "هنوز کالایی ثبت نشده است. اولین کالا را اضافه کنید." : "کالایی با این فیلترها پیدا نشد."}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>کالا</th>
                    <th>دسته‌بندی</th>
                    <th className="num">قیمت خرید</th>
                    <th className="num">قیمت فروش</th>
                    <th className="num">موجودی</th>
                    <th className="num">حداقل</th>
                    <th>وضعیت</th>
                    <th className="num">ارزش موجودی</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id} style={{ opacity: p.is_active === 1 ? 1 : 0.55 }}>
                      <td>
                        <div className="cell-main">
                          {p.name}
                          {p.is_active !== 1 && (
                            <span className="badge badge-slate" style={{ marginRight: 6 }}>
                              غیرفعال
                            </span>
                          )}
                        </div>
                        <div className="cell-sub mono">
                          {p.sku}
                          {p.barcode ? ` • ${p.barcode}` : ""}
                        </div>
                      </td>
                      <td>{p.category_name || <span className="text-muted">—</span>}</td>
                      <td className="num">{faNum(p.cost_price)}</td>
                      <td className="num">{faNum(p.sale_price)}</td>
                      <td className="num">
                        <strong>{faNum(p.stock ?? 0)}</strong> <span className="text-muted">{p.unit}</span>
                      </td>
                      <td className="num">{faNum(p.min_stock)}</td>
                      <td>
                        <span className={`badge ${statusBadge[p.status ?? "ok"]}`}>{statusLabel[p.status ?? "ok"]}</span>
                      </td>
                      <td className="num">{faNum(Number(p.stock ?? 0) * p.cost_price)}</td>
                      <td className="actions">
                        <button className="btn btn-icon" onClick={() => openEdit(p)} title="ویرایش">
                          ✏️
                        </button>{" "}
                        <button className="btn btn-icon" onClick={() => toggleActive(p)} title={p.is_active === 1 ? "غیرفعال کردن" : "فعال کردن"}>
                          {p.is_active === 1 ? "🚫" : "✅"}
                        </button>{" "}
                        <button className="btn btn-icon btn-danger" onClick={() => remove(p)} title="حذف">
                          🗑
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {form && (
        <Modal title={form.id ? "ویرایش کالا" : "کالای جدید"} onClose={() => setForm(null)} wide>
          <form onSubmit={submit}>
            {formError && <div className="alert alert-error">⚠️ {formError}</div>}
            <div className="form-grid">
              <div className="field">
                <label>
                  نام کالا <span className="req">*</span>
                </label>
                <input className="input" value={form.name} onChange={(e) => setField("name", e.target.value)} required />
              </div>
              <div className="field">
                <label>
                  کد کالا (SKU) <span className="req">*</span>
                </label>
                <input
                  className="input mono"
                  value={form.sku}
                  onChange={(e) => setField("sku", e.target.value.toUpperCase())}
                  placeholder="مثلاً DAI-005"
                  required
                  style={{ direction: "ltr", textAlign: "right" }}
                />
              </div>
              <div className="field">
                <label>بارکد</label>
                <input
                  className="input mono"
                  value={form.barcode}
                  onChange={(e) => setField("barcode", e.target.value)}
                  style={{ direction: "ltr", textAlign: "right" }}
                />
              </div>
              <div className="field">
                <label>دسته‌بندی</label>
                <select className="select" value={form.category_id} onChange={(e) => setField("category_id", e.target.value)}>
                  <option value="">بدون دسته‌بندی</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>واحد اندازه‌گیری</label>
                <input className="input" value={form.unit} onChange={(e) => setField("unit", e.target.value)} placeholder="عدد، بسته، کیلوگرم…" />
              </div>
              <div className="field">
                <label>
                  حداقل موجودی <span className="help">(هشدار کمبود)</span>
                </label>
                <input
                  className="input mono"
                  type="number"
                  min={0}
                  value={form.min_stock}
                  onChange={(e) => setField("min_stock", e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="field">
                <label>قیمت خرید (تومان)</label>
                <input
                  className="input mono"
                  type="number"
                  min={0}
                  value={form.cost_price}
                  onChange={(e) => setField("cost_price", e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="field">
                <label>قیمت فروش (تومان)</label>
                <input
                  className="input mono"
                  type="number"
                  min={0}
                  value={form.sale_price}
                  onChange={(e) => setField("sale_price", e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="field span-2">
                <label>توضیحات</label>
                <textarea className="textarea" value={form.description} onChange={(e) => setField("description", e.target.value)} />
              </div>
              <div className="field span-2">
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontWeight: 400 }}>
                  <input type="checkbox" checked={form.is_active} onChange={(e) => setField("is_active", e.target.checked)} />
                  کالا فعال است
                </label>
              </div>

              {!form.id && (
                <>
                  <div className="field">
                    <label>موجودی اولیه</label>
                    <input
                      className="input mono"
                      type="number"
                      min={0}
                      value={form.initial_stock}
                      onChange={(e) => setField("initial_stock", e.target.value)}
                      placeholder="0"
                    />
                    <span className="help">در صورت تکمیل، گردش «ورود کالا» با عنوان موجودی اولیه ثبت می‌شود.</span>
                  </div>
                  <div className="field">
                    <label>انبار موجودی اولیه</label>
                    <select className="select" value={form.warehouse_id} onChange={(e) => setField("warehouse_id", e.target.value)}>
                      <option value="">انتخاب انبار…</option>
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
            <div className="modal-foot">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "در حال ذخیره…" : form.id ? "ذخیره تغییرات" : "ثبت کالا"}
              </button>
              <button type="button" className="btn" onClick={() => setForm(null)}>
                انصراف
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

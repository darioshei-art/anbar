"use client";

import { useCallback, useEffect, useState } from "react";
import Modal from "@/components/Modal";
import { api, confirmDelete } from "@/lib/client";
import { faMoney, faNum } from "@/lib/format";
import type { Warehouse } from "@/lib/types";

interface Form {
  id: number | null;
  name: string;
  code: string;
  address: string;
  manager: string;
  is_default: boolean;
}

const EMPTY: Form = { id: null, name: "", code: "", address: "", manager: "", is_default: false };

export default function WarehousesPage() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api<{ warehouses: Warehouse[] }>("/api/warehouses");
      setWarehouses(data.warehouses);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        name: form.name,
        code: form.code,
        address: form.address,
        manager: form.manager,
        is_default: form.is_default,
      };
      if (form.id) {
        await api(`/api/warehouses/${form.id}`, { method: "PUT", body: JSON.stringify(payload) });
        flash("انبار ویرایش شد.");
      } else {
        await api("/api/warehouses", { method: "POST", body: JSON.stringify(payload) });
        flash("انبار جدید ثبت شد.");
      }
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "خطا در ذخیره انبار");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (w: Warehouse) => {
    if (!confirmDelete(`انبار «${w.name}» حذف شود؟`)) return;
    try {
      await api(`/api/warehouses/${w.id}`, { method: "DELETE" });
      flash("انبار حذف شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف انبار");
    }
  };

  const totals = {
    units: warehouses.reduce((s, w) => s + Number(w.stock_units ?? 0), 0),
    value: warehouses.reduce((s, w) => s + Number(w.stock_value ?? 0), 0),
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>انبارها</h1>
          <p>مدیریت انبارها، مسئولان و موجودی هر انبار</p>
        </div>
        <div className="head-actions">
          <button
            className="btn btn-primary"
            onClick={() => {
              setForm({ ...EMPTY, is_default: warehouses.length === 0 });
              setFormError("");
            }}
          >
            ＋ انبار جدید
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

      <div className="stat-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <div className="stat">
          <span className="stat-icon slate">🏬</span>
          <div>
            <div className="stat-label">تعداد انبارها</div>
            <div className="stat-value">{faNum(warehouses.length)}</div>
          </div>
        </div>
        <div className="stat">
          <span className="stat-icon blue">🔢</span>
          <div>
            <div className="stat-label">کل موجودی</div>
            <div className="stat-value">
              {faNum(totals.units)} <small>واحد</small>
            </div>
          </div>
        </div>
        <div className="stat">
          <span className="stat-icon green">💰</span>
          <div style={{ minWidth: 0 }}>
            <div className="stat-label">ارزش کل موجودی</div>
            <div className="stat-value" title={faMoney(totals.value)}>
              {faNum(totals.value)} <small>تومان</small>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>فهرست انبارها</h2>
        </div>
        <div className="card-body flush">
          {loading ? (
            <div className="spinner-wrap">
              <div style={{ textAlign: "center" }}>
                <div className="spinner" style={{ margin: "0 auto 10px" }} />
                در حال بارگذاری…
              </div>
            </div>
          ) : warehouses.length === 0 ? (
            <div className="empty">
              <div className="big">🏬</div>
              هنوز انباری ثبت نشده است.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>انبار</th>
                    <th>کد</th>
                    <th>مسئول</th>
                    <th>آدرس</th>
                    <th className="num">تعداد کالا</th>
                    <th className="num">موجودی (واحد)</th>
                    <th className="num">ارزش موجودی</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {warehouses.map((w) => (
                    <tr key={w.id}>
                      <td>
                        <span className="cell-main">{w.name}</span>{" "}
                        {w.is_default === 1 && <span className="badge badge-purple">پیش‌فرض</span>}
                      </td>
                      <td className="mono">{w.code}</td>
                      <td>{w.manager || <span className="text-muted">—</span>}</td>
                      <td className="text-muted">{w.address || "—"}</td>
                      <td className="num">{faNum(w.product_count ?? 0)}</td>
                      <td className="num">{faNum(w.stock_units ?? 0)}</td>
                      <td className="num">{faNum(w.stock_value ?? 0)}</td>
                      <td className="actions">
                        <button
                          className="btn btn-icon"
                          title="ویرایش"
                          onClick={() => {
                            setForm({
                              id: w.id,
                              name: w.name,
                              code: w.code,
                              address: w.address,
                              manager: w.manager,
                              is_default: w.is_default === 1,
                            });
                            setFormError("");
                          }}
                        >
                          ✏️
                        </button>{" "}
                        <button className="btn btn-icon btn-danger" title="حذف" onClick={() => remove(w)}>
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
        <Modal title={form.id ? "ویرایش انبار" : "انبار جدید"} onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            {formError && <div className="alert alert-error">⚠️ {formError}</div>}
            <div className="form-grid">
              <div className="field">
                <label>
                  نام انبار <span className="req">*</span>
                </label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="field">
                <label>
                  کد انبار <span className="req">*</span>
                </label>
                <input
                  className="input mono"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="مثلاً WH-04"
                  required
                  style={{ direction: "ltr", textAlign: "right" }}
                />
              </div>
              <div className="field">
                <label>مسئول انبار</label>
                <input className="input" value={form.manager} onChange={(e) => setForm({ ...form, manager: e.target.value })} />
              </div>
              <div className="field">
                <label>آدرس</label>
                <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div className="field span-2">
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontWeight: 400 }}>
                  <input
                    type="checkbox"
                    checked={form.is_default}
                    onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
                  />
                  انبار پیش‌فرض برای ثبت گردش‌ها و موجودی اولیه
                </label>
              </div>
            </div>
            <div className="modal-foot">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "در حال ذخیره…" : form.id ? "ذخیره تغییرات" : "ثبت انبار"}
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

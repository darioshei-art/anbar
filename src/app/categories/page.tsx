"use client";

import { useCallback, useEffect, useState } from "react";
import Modal from "@/components/Modal";
import { api, confirmDelete } from "@/lib/client";
import { faNum } from "@/lib/format";
import type { Category } from "@/lib/types";

interface Form {
  id: number | null;
  name: string;
  description: string;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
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
      const data = await api<{ categories: Category[] }>("/api/categories");
      setCategories(data.categories);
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
      const payload = { name: form.name, description: form.description };
      if (form.id) {
        await api(`/api/categories/${form.id}`, { method: "PUT", body: JSON.stringify(payload) });
        flash("دسته‌بندی ویرایش شد.");
      } else {
        await api("/api/categories", { method: "POST", body: JSON.stringify(payload) });
        flash("دسته‌بندی جدید ثبت شد.");
      }
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "خطا در ذخیره دسته‌بندی");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: Category) => {
    if (!confirmDelete(`دسته‌بندی «${c.name}» حذف شود؟`)) return;
    try {
      await api(`/api/categories/${c.id}`, { method: "DELETE" });
      flash("دسته‌بندی حذف شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف دسته‌بندی");
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>دسته‌بندی‌ها</h1>
          <p>گروه‌بندی کالاها برای جستجو و گزارش‌گیری بهتر</p>
        </div>
        <div className="head-actions">
          <button
            className="btn btn-primary"
            onClick={() => {
              setForm({ id: null, name: "", description: "" });
              setFormError("");
            }}
          >
            ＋ دسته‌بندی جدید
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

      <div className="card">
        <div className="card-head">
          <h2>فهرست دسته‌بندی‌ها</h2>
          <span className="hint">{faNum(categories.length)} دسته‌بندی</span>
        </div>
        <div className="card-body flush">
          {loading ? (
            <div className="spinner-wrap">
              <div style={{ textAlign: "center" }}>
                <div className="spinner" style={{ margin: "0 auto 10px" }} />
                در حال بارگذاری…
              </div>
            </div>
          ) : categories.length === 0 ? (
            <div className="empty">
              <div className="big">🏷️</div>
              هنوز دسته‌بندی‌ای ثبت نشده است.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>نام دسته‌بندی</th>
                    <th>توضیحات</th>
                    <th className="num">تعداد کالا</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td className="cell-main">{c.name}</td>
                      <td className="text-muted">{c.description || "—"}</td>
                      <td className="num">{faNum(c.product_count ?? 0)}</td>
                      <td className="actions">
                        <button
                          className="btn btn-icon"
                          title="ویرایش"
                          onClick={() => {
                            setForm({ id: c.id, name: c.name, description: c.description });
                            setFormError("");
                          }}
                        >
                          ✏️
                        </button>{" "}
                        <button className="btn btn-icon btn-danger" title="حذف" onClick={() => remove(c)}>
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
        <Modal title={form.id ? "ویرایش دسته‌بندی" : "دسته‌بندی جدید"} onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            {formError && <div className="alert alert-error">⚠️ {formError}</div>}
            <div className="field" style={{ marginBottom: 14 }}>
              <label>
                نام دسته‌بندی <span className="req">*</span>
              </label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="field">
              <label>توضیحات</label>
              <textarea
                className="textarea"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="modal-foot">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "در حال ذخیره…" : form.id ? "ذخیره تغییرات" : "ثبت دسته‌بندی"}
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

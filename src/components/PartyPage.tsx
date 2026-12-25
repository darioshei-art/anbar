"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Modal from "@/components/Modal";
import { api, confirmDelete } from "@/lib/client";
import { faNum } from "@/lib/format";
import type { Party } from "@/lib/types";

interface Props {
  kind: "suppliers" | "customers";
}

const TEXT = {
  suppliers: {
    title: "تأمین‌کنندگان",
    subtitle: "مدیریت اطلاعات تأمین‌کنندگان و طرف‌حساب‌های خرید",
    single: "تأمین‌کننده",
    add: "تأمین‌کننده جدید",
    empty: "هنوز تأمین‌کننده‌ای ثبت نشده است.",
  },
  customers: {
    title: "مشتریان",
    subtitle: "مدیریت اطلاعات مشتریان و طرف‌حساب‌های فروش",
    single: "مشتری",
    add: "مشتری جدید",
    empty: "هنوز مشتری‌ای ثبت نشده است.",
  },
};

interface PartyForm {
  id: number | null;
  name: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
}

const EMPTY: PartyForm = { id: null, name: "", contact: "", phone: "", email: "", address: "" };

export default function PartyPage({ kind }: Props) {
  const t = TEXT[kind];
  const listKey = kind;
  const [items, setItems] = useState<Party[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<PartyForm | null>(null);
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
      const data = await api<Record<string, Party[]>>(`/api/${kind}`);
      setItems(data[listKey] ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }, [kind, listKey]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return items;
    return items.filter((p) => [p.name, p.contact, p.phone, p.email, p.address].join(" ").toLowerCase().includes(term));
  }, [items, q]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError("");
    try {
      const payload = { name: form.name, contact: form.contact, phone: form.phone, email: form.email, address: form.address };
      if (form.id) {
        await api(`/api/${kind}/${form.id}`, { method: "PUT", body: JSON.stringify(payload) });
        flash("اطلاعات با موفقیت ویرایش شد.");
      } else {
        await api(`/api/${kind}`, { method: "POST", body: JSON.stringify(payload) });
        flash(`${t.single} جدید ثبت شد.`);
      }
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "خطا در ذخیره اطلاعات");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p: Party) => {
    if (!confirmDelete(`«${p.name}» حذف شود؟`)) return;
    try {
      await api(`/api/${kind}/${p.id}`, { method: "DELETE" });
      flash("رکورد حذف شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف");
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        <div className="head-actions">
          <button
            className="btn btn-primary"
            onClick={() => {
              setForm({ ...EMPTY });
              setFormError("");
            }}
          >
            ＋ {t.add}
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
              <input className="input" placeholder="نام، شخص رابط، تلفن یا ایمیل…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>فهرست {t.title}</h2>
          <span className="hint">{faNum(filtered.length)} رکورد</span>
        </div>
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
              <div className="big">👥</div>
              {items.length === 0 ? t.empty : "موردی با این جستجو پیدا نشد."}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>نام</th>
                    <th>شخص رابط</th>
                    <th>تلفن</th>
                    <th>ایمیل</th>
                    <th>آدرس</th>
                    <th className="num">تعداد گردش</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id}>
                      <td className="cell-main">{p.name}</td>
                      <td>{p.contact || <span className="text-muted">—</span>}</td>
                      <td className="mono" style={{ direction: "ltr", textAlign: "right" }}>
                        {p.phone || <span className="text-muted">—</span>}
                      </td>
                      <td className="mono" style={{ direction: "ltr", textAlign: "right" }}>
                        {p.email || <span className="text-muted">—</span>}
                      </td>
                      <td className="text-muted">{p.address || "—"}</td>
                      <td className="num">{faNum(p.movement_count ?? 0)}</td>
                      <td className="actions">
                        <button
                          className="btn btn-icon"
                          title="ویرایش"
                          onClick={() => {
                            setForm({
                              id: p.id,
                              name: p.name,
                              contact: p.contact,
                              phone: p.phone,
                              email: p.email,
                              address: p.address,
                            });
                            setFormError("");
                          }}
                        >
                          ✏️
                        </button>{" "}
                        <button className="btn btn-icon btn-danger" title="حذف" onClick={() => remove(p)}>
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
        <Modal title={form.id ? `ویرایش ${t.single}` : t.add} onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            {formError && <div className="alert alert-error">⚠️ {formError}</div>}
            <div className="form-grid">
              <div className="field span-2">
                <label>
                  نام <span className="req">*</span>
                </label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="field">
                <label>شخص رابط</label>
                <input className="input" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
              </div>
              <div className="field">
                <label>تلفن</label>
                <input
                  className="input mono"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  style={{ direction: "ltr", textAlign: "right" }}
                />
              </div>
              <div className="field span-2">
                <label>ایمیل</label>
                <input
                  className="input mono"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  style={{ direction: "ltr", textAlign: "right" }}
                />
              </div>
              <div className="field span-2">
                <label>آدرس</label>
                <textarea className="textarea" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
            </div>
            <div className="modal-foot">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "در حال ذخیره…" : form.id ? "ذخیره تغییرات" : "ثبت"}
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

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "داشبورد", icon: "📊" },
  { href: "/products", label: "کالاها", icon: "📦" },
  { href: "/movements", label: "گردش انبار", icon: "🔄" },
  { href: "/warehouses", label: "انبارها", icon: "🏬" },
  { href: "/categories", label: "دسته‌بندی‌ها", icon: "🏷️" },
  { href: "/suppliers", label: "تأمین‌کنندگان", icon: "🚚" },
  { href: "/customers", label: "مشتریان", icon: "👥" },
  { href: "/reports", label: "گزارش‌ها", icon: "📈" },
];

export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-icon">📦</span>
        <span>
          سامانه انبار
          <small>مدیریت موجودی و گردش کالا</small>
        </span>
      </div>
      <nav>
        {NAV.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link key={item.href} href={item.href} className={`nav-link${active ? " active" : ""}`}>
              <span className="ico">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-foot">
        نسخه ۱.۰ • داده‌ها در فایل SQLite محلی ذخیره می‌شوند
      </div>
    </aside>
  );
}

import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "inventory.db");

type Row = Record<string, unknown>;

declare global {
  // eslint-disable-next-line no-var
  var __anbarDb: DatabaseSync | undefined;
}

function createDb(): DatabaseSync {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  seed(db);
  return db;
}

export const db: DatabaseSync = globalThis.__anbarDb ?? (globalThis.__anbarDb = createDb());

export function all<T = Row>(sql: string, ...params: unknown[]): T[] {
  return db.prepare(sql).all(...(params as never[])) as T[];
}

export function get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
  return db.prepare(sql).get(...(params as never[])) as T | undefined;
}

export function run(sql: string, ...params: unknown[]) {
  return db.prepare(sql).run(...(params as never[]));
}

function migrate(d: DatabaseSync) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL DEFAULT '',
      manager TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      barcode TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      unit TEXT NOT NULL DEFAULT 'عدد',
      cost_price INTEGER NOT NULL DEFAULT 0,
      sale_price INTEGER NOT NULL DEFAULT 0,
      min_stock INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock (
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (product_id, warehouse_id)
    );

    CREATE TABLE IF NOT EXISTS movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('in','out','transfer','adjust')),
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      to_warehouse_id INTEGER REFERENCES warehouses(id),
      quantity INTEGER NOT NULL,
      unit_price INTEGER NOT NULL DEFAULT 0,
      reference TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      balance_after INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_movements_created ON movements(created_at);
    CREATE INDEX IF NOT EXISTS idx_movements_product ON movements(product_id);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
  `);
}

function seed(d: DatabaseSync) {
  const count = d.prepare("SELECT COUNT(*) AS c FROM products").get() as { c: number };
  if (count.c > 0) return;

  d.exec("BEGIN");
  try {
    const insCat = d.prepare("INSERT INTO categories (name, description) VALUES (?, ?)");
    const categories: [string, string][] = [
      ["لبنیات", "محصولات شیری و خامه‌ای"],
      ["نوشیدنی", "آب، نوشابه، چای و آبمیوه"],
      ["خوراکی و تنقلات", "بیسکویت، شکلات، چیپس و آجیل"],
      ["بهداشتی", "محصولات مراقبت شخصی و سلولزی"],
    ];
    for (const c of categories) insCat.run(c[0], c[1]);

    const insWh = d.prepare(
      "INSERT INTO warehouses (name, code, address, manager, is_default) VALUES (?, ?, ?, ?, ?)"
    );
    const warehouses: [string, string, string, string, number][] = [
      ["انبار مرکزی", "WH-01", "تهران، کیلومتر ۵ جاده مخصوص", "علی رضایی", 1],
      ["انبار فروشگاه", "WH-02", "تهران، خیابان ولیعصر، پلاک ۱۲۰", "مریم احمدی", 0],
      ["انبار شمال", "WH-03", "رشت، شهرک صنعتی، خیابان ۳", "حسین کریمی", 0],
    ];
    for (const w of warehouses) insWh.run(...w);

    const insSup = d.prepare(
      "INSERT INTO suppliers (name, contact, phone, email, address) VALUES (?, ?, ?, ?, ?)"
    );
    const suppliers: [string, string, string, string, string][] = [
      ["شرکت لبنی پگاه", "سعید محمدی", "021-34567890", "info@pegah-demo.ir", "تهران، شهرک صنعتی"],
      ["پخش سراسری بهار", "زهرا نوری", "021-88776655", "sales@bahar-demo.ir", "کرج، جاده ملارد"],
      ["بازرگانی آفتاب", "رضا جعفری", "021-66778899", "info@aftab-demo.ir", "تهران، بازار بزرگ"],
      ["صنایع غذایی دشت", "نگار صادقی", "031-33445566", "order@dasht-demo.ir", "اصفهان، شهرک صناعی"],
    ];
    for (const s of suppliers) insSup.run(...s);

    const insCus = d.prepare(
      "INSERT INTO customers (name, contact, phone, email, address) VALUES (?, ?, ?, ?, ?)"
    );
    const customers: [string, string, string, string, string][] = [
      ["فروشگاه زنجیره‌ای رفاه", "امیر حسینی", "021-22334455", "purchase@refah-demo.ir", "تهران، میدان انقلاب"],
      ["سوپرمارکت البرز", "لیلا مرادی", "026-44556677", "info@alborz-demo.ir", "کرج، چهارراه طالقانی"],
      ["کافه نارین", "کاوه شریفی", "021-99887766", "cafe@narin-demo.ir", "تهران، سعادت‌آباد"],
      ["خریدار جزئی", "خانم کاظمی", "09120000000", "", "تهران"],
    ];
    for (const c of customers) insCus.run(...c);

    const insProd = d.prepare(
      `INSERT INTO products (sku, barcode, name, description, category_id, unit, cost_price, sale_price, min_stock, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now', ?))`
    );
    // [sku, barcode, name, desc, catId, unit, cost, sale, min, ageDays, targets[3]]
    const products: [string, string, string, string, number, string, number, number, number, number, [number, number, number]][] = [
      ["DAI-001", "6260101000015", "شیر کم‌چرب ۱ لیتری", "شیر UHT کم‌چرب", 1, "بطری", 32000, 42000, 50, 40, [180, 60, 40]],
      ["DAI-002", "6260101000022", "ماست پرچرب ۲ کیلویی", "ماست همزده پرچرب", 1, "بسته", 95000, 125000, 30, 38, [70, 25, 0]],
      ["DAI-003", "6260101000039", "پنیر سفید ۴۰۰ گرمی", "پنیر تازه ایرانی", 1, "بسته", 68000, 89000, 25, 35, [55, 18, 12]],
      ["DAI-004", "6260101000046", "کره حیوانی ۱۰۰ گرمی", "کره پاستوریزه", 1, "بسته", 45000, 58000, 40, 30, [12, 8, 0]],
      ["DRK-001", "6260102000012", "آب معدنی ۵۰۰ میلی‌لیتر", "آب معدنی طبیعی", 2, "بطری", 6000, 10000, 200, 36, [600, 150, 120]],
      ["DRK-002", "6260102000029", "نوشابه خانواده ۱.۵ لیتری", "نوشابه گازدار", 2, "بطری", 22000, 32000, 60, 33, [140, 40, 30]],
      ["DRK-003", "6260102000036", "آبمیوه پاکتی ۱ لیتری", "آبمیوه طبیعی", 2, "پاکت", 38000, 52000, 40, 31, [15, 5, 0]],
      ["DRK-004", "6260102000043", "چای سیاه ۵۰۰ گرمی", "چای لاهیجان درجه یک", 2, "بسته", 180000, 240000, 20, 29, [48, 12, 10]],
      ["SNK-001", "6260103000019", "بیسکویت کرم‌دار", "بیسکویت با کرم وانیلی", 3, "بسته", 15000, 22000, 80, 28, [220, 45, 0]],
      ["SNK-002", "6260103000026", "چیپس نمکی ۷۰ گرمی", "چیپس سیب‌زمینی", 3, "بسته", 12000, 18000, 100, 27, [260, 50, 30]],
      ["SNK-003", "6260103000033", "شکلات تلخ ۸۰ گرمی", "شکلات ۷۲ درصد کاکائو", 3, "تخته", 35000, 49000, 50, 26, [95, 20, 10]],
      ["SNK-004", "6260103000040", "پسته احمدآقایی ۲۵۰ گرمی", "پسته خام ممتاز", 3, "بسته", 320000, 410000, 15, 25, [10, 2, 0]],
      ["HLT-001", "6260104000016", "شامپو گیاهی ۴۰۰ میل", "شامپو بدون سولفات", 4, "بطری", 110000, 148000, 30, 24, [60, 15, 8]],
      ["HLT-002", "6260104000023", "صابون بهداشتی", "صابون گلیسیرینه", 4, "عدد", 18000, 27000, 100, 23, [45, 10, 0]],
      ["HLT-003", "6260104000030", "خمیردندان ۱۰۰ میل", "خمیردندان گیاهی", 4, "تیوب", 52000, 72000, 40, 22, [75, 18, 10]],
      ["HLT-004", "6260104000047", "دستمال کاغذی ۳۰۰ برگ", "دستمال جعبه‌ای", 4, "بسته", 28000, 39000, 70, 21, [150, 35, 20]],
    ];

    const insStock = d.prepare(
      `INSERT INTO stock (product_id, warehouse_id, quantity) VALUES (?, ?, ?)
       ON CONFLICT(product_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity`
    );
    const insMov = d.prepare(
      `INSERT INTO movements (type, product_id, warehouse_id, to_warehouse_id, quantity, unit_price, reference, note, supplier_id, customer_id, balance_after, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`
    );

    // deterministic pseudo random
    let seedNum = 1404;
    const rnd = () => {
      seedNum = (seedNum * 1103515245 + 12345) % 2147483648;
      return seedNum / 2147483648;
    };

    const addStock = (pid: number, wid: number, delta: number): number => {
      const cur = d.prepare("SELECT quantity FROM stock WHERE product_id = ? AND warehouse_id = ?").get(pid, wid) as
        | { quantity: number }
        | undefined;
      const next = (cur?.quantity ?? 0) + delta;
      insStock.run(pid, wid, next);
      return next;
    };

    products.forEach((p, idx) => {
      const [sku, barcode, name, desc, catId, unit, cost, sale, min, ageDays, targets] = p;
      const created = insProd.run(sku, barcode, name, desc, catId, unit, cost, sale, min, `-${ageDays} days`);
      const pid = Number(created.lastInsertRowid);

      const whTargets = [0, 1, 2].map((wi) => ({ wid: wi + 1, target: targets[wi] })).filter((x) => x.target > 0);

      whTargets.forEach(({ wid, target }, wIdx) => {
        // sales plan for this product/warehouse: 3 sales of ~10% of target
        const saleQty = Math.max(1, Math.round(target * 0.1));
        const salesCount = 3;
        const salesTotal = saleQty * salesCount;
        const purchaseQty = target + salesTotal;
        const purchaseDay = 22 + ((idx + wIdx) % 5);
        const ref = `PO-${1400 + idx * 3 + wIdx}`;
        const supId = (idx % 4) + 1;
        let bal = addStock(pid, wid, purchaseQty);
        insMov.run("in", pid, wid, null, purchaseQty, cost, ref, "خرید اولیه", supId, null, bal, `-${purchaseDay} days`);

        for (let s = 0; s < salesCount; s++) {
          const day = 18 - s * 5 - ((idx + wIdx) % 3);
          const cusId = ((idx + s) % 4) + 1;
          bal = addStock(pid, wid, -saleQty);
          insMov.run(
            "out",
            pid,
            wid,
            null,
            saleQty,
            sale,
            `INV-${2400 + idx * 11 + wIdx * 3 + s}`,
            "فروش به مشتری",
            null,
            cusId,
            bal,
            `-${Math.max(1, day)} days`
          );
        }
      });
    });

    // a few extra realistic movements: transfers and adjustments
    const findPid = (sku: string) => (d.prepare("SELECT id FROM products WHERE sku = ?").get(sku) as { id: number }).id;

    // transfer 1: DRK-001 from central to north, 30 bottles, 6 days ago
    {
      const pid = findPid("DRK-001");
      const soldPrice = 6000;
      const src = addStock(pid, 1, -30);
      insMov.run("transfer", pid, 1, 3, 30, soldPrice, "TR-1001", "تأمین موجودی شعبه شمال", null, null, src, "-6 days");
      const dst = addStock(pid, 3, 30);
      insMov.run("transfer", pid, 1, 3, 30, soldPrice, "TR-1001", "تأمین موجودی شعبه شمال", null, null, dst, "-6 days");
    }
    // transfer 2: HLT-004 from central to store, 20 packs, 3 days ago
    {
      const pid = findPid("HLT-004");
      const src = addStock(pid, 1, -20);
      insMov.run("transfer", pid, 1, 2, 20, 28000, "TR-1002", "انتقال به فروشگاه", null, null, src, "-3 days");
      const dst = addStock(pid, 2, 20);
      insMov.run("transfer", pid, 1, 2, 20, 28000, "TR-1002", "انتقال به فروشگاه", null, null, dst, "-3 days");
    }
    // adjustment: SNK-002 central counted 5 less, 2 days ago
    {
      const pid = findPid("SNK-002");
      const bal = addStock(pid, 1, -5);
      insMov.run("adjust", pid, 1, null, -5, 12000, "ADJ-1001", "کسری شمارش دوره‌ای", null, null, bal, "-2 days");
    }
    // adjustment: DAI-001 central counted 4 more, 1 day ago
    {
      const pid = findPid("DAI-001");
      const bal = addStock(pid, 1, 4);
      insMov.run("adjust", pid, 1, null, 4, 32000, "ADJ-1002", "اضافه شمارش دوره‌ای", null, null, bal, "-1 day");
    }
    // sell out SNK-004 completely (out-of-stock example)
    {
      const pid = findPid("SNK-004");
      for (const wid of [1, 2]) {
        const cur = d.prepare("SELECT quantity FROM stock WHERE product_id = ? AND warehouse_id = ?").get(pid, wid) as
          | { quantity: number }
          | undefined;
        const qty = cur?.quantity ?? 0;
        if (qty > 0) {
          const bal = addStock(pid, wid, -qty);
          insMov.run("out", pid, wid, null, qty, 410000, "INV-2601", "فروش عمده", null, 1, bal, "-1 day");
        }
      }
    }

    d.exec("COMMIT");
  } catch (err) {
    d.exec("ROLLBACK");
    throw err;
  }
}

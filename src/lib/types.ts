export type MovementType = "in" | "out" | "transfer" | "adjust";

export interface Category {
  id: number;
  name: string;
  description: string;
  product_count?: number;
}

export interface Warehouse {
  id: number;
  name: string;
  code: string;
  address: string;
  manager: string;
  is_default: number;
  stock_units?: number;
  stock_value?: number;
  product_count?: number;
}

export interface Party {
  id: number;
  name: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  movement_count?: number;
}

export interface Product {
  id: number;
  sku: string;
  barcode: string;
  name: string;
  description: string;
  category_id: number | null;
  category_name?: string | null;
  unit: string;
  cost_price: number;
  sale_price: number;
  min_stock: number;
  is_active: number;
  created_at: string;
  stock?: number;
  stock_value?: number;
  status?: "ok" | "low" | "out";
}

export interface Movement {
  id: number;
  type: MovementType;
  product_id: number;
  product_name?: string;
  product_sku?: string;
  product_unit?: string;
  warehouse_id: number;
  warehouse_name?: string;
  to_warehouse_id: number | null;
  to_warehouse_name?: string | null;
  quantity: number;
  unit_price: number;
  reference: string;
  note: string;
  supplier_id: number | null;
  supplier_name?: string | null;
  customer_id: number | null;
  customer_name?: string | null;
  balance_after: number;
  created_at: string;
}

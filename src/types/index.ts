export const ORDER_STATUSES = [
  'Chờ xác nhận',
  'Đang giao',
  'Hoàn thành',
  'Hoàn đơn',
  'Hủy đơn',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  facebook_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Product {
  id: string;
  product_code: string;
  name: string;
  image_url: string | null;
  cost_price: number;
  sale_price: number;
  created_at?: string;
  updated_at?: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  sku: string;
  color: string;
  size: string;
  stock: number;
  sale_price: number;
  cost_price: number;
  created_at?: string;
  updated_at?: string;
  products?: Product;
}

export interface Inventory {
  id: string;
  product_variant_id: string;
  quantity_available: number;
  updated_at?: string;
}

export interface Order {
  id: string;
  order_code: string;
  order_date: string;
  customer_id: string | null;
  customer_name: string;
  phone: string;
  address: string;
  facebook_url: string;
  product_name: string;
  color: string;
  size: string;
  quantity: number;
  sale_price: number;
  shipping_fee: number;
  total_amount: number;
  status: OrderStatus;
  note: string;
  product_variant_id: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_variant_id: string | null;
  product_name: string;
  color: string;
  size: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Setting {
  id: string;
  shop_name: string;
  shop_phone: string | null;
  shop_address: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  completedOrders: number;
  shippingOrders: number;
  cancelledOrders: number;
  soldProducts: number;
}

export interface SaveState {
  state: 'saved' | 'syncing' | 'offline';
  updatedAt?: string;
  message?: string;
}

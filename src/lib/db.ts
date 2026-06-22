import { supabase } from '@/lib/supabase';
import { ORDER_STATUSES, type Order, type OrderItem, type ProductVariant, type Setting } from '@/types';
import { toNumber } from '@/lib/utils';

export interface ProductSheetRow {
  id: string;
  product_id: string;
  image_url: string | null;
  product_code: string;
  product_name: string;
  color: string;
  size: string;
  cost_price: number;
  sale_price: number;
  stock: number;
  sku: string;
}

export interface ProductUpsertInput {
  id?: string;
  product_id?: string;
  image_url?: string | null;
  product_code: string;
  product_name: string;
  color: string;
  size: string;
  cost_price: number;
  sale_price: number;
  stock: number;
}

export interface BackupPayload {
  customers: unknown[];
  orders: unknown[];
  order_items: unknown[];
  products: unknown[];
  product_variants: unknown[];
  inventory: unknown[];
  settings: unknown[];
  exported_at: string;
}

export async function fetchOrders() {
  const { data, error } = await supabase.from('orders').select('*').order('order_date', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Order[];
}

async function upsertCustomer(order: Order) {
  if (!order.phone.trim()) return null;

  const { data: existing, error: lookupError } = await supabase
    .from('customers')
    .select('id')
    .eq('phone', order.phone.trim())
    .maybeSingle();

  if (lookupError) throw lookupError;

  const payload = {
    name: order.customer_name.trim() || 'Khách lẻ',
    phone: order.phone.trim(),
    address: order.address.trim() || null,
    facebook_url: order.facebook_url.trim() || null,
  };

  if (existing?.id) {
    const { error } = await supabase.from('customers').update(payload).eq('id', existing.id);
    if (error) throw error;
    return existing.id;
  }

  const { data, error } = await supabase.from('customers').insert(payload).select('id').single();
  if (error) throw error;
  return data.id as string;
}

async function resolveVariant(order: Order) {
  if (order.product_variant_id) return order.product_variant_id;
  if (!order.product_name.trim() || !order.color.trim() || !order.size.trim()) return null;

  const { data, error } = await supabase
    .from('product_variants')
    .select('id, products!inner(name)')
    .eq('color', order.color.trim())
    .eq('size', order.size.trim())
    .eq('products.name', order.product_name.trim())
    .maybeSingle();

  if (error) throw error;
  return (data?.id as string | undefined) ?? null;
}

function normalizeOrder(order: Order) {
  const quantity = Math.max(1, toNumber(order.quantity));
  const salePrice = Math.max(0, toNumber(order.sale_price));
  const shippingFee = Math.max(0, toNumber(order.shipping_fee));
  return {
    ...order,
    customer_name: order.customer_name ?? '',
    phone: order.phone ?? '',
    address: order.address ?? '',
    facebook_url: order.facebook_url ?? '',
    product_name: order.product_name ?? '',
    color: order.color ?? '',
    size: order.size ?? '',
    quantity,
    sale_price: salePrice,
    shipping_fee: shippingFee,
    total_amount: quantity * salePrice + shippingFee,
    note: order.note ?? '',
    status: ORDER_STATUSES.includes(order.status) ? order.status : 'Chờ xác nhận',
  } as Order;
}

export async function persistOrder(order: Order) {
  const normalized = normalizeOrder(order);
  const customerId = await upsertCustomer(normalized);
  const productVariantId = await resolveVariant(normalized);

  const payload = {
    order_date: normalized.order_date,
    customer_id: customerId,
    customer_name: normalized.customer_name,
    phone: normalized.phone,
    address: normalized.address,
    facebook_url: normalized.facebook_url,
    product_name: normalized.product_name,
    color: normalized.color,
    size: normalized.size,
    quantity: normalized.quantity,
    sale_price: normalized.sale_price,
    shipping_fee: normalized.shipping_fee,
    total_amount: normalized.total_amount,
    status: normalized.status,
    note: normalized.note,
    product_variant_id: productVariantId,
  };

  const isInsert = order.id.startsWith('temp-');

  const query = isInsert
    ? supabase.from('orders').insert(payload).select('*').single()
    : supabase.from('orders').update(payload).eq('id', order.id).select('*').single();

  const { data, error } = await query;
  if (error) throw error;

  const savedOrder = data as Order;

  const { data: currentItems, error: currentItemsError } = await supabase
    .from('order_items')
    .select('id')
    .eq('order_id', savedOrder.id);
  if (currentItemsError) throw currentItemsError;

  if (currentItems?.length) {
    const { error: deleteError } = await supabase.from('order_items').delete().eq('order_id', savedOrder.id);
    if (deleteError) throw deleteError;
  }

  if (savedOrder.product_name.trim()) {
    const itemPayload = {
      order_id: savedOrder.id,
      product_variant_id: productVariantId,
      product_name: savedOrder.product_name,
      color: savedOrder.color,
      size: savedOrder.size,
      quantity: savedOrder.quantity,
      unit_price: savedOrder.sale_price,
      line_total: savedOrder.quantity * savedOrder.sale_price,
    } satisfies Omit<OrderItem, 'id'>;

    const { error: itemError } = await supabase.from('order_items').insert(itemPayload);
    if (itemError) throw itemError;
  }

  return savedOrder;
}

export async function deleteOrders(ids: string[]) {
  if (!ids.length) return;
  const { error: itemError } = await supabase.from('order_items').delete().in('order_id', ids);
  if (itemError) throw itemError;
  const { error } = await supabase.from('orders').delete().in('id', ids);
  if (error) throw error;
}

export async function fetchProductRows() {
  const { data, error } = await supabase
    .from('product_variants')
    .select(`
      id,
      product_id,
      sku,
      color,
      size,
      stock,
      sale_price,
      cost_price,
      products:products!inner(id, product_code, name, image_url),
      inventory(id, quantity_available)
    `)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return ((data ?? []) as any[]).map((item) => ({
    id: item.id,
    product_id: item.product_id,
    image_url: item.products?.image_url ?? null,
    product_code: item.products?.product_code ?? '',
    product_name: item.products?.name ?? '',
    color: item.color,
    size: item.size,
    cost_price: toNumber(item.cost_price),
    sale_price: toNumber(item.sale_price),
    stock: toNumber(item.inventory?.[0]?.quantity_available ?? item.stock),
    sku: item.sku,
  })) as ProductSheetRow[];
}

export async function upsertProduct(input: ProductUpsertInput) {
  const productPayload = {
    product_code: input.product_code.trim(),
    name: input.product_name.trim(),
    image_url: input.image_url ?? null,
    cost_price: toNumber(input.cost_price),
    sale_price: toNumber(input.sale_price),
  };

  let productId = input.product_id;
  if (productId) {
    const { error } = await supabase.from('products').update(productPayload).eq('id', productId);
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from('products').insert(productPayload).select('id').single();
    if (error) throw error;
    productId = data.id as string;
  }

  const variantPayload = {
    product_id: productId,
    sku: `${input.product_code.trim()}-${input.color.trim()}-${input.size.trim()}`,
    color: input.color.trim(),
    size: input.size.trim(),
    stock: toNumber(input.stock),
    sale_price: toNumber(input.sale_price),
    cost_price: toNumber(input.cost_price),
  };

  let variantId = input.id;
  if (variantId) {
    const { error } = await supabase.from('product_variants').update(variantPayload).eq('id', variantId);
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from('product_variants').insert(variantPayload).select('id').single();
    if (error) throw error;
    variantId = data.id as string;
  }

  const { data: inventoryExisting, error: inventoryLookupError } = await supabase
    .from('inventory')
    .select('id')
    .eq('product_variant_id', variantId)
    .maybeSingle();

  if (inventoryLookupError) throw inventoryLookupError;

  if (inventoryExisting?.id) {
    const { error } = await supabase
      .from('inventory')
      .update({ quantity_available: toNumber(input.stock) })
      .eq('id', inventoryExisting.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('inventory').insert({ product_variant_id: variantId, quantity_available: toNumber(input.stock) });
    if (error) throw error;
  }
}

export async function deleteProductVariant(id: string) {
  const { error: inventoryError } = await supabase.from('inventory').delete().eq('product_variant_id', id);
  if (inventoryError) throw inventoryError;
  const { error } = await supabase.from('product_variants').delete().eq('id', id);
  if (error) throw error;
}

export async function uploadProductImage(file: File) {
  const filePath = `products/${Date.now()}-${file.name.replace(/\s+/g, '-')}`;
  const { error } = await supabase.storage.from('product-images').upload(filePath, file, {
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from('product-images').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function fetchSettings() {
  const { data, error } = await supabase.from('settings').select('*').limit(1).maybeSingle();
  if (error) throw error;
  return (data as Setting | null) ?? null;
}

export async function saveSettings(setting: Partial<Setting>) {
  const existing = await fetchSettings();
  if (existing?.id) {
    const { error } = await supabase.from('settings').update(setting).eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('settings').insert({
      shop_name: setting.shop_name ?? 'Shop quần áo nữ',
      shop_phone: setting.shop_phone ?? null,
      shop_address: setting.shop_address ?? null,
    });
    if (error) throw error;
  }
}

export async function buildBackupPayload() {
  const [customers, orders, orderItems, products, productVariants, inventory, settings] = await Promise.all([
    supabase.from('customers').select('*'),
    supabase.from('orders').select('*'),
    supabase.from('order_items').select('*'),
    supabase.from('products').select('*'),
    supabase.from('product_variants').select('*'),
    supabase.from('inventory').select('*'),
    supabase.from('settings').select('*'),
  ]);

  for (const result of [customers, orders, orderItems, products, productVariants, inventory, settings]) {
    if (result.error) throw result.error;
  }

  return {
    customers: customers.data ?? [],
    orders: orders.data ?? [],
    order_items: orderItems.data ?? [],
    products: products.data ?? [],
    product_variants: productVariants.data ?? [],
    inventory: inventory.data ?? [],
    settings: settings.data ?? [],
    exported_at: new Date().toISOString(),
  } satisfies BackupPayload;
}

export async function restoreBackup(payload: BackupPayload) {
  await supabase.from('order_items').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('orders').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('inventory').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('product_variants').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('products').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('customers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('settings').delete().neq('id', '00000000-0000-0000-0000-000000000000');

  if (payload.customers.length) await supabase.from('customers').insert(payload.customers);
  if (payload.products.length) await supabase.from('products').insert(payload.products);
  if (payload.product_variants.length) await supabase.from('product_variants').insert(payload.product_variants);
  if (payload.inventory.length) await supabase.from('inventory').insert(payload.inventory);
  if (payload.orders.length) await supabase.from('orders').insert(payload.orders);
  if (payload.order_items.length) await supabase.from('order_items').insert(payload.order_items);
  if (payload.settings.length) await supabase.from('settings').insert(payload.settings);
}

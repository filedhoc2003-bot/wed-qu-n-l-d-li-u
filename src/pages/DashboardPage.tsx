import { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui';
import { StatCard } from '@/components/StatCard';
import { fetchOrders, fetchProductRows } from '@/lib/db';
import { currency, number } from '@/lib/utils';
import type { DashboardStats, Order } from '@/types';
import { supabase } from '@/lib/supabase';

function computeStats(orders: Order[]): DashboardStats {
  return {
    totalRevenue: orders.filter((o) => o.status === 'Hoàn thành').reduce((sum, item) => sum + item.total_amount, 0),
    totalOrders: orders.length,
    completedOrders: orders.filter((o) => o.status === 'Hoàn thành').length,
    shippingOrders: orders.filter((o) => o.status === 'Đang giao').length,
    cancelledOrders: orders.filter((o) => o.status === 'Hủy đơn').length,
    soldProducts: orders.filter((o) => o.status !== 'Hủy đơn').reduce((sum, item) => sum + item.quantity, 0),
  };
}

export function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [productsCount, setProductsCount] = useState(0);

  const loadData = async () => {
    const [ordersData, products] = await Promise.all([fetchOrders(), fetchProductRows()]);
    setOrders(ordersData);
    setProductsCount(products.length);
  };

  useEffect(() => {
    loadData();
    const channel = supabase
      .channel('dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variants' }, loadData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const stats = useMemo(() => computeStats(orders), [orders]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <StatCard title="Tổng doanh thu" value={currency.format(stats.totalRevenue)} description="Realtime từ đơn hoàn thành" />
        <StatCard title="Tổng đơn hàng" value={number.format(stats.totalOrders)} description="Toàn bộ đơn trong hệ thống" />
        <StatCard title="Đơn hoàn thành" value={number.format(stats.completedOrders)} description="Đã giao thành công" />
        <StatCard title="Đơn đang giao" value={number.format(stats.shippingOrders)} description="Đang xử lý vận chuyển" />
        <StatCard title="Đơn hủy" value={number.format(stats.cancelledOrders)} description="Đơn bị hủy" />
        <StatCard title="Tổng sản phẩm bán" value={number.format(stats.soldProducts)} description="Tổng số lượng đã bán" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_0.7fr]">
        <Card className="p-5">
          <h3 className="text-lg font-bold text-slate-900">Tình hình hoạt động</h3>
          <div className="mt-4 space-y-4">
            {[
              { label: 'Chờ xác nhận', count: orders.filter((o) => o.status === 'Chờ xác nhận').length, color: 'bg-amber-500' },
              { label: 'Đang giao', count: orders.filter((o) => o.status === 'Đang giao').length, color: 'bg-blue-500' },
              { label: 'Hoàn thành', count: orders.filter((o) => o.status === 'Hoàn thành').length, color: 'bg-emerald-500' },
              { label: 'Hoàn đơn', count: orders.filter((o) => o.status === 'Hoàn đơn').length, color: 'bg-orange-500' },
              { label: 'Hủy đơn', count: orders.filter((o) => o.status === 'Hủy đơn').length, color: 'bg-red-500' },
            ].map((item) => {
              const percent = orders.length ? Math.round((item.count / orders.length) * 100) : 0;
              return (
                <div key={item.label}>
                  <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-600">
                    <span>{item.label}</span>
                    <span>{item.count} đơn • {percent}%</span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100">
                    <div className={`h-3 rounded-full ${item.color}`} style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-lg font-bold text-slate-900">Tổng quan kho & vận hành</h3>
          <div className="mt-4 space-y-3 text-sm text-slate-600">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="font-semibold text-slate-800">Biến thể sản phẩm</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{number.format(productsCount)}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="font-semibold text-slate-800">Realtime đồng bộ</p>
              <p className="mt-2">Mọi cập nhật đơn hàng, tồn kho và dashboard đều tải lại tự động qua Supabase Realtime.</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="font-semibold text-slate-800">Lưu trữ vĩnh viễn</p>
              <p className="mt-2">Dữ liệu không phụ thuộc LocalStorage. Sau khi F5, tắt trình duyệt hoặc đăng nhập lại, app sẽ đọc lại dữ liệu trực tiếp từ Supabase.</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

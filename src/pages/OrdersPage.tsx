import { useEffect, useMemo, useRef, useState } from "react";
import { Card, Button, SecondaryButton, Input, Select } from "@/components/ui";
import { deleteOrders, fetchOrders, persistOrder } from "@/lib/db";
import { currency, monthValue, todayValue, toNumber } from "@/lib/utils";
import { ORDER_STATUSES, type Order, type SaveState } from "@/types";
import { supabase } from "@/lib/supabase";
import * as XLSX from "xlsx";
import { Download, Plus, Printer, RefreshCcw, Trash2 } from "lucide-react";

interface OrdersPageProps {
  onSaveStateChange: (state: SaveState) => void;
  isOnline: boolean;
}

type OrderKey = keyof Order;

const editableColumns: {
  key: OrderKey;
  label: string;
  type?: "number" | "date" | "select";
  width?: string;
}[] = [
  { key: "order_date", label: "Ngày", type: "date", width: "140px" },
  { key: "customer_name", label: "Tên khách hàng", width: "200px" },
  { key: "phone", label: "Số điện thoại", width: "140px" },
  { key: "address", label: "Địa chỉ", width: "240px" },
  { key: "facebook_url", label: "Facebook khách hàng", width: "220px" },
  { key: "product_name", label: "Sản phẩm", width: "180px" },
  { key: "color", label: "Màu sắc", width: "120px" },
  { key: "size", label: "Size", width: "100px" },
  { key: "quantity", label: "Số lượng", type: "number", width: "100px" },
  { key: "sale_price", label: "Giá bán", type: "number", width: "140px" },
  { key: "shipping_fee", label: "Phí ship", type: "number", width: "140px" },
  { key: "status", label: "Trạng thái", type: "select", width: "160px" },
  { key: "note", label: "Ghi chú", width: "220px" },
];

function createBlankOrder(): Order {
  const now = Date.now();
  return {
    id: `temp-${now}-${Math.random().toString(36).slice(2, 8)}`,
    order_code: "Tự động",
    order_date: todayValue(),
    customer_id: null,
    customer_name: "",
    phone: "",
    address: "",
    facebook_url: "",
    product_name: "",
    color: "",
    size: "",
    quantity: 1,
    sale_price: 0,
    shipping_fee: 0,
    total_amount: 0,
    status: "Chờ xác nhận",
    note: "",
    product_variant_id: null,
  };
}

function recalcOrder(order: Order): Order {
  const quantity = Math.max(1, toNumber(order.quantity));
  const salePrice = Math.max(0, toNumber(order.sale_price));
  const shippingFee = Math.max(0, toNumber(order.shipping_fee));
  return {
    ...order,
    quantity,
    sale_price: salePrice,
    shipping_fee: shippingFee,
    total_amount: quantity * salePrice + shippingFee,
  };
}

export function OrdersPage({ onSaveStateChange, isOnline }: OrdersPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState(monthValue());
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const refs = useRef<
    Record<string, HTMLInputElement | HTMLSelectElement | null>
  >({});
  const timersRef = useRef<Record<string, number>>({});
  const ordersRef = useRef<Order[]>([]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  const loadData = async () => {
    const data = await fetchOrders();
    setOrders(data.map(recalcOrder));
  };

  useEffect(() => {
    loadData();

    return () => {
      Object.values(timersRef.current).forEach((timer) =>
        window.clearTimeout(timer),
      );
    };
  }, []);

  useEffect(() => {
    if (!isOnline) {
      onSaveStateChange({ state: "offline" });
    }
  }, [isOnline, onSaveStateChange]);

  const filteredOrders = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return [...orders]
      .filter((order) => {
        if (statusFilter !== "all" && order.status !== statusFilter)
          return false;
        if (dateFilter && order.order_date !== dateFilter) return false;
        if (monthFilter && !order.order_date.startsWith(monthFilter))
          return false;
        if (!keyword) return true;
        return [
          order.order_code,
          order.customer_name,
          order.phone,
          order.address,
          order.facebook_url,
          order.product_name,
          order.color,
          order.size,
          order.note,
        ]
          .join(" ")
          .toLowerCase()
          .includes(keyword);
      })
      .sort((a, b) =>
        sortDirection === "desc"
          ? b.order_date.localeCompare(a.order_date)
          : a.order_date.localeCompare(b.order_date),
      );
  }, [orders, search, statusFilter, dateFilter, monthFilter, sortDirection]);

  const focusCell = (rowIndex: number, colIndex: number) => {
    const row = filteredOrders[rowIndex];
    const column = editableColumns[colIndex];
    if (!row || !column) return;
    const refKey = `${row.id}-${column.key}`;
    refs.current[refKey]?.focus();
    if (refs.current[refKey] instanceof HTMLInputElement)
      refs.current[refKey]?.select();
  };

  const scheduleSave = (id: string) => {
    if (!isOnline) {
      onSaveStateChange({ state: "offline" });
      return;
    }

    if (timersRef.current[id]) window.clearTimeout(timersRef.current[id]);

    onSaveStateChange({ state: "syncing" });
    timersRef.current[id] = window.setTimeout(async () => {
      const current = ordersRef.current.find((item) => item.id === id);
      if (!current) return;
      try {
        const saved = await persistOrder(current);
        setOrders((prev) =>
          prev.map((item) => (item.id === id ? recalcOrder(saved) : item)),
        );
        onSaveStateChange({
          state: "saved",
          updatedAt: new Date().toISOString(),
        });
      } catch (error) {
        console.error(error);
        onSaveStateChange({
          state: isOnline ? "saved" : "offline",
          updatedAt: new Date().toISOString(),
          message: String(error),
        });
      }
    }, 500);
  };

  const updateCell = (id: string, key: OrderKey, value: string | number) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== id) return order;
        const updated = recalcOrder({ ...order, [key]: value } as Order);
        return updated;
      }),
    );
    scheduleSave(id);
  };

  const addRow = () => {
    const row = createBlankOrder();
    setOrders((prev) => [row, ...prev]);
    setTimeout(() => focusCell(0, 0), 50);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredOrders.map((item) => item.id);
    const allSelected = visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(
      allSelected
        ? selectedIds.filter((id) => !visibleIds.includes(id))
        : Array.from(new Set([...selectedIds, ...visibleIds])),
    );
  };

  const deleteSelected = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Xóa ${selectedIds.length} dòng đã chọn?`)) return;
    const persistedIds = selectedIds.filter((id) => !id.startsWith("temp-"));
    const tempIds = selectedIds.filter((id) => id.startsWith("temp-"));
    if (persistedIds.length) {
      onSaveStateChange({ state: "syncing" });
      await deleteOrders(persistedIds);
    }
    if (tempIds.length) {
      setOrders((prev) => prev.filter((item) => !tempIds.includes(item.id)));
    }
    setSelectedIds([]);
    onSaveStateChange({ state: "saved", updatedAt: new Date().toISOString() });
    await loadData();
  };

  const printOrder = (order: Order) => {
    const popup = window.open("", "_blank", "width=900,height=700");
    if (!popup) return;
    popup.document.write(`
      <html>
        <head><title>In đơn ${order.order_code}</title></head>
        <body style="font-family: Arial, sans-serif; padding: 24px;">
          <h1>Đơn hàng ${order.order_code}</h1>
          <p><strong>Ngày:</strong> ${order.order_date}</p>
          <p><strong>Khách hàng:</strong> ${order.customer_name}</p>
          <p><strong>SĐT:</strong> ${order.phone}</p>
          <p><strong>Địa chỉ:</strong> ${order.address}</p>
          <p><strong>Sản phẩm:</strong> ${order.product_name} - ${order.color} - ${order.size}</p>
          <p><strong>Số lượng:</strong> ${order.quantity}</p>
          <p><strong>Giá bán:</strong> ${currency.format(order.sale_price)}</p>
          <p><strong>Phí ship:</strong> ${currency.format(order.shipping_fee)}</p>
          <p><strong>Thành tiền:</strong> ${currency.format(order.total_amount)}</p>
          <p><strong>Trạng thái:</strong> ${order.status}</p>
          <p><strong>Ghi chú:</strong> ${order.note || "—"}</p>
          <script>window.print();</script>
        </body>
      </html>
    `);
    popup.document.close();
  };

  const exportExcel = () => {
    const data = filteredOrders.map((order) => ({
      "Mã đơn": order.order_code,
      Ngày: order.order_date,
      "Tên khách hàng": order.customer_name,
      "Số điện thoại": order.phone,
      "Địa chỉ": order.address,
      "Facebook khách hàng": order.facebook_url,
      "Sản phẩm": order.product_name,
      "Màu sắc": order.color,
      Size: order.size,
      "Số lượng": order.quantity,
      "Giá bán": order.sale_price,
      "Phí ship": order.shipping_fee,
      "Thành tiền": order.total_amount,
      "Trạng thái": order.status,
      "Ghi chú": order.note,
    }));
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Orders");
    XLSX.writeFile(workbook, `quan-ly-don-hang-${Date.now()}.xlsx`);
  };

  const applyPastedData = (
    startRowIndex: number,
    startColIndex: number,
    text: string,
  ) => {
    const matrix = text
      .split(/\r?\n/)
      .filter(Boolean)
      .map((row) => row.split("\t"));
    const nextOrders = [...ordersRef.current];
    const touched = new Set<string>();

    while (nextOrders.length < startRowIndex + matrix.length) {
      nextOrders.push(createBlankOrder());
    }

    matrix.forEach((rowValues, rowOffset) => {
      const row = nextOrders[startRowIndex + rowOffset];
      rowValues.forEach((value, colOffset) => {
        const column = editableColumns[startColIndex + colOffset];
        if (!column) return;
        (row as any)[column.key] =
          column.type === "number" ? toNumber(value) : value;
      });
      nextOrders[startRowIndex + rowOffset] = recalcOrder(row);
      touched.add(row.id);
    });

    setOrders(nextOrders);
    touched.forEach((id) => scheduleSave(id));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      {/* Header */}
      <Card className="overflow-hidden rounded-3xl border-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 p-8 text-white shadow-2xl">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-3xl font-bold">📦 Quản lý đơn hàng</h1>

            <p className="mt-2 text-blue-100">
              Quản lý đơn hàng Facebook • TikTok • Livestream
            </p>

            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <div className="rounded-xl bg-white/20 px-3 py-2 backdrop-blur">
                Tổng đơn: <b>{filteredOrders.length}</b>
              </div>

              <div className="rounded-xl bg-white/20 px-3 py-2 backdrop-blur">
                Đã chọn: <b>{selectedIds.length}</b>
              </div>

              <div className="rounded-xl bg-white/20 px-3 py-2 backdrop-blur">
                Doanh thu:
                <b className="ml-1">
                  {currency.format(
                    filteredOrders.reduce(
                      (sum, item) => sum + item.total_amount,
                      0,
                    ),
                  )}
                </b>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              onClick={addRow}
              className="rounded-xl bg-white text-slate-900 hover:bg-slate-100"
            >
              <Plus className="mr-2 h-4 w-4" />
              Thêm đơn
            </Button>

            <Button
              onClick={exportExcel}
              className="rounded-xl bg-green-500 text-white hover:bg-green-600"
            >
              <Download className="mr-2 h-4 w-4" />
              Excel
            </Button>

            <Button
              onClick={deleteSelected}
              disabled={!selectedIds.length}
              className="rounded-xl bg-red-500 text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Xóa ({selectedIds.length})
            </Button>

            <Button
              onClick={loadData}
              className="rounded-xl bg-blue-500 text-white hover:bg-blue-700"
            >
              <RefreshCcw className="mr-2 h-4 w-4" />
              Đồng bộ
            </Button>
          </div>
        </div>
      </Card>

      {/* Bộ lọc */}
      <Card className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg">
        <div className="mb-4">
          <h3 className="font-bold text-slate-800">🔍 Bộ lọc dữ liệu</h3>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên khách, sản phẩm..."
            className="rounded-xl"
          />

          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-xl"
          />

          <Input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-xl"
          />

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl"
          >
            <option value="all">Tất cả trạng thái</option>
            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </Select>

          <Select
            value={sortDirection}
            onChange={(e) => setSortDirection(e.target.value as "asc" | "desc")}
            className="rounded-xl"
          >
            <option value="desc">Mới nhất</option>
            <option value="asc">Cũ nhất</option>
          </Select>
        </div>
      </Card>

      {/* Bảng */}
      <Card className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b bg-slate-50 px-6 py-4">
          <h3 className="font-bold text-slate-800">Danh sách đơn hàng</h3>

          <div className="text-sm text-slate-500">
            Tổng đơn: {filteredOrders.length}
          </div>
        </div>

        <div className="overflow-auto">
          <table className="min-w-[1800px] text-sm">
            <thead className="sticky top-0 z-20 bg-slate-100">
              <tr>
                <th className="px-4 py-4 text-center">
                  <input
                    type="checkbox"
                    checked={
                      filteredOrders.length > 0 &&
                      filteredOrders.every((item) =>
                        selectedIds.includes(item.id),
                      )
                    }
                    onChange={toggleSelectAllVisible}
                  />
                </th>

                <th className="px-4 py-4 text-left font-bold text-slate-700">
                  Mã đơn
                </th>

                {editableColumns.map((column) => (
                  <th
                    key={String(column.key)}
                    className="px-4 py-4 text-left font-bold text-slate-700"
                    style={{ minWidth: column.width }}
                  >
                    {column.label}
                  </th>
                ))}

                <th className="px-4 py-4 text-left font-bold text-slate-700">
                  Thành tiền
                </th>

                <th className="px-4 py-4 text-center font-bold text-slate-700">
                  In
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredOrders.map((order, rowIndex) => (
                <tr
                  key={order.id}
                  className="
                border-t
                transition-all
                hover:bg-blue-50
                even:bg-slate-50/50
              "
                >
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(order.id)}
                      onChange={() => toggleSelect(order.id)}
                    />
                  </td>

                  <td className="px-4 py-3 font-bold text-blue-600">
                    {order.order_code}
                  </td>

                  {editableColumns.map((column, colIndex) => {
                    const refKey = `${order.id}-${column.key}`;

                    const commonProps = {
                      ref: (
                        element: HTMLInputElement | HTMLSelectElement | null,
                      ) => {
                        refs.current[refKey] = element;
                      },

                      onKeyDown: (
                        event: React.KeyboardEvent<
                          HTMLInputElement | HTMLSelectElement
                        >,
                      ) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          focusCell(rowIndex + 1, colIndex);
                        }
                      },

                      className:
                        "h-11 w-full rounded-lg border border-transparent bg-transparent px-3 transition focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100",
                    };

                    return (
                      <td key={String(column.key)} className="px-2 py-2">
                        {column.type === "select" ? (
                          <select
                            {...commonProps}
                            value={String(order[column.key] ?? "")}
                            onChange={(e) =>
                              updateCell(order.id, column.key, e.target.value)
                            }
                          >
                            {ORDER_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            {...commonProps}
                            type={
                              column.type === "number"
                                ? "number"
                                : column.type === "date"
                                  ? "date"
                                  : "text"
                            }
                            value={order[column.key] ?? ""}
                            onChange={(e) =>
                              updateCell(
                                order.id,
                                column.key,
                                column.type === "number"
                                  ? toNumber(e.target.value)
                                  : e.target.value,
                              )
                            }
                          />
                        )}
                      </td>
                    );
                  })}

                  <td className="px-4 py-3 font-bold text-green-600">
                    {currency.format(order.total_amount)}
                  </td>

                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => printOrder(order)}
                      className="
                    rounded-xl
                    bg-indigo-500
                    p-2
                    text-white
                    shadow-md
                    transition
                    hover:bg-indigo-600
                  "
                    >
                      <Printer className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Card, Button, SecondaryButton, Dialog, DialogContent, DialogTrigger, Input, Label } from '@/components/ui';
import { deleteProductVariant, fetchProductRows, type ProductSheetRow, upsertProduct, uploadProductImage } from '@/lib/db';
import { currency, number } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import type { SaveState } from '@/types';
import { Pencil, Plus, Trash2, Upload } from 'lucide-react';

interface ProductsPageProps {
  onSaveStateChange: (state: SaveState) => void;
}

const emptyForm = {
  id: '',
  product_id: '',
  image_url: '',
  product_code: '',
  product_name: '',
  color: '',
  size: '',
  cost_price: 0,
  sale_price: 0,
  stock: 0,
};

export function ProductsPage({ onSaveStateChange }: ProductsPageProps) {
  const [rows, setRows] = useState<ProductSheetRow[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');

  const loadData = async () => {
    const data = await fetchProductRows();
    setRows(data);
  };

  useEffect(() => {
    loadData();
    const channel = supabase
      .channel('products-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variants' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, loadData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const filteredRows = useMemo(() => {
    const keyword = search.toLowerCase();
    return rows.filter((item) =>
      [item.product_code, item.product_name, item.color, item.size, item.sku].join(' ').toLowerCase().includes(keyword),
    );
  }, [rows, search]);

  const onEdit = (row: ProductSheetRow) => {
    setForm({
      id: row.id,
      product_id: row.product_id,
      image_url: row.image_url ?? '',
      product_code: row.product_code,
      product_name: row.product_name,
      color: row.color,
      size: row.size,
      cost_price: row.cost_price,
      sale_price: row.sale_price,
      stock: row.stock,
    });
    setOpen(true);
  };

  const onDelete = async (id: string) => {
    if (!window.confirm('Xóa biến thể sản phẩm này?')) return;
    onSaveStateChange({ state: 'syncing' });
    await deleteProductVariant(id);
    onSaveStateChange({ state: 'saved', updatedAt: new Date().toISOString() });
    await loadData();
  };

  const onFileChange = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    onSaveStateChange({ state: 'syncing' });
    try {
      const imageUrl = await uploadProductImage(file);
      setForm((prev) => ({ ...prev, image_url: imageUrl }));
      onSaveStateChange({ state: 'saved', updatedAt: new Date().toISOString() });
    } finally {
      setUploading(false);
    }
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    onSaveStateChange({ state: 'syncing' });
    await upsertProduct({
      ...form,
      image_url: form.image_url || null,
      cost_price: Number(form.cost_price),
      sale_price: Number(form.sale_price),
      stock: Number(form.stock),
    });
    onSaveStateChange({ state: 'saved', updatedAt: new Date().toISOString() });
    setOpen(false);
    setForm(emptyForm);
    await loadData();
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Quản lý sản phẩm</h3>
            <p className="text-sm text-slate-500">Thêm / sửa / xóa sản phẩm, upload ảnh và quản lý tồn kho realtime.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm mã, tên, màu, size..." className="sm:w-80" />
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => setForm(emptyForm)}><Plus className="mr-2 h-4 w-4" />Thêm sản phẩm</Button>
              </DialogTrigger>
              <DialogContent>
                <h3 className="text-xl font-bold text-slate-900">{form.id ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm mới'}</h3>
                <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={onSubmit}>
                  <div>
                    <Label>Mã sản phẩm</Label>
                    <Input value={form.product_code} onChange={(e) => setForm((p) => ({ ...p, product_code: e.target.value }))} required />
                  </div>
                  <div>
                    <Label>Tên sản phẩm</Label>
                    <Input value={form.product_name} onChange={(e) => setForm((p) => ({ ...p, product_name: e.target.value }))} required />
                  </div>
                  <div>
                    <Label>Màu sắc</Label>
                    <Input value={form.color} onChange={(e) => setForm((p) => ({ ...p, color: e.target.value }))} required />
                  </div>
                  <div>
                    <Label>Size</Label>
                    <Input value={form.size} onChange={(e) => setForm((p) => ({ ...p, size: e.target.value }))} required />
                  </div>
                  <div>
                    <Label>Giá nhập</Label>
                    <Input type="number" value={form.cost_price} onChange={(e) => setForm((p) => ({ ...p, cost_price: Number(e.target.value) }))} required />
                  </div>
                  <div>
                    <Label>Giá bán</Label>
                    <Input type="number" value={form.sale_price} onChange={(e) => setForm((p) => ({ ...p, sale_price: Number(e.target.value) }))} required />
                  </div>
                  <div>
                    <Label>Tồn kho</Label>
                    <Input type="number" value={form.stock} onChange={(e) => setForm((p) => ({ ...p, stock: Number(e.target.value) }))} required />
                  </div>
                  <div>
                    <Label>Ảnh sản phẩm</Label>
                    <div className="flex items-center gap-2">
                      <Input value={form.image_url} onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))} placeholder="Hoặc upload ảnh" />
                      <label className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600">
                        <Upload className="mr-2 h-4 w-4" />
                        {uploading ? 'Đang tải...' : 'Upload'}
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => onFileChange(e.target.files?.[0])} />
                      </label>
                    </div>
                  </div>
                  {form.image_url && (
                    <div className="md:col-span-2">
                      <img src={form.image_url} alt={form.product_name} className="h-40 rounded-2xl object-cover" />
                    </div>
                  )}
                  <div className="flex justify-end gap-2 md:col-span-2">
                    <SecondaryButton type="button" onClick={() => setOpen(false)}>Đóng</SecondaryButton>
                    <Button type="submit">Lưu sản phẩm</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {['Ảnh', 'Mã SP', 'Tên sản phẩm', 'Màu', 'Size', 'Giá nhập', 'Giá bán', 'Tồn kho', 'SKU', 'Hành động'].map((head) => (
                  <th key={head} className="px-4 py-3 font-semibold">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">{row.image_url ? <img src={row.image_url} alt={row.product_name} className="h-14 w-14 rounded-xl object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-500">No image</div>}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{row.product_code}</td>
                  <td className="px-4 py-3">{row.product_name}</td>
                  <td className="px-4 py-3">{row.color}</td>
                  <td className="px-4 py-3">{row.size}</td>
                  <td className="px-4 py-3">{currency.format(row.cost_price)}</td>
                  <td className="px-4 py-3">{currency.format(row.sale_price)}</td>
                  <td className="px-4 py-3 font-semibold">{number.format(row.stock)}</td>
                  <td className="px-4 py-3 text-slate-500">{row.sku}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <SecondaryButton className="px-3 py-2" onClick={() => onEdit(row)}><Pencil className="h-4 w-4" /></SecondaryButton>
                      <SecondaryButton className="px-3 py-2 text-red-600" onClick={() => onDelete(row.id)}><Trash2 className="h-4 w-4" /></SecondaryButton>
                    </div>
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

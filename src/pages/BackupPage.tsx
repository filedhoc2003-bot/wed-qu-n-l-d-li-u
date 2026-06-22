import { useEffect, useState } from 'react';
import { buildBackupPayload, fetchSettings, restoreBackup, saveSettings, type BackupPayload } from '@/lib/db';
import { Card, Button, Input, Label, SecondaryButton } from '@/components/ui';
import type { SaveState, Setting } from '@/types';

interface BackupPageProps {
  onSaveStateChange: (state: SaveState) => void;
}

export function BackupPage({ onSaveStateChange }: BackupPageProps) {
  const [settings, setSettings] = useState<Partial<Setting>>({
    shop_name: 'Shop quần áo nữ',
    shop_phone: '',
    shop_address: '',
  });

  useEffect(() => {
    fetchSettings().then((data) => {
      if (data) setSettings(data);
    });
  }, []);

  const onExportBackup = async () => {
    const payload = await buildBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `backup-quan-ly-don-hang-${Date.now()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const onRestoreBackup = async (file?: File) => {
    if (!file) return;
    if (!window.confirm('Restore sẽ ghi đè dữ liệu hiện tại. Tiếp tục?')) return;
    onSaveStateChange({ state: 'syncing' });
    const text = await file.text();
    const payload = JSON.parse(text) as BackupPayload;
    await restoreBackup(payload);
    onSaveStateChange({ state: 'saved', updatedAt: new Date().toISOString() });
    alert('Restore thành công. Vui lòng tải lại trang để đồng bộ dữ liệu mới nhất.');
  };

  const onSaveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    onSaveStateChange({ state: 'syncing' });
    await saveSettings(settings);
    onSaveStateChange({ state: 'saved', updatedAt: new Date().toISOString() });
    alert('Đã lưu cấu hình shop.');
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
      <Card className="p-5">
        <h3 className="text-lg font-bold text-slate-900">Backup & Restore dữ liệu</h3>
        <p className="mt-1 text-sm text-slate-500">Xuất toàn bộ customers, orders, order_items, products, product_variants, inventory và settings thành file JSON.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={onExportBackup}>Backup dữ liệu</Button>
          <label className="inline-flex cursor-pointer items-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">
            Restore dữ liệu
            <input type="file" accept="application/json" className="hidden" onChange={(e) => onRestoreBackup(e.target.files?.[0])} />
          </label>
        </div>
        <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
          <p className="font-semibold text-slate-800">Lưu ý vận hành</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Dữ liệu chính luôn lưu trực tiếp trên Supabase Database.</li>
            <li>Backup là lớp bảo vệ bổ sung để khôi phục khi cần.</li>
            <li>Realtime sẽ cập nhật lại dữ liệu sau khi restore hoàn tất.</li>
          </ul>
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="text-lg font-bold text-slate-900">Cài đặt shop</h3>
        <form className="mt-4 space-y-4" onSubmit={onSaveSettings}>
          <div>
            <Label>Tên shop</Label>
            <Input value={settings.shop_name ?? ''} onChange={(e) => setSettings((prev) => ({ ...prev, shop_name: e.target.value }))} />
          </div>
          <div>
            <Label>Số điện thoại shop</Label>
            <Input value={settings.shop_phone ?? ''} onChange={(e) => setSettings((prev) => ({ ...prev, shop_phone: e.target.value }))} />
          </div>
          <div>
            <Label>Địa chỉ shop</Label>
            <Input value={settings.shop_address ?? ''} onChange={(e) => setSettings((prev) => ({ ...prev, shop_address: e.target.value }))} />
          </div>
          <div className="flex gap-2">
            <Button type="submit">Lưu cài đặt</Button>
            <SecondaryButton type="button" onClick={() => setSettings({ shop_name: 'Shop quần áo nữ', shop_phone: '', shop_address: '' })}>Đặt lại form</SecondaryButton>
          </div>
        </form>
      </Card>
    </div>
  );
}

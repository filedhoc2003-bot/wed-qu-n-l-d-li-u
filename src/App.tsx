import { Routes, Route } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { DashboardPage } from '@/pages/DashboardPage';
import { OrdersPage } from '@/pages/OrdersPage';
import { ProductsPage } from '@/pages/ProductsPage';
import { BackupPage } from '@/pages/BackupPage';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useEffect, useState } from 'react';
import type { SaveState } from '@/types';

export default function App() {
  const isOnline = useOnlineStatus();
  const [saveState, setSaveState] = useState<SaveState>({ state: 'saved' });

  useEffect(() => {
    if (!isOnline) setSaveState({ state: 'offline' });
    if (isOnline && saveState.state === 'offline') setSaveState({ state: 'saved', updatedAt: new Date().toISOString() });
  }, [isOnline]);

  return (
    <AppShell saveState={saveState}>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/orders" element={<OrdersPage onSaveStateChange={setSaveState} isOnline={isOnline} />} />
        <Route path="/products" element={<ProductsPage onSaveStateChange={setSaveState} />} />
        <Route path="/backup" element={<BackupPage onSaveStateChange={setSaveState} />} />
      </Routes>
    </AppShell>
  );
}

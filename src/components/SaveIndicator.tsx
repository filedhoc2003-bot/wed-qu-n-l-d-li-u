import { Badge } from '@/components/ui';
import type { SaveState } from '@/types';
import { CheckCircle2, CloudOff, RefreshCw } from 'lucide-react';

export function SaveIndicator({ saveState }: { saveState: SaveState }) {
  if (saveState.state === 'offline') {
    return (
      <Badge className="gap-2 bg-red-100 text-red-700">
        <CloudOff className="h-4 w-4" />
        Mất kết nối
      </Badge>
    );
  }

  if (saveState.state === 'syncing') {
    return (
      <Badge className="gap-2 bg-amber-100 text-amber-700">
        <RefreshCw className="h-4 w-4 animate-spin" />
        Đang đồng bộ...
      </Badge>
    );
  }

  return (
    <Badge className="gap-2 bg-emerald-100 text-emerald-700">
      <CheckCircle2 className="h-4 w-4" />
      Đã lưu{saveState.updatedAt ? ` • ${new Date(saveState.updatedAt).toLocaleTimeString('vi-VN')}` : ''}
    </Badge>
  );
}

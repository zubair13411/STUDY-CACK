import React from 'react';
import { RefreshCw, WifiOff, Check, AlertTriangle, Clock } from 'lucide-react';
import { formatSyncStatusLabel, t, type AppLanguage, type SyncStatus } from '../../core/src';

interface SyncBadgeProps {
  status: SyncStatus;
  pendingCount: number;
  conflictCount: number;
  onRetrySync?: () => void;
  language?: AppLanguage;
}

export const SyncStatusControl: React.FC<SyncBadgeProps> = ({
  status,
  pendingCount,
  conflictCount,
  onRetrySync,
  language = 'en',
}) => {
  const copy = t(language);
  const label = formatSyncStatusLabel(status, pendingCount, conflictCount, copy, language);

  const Icon =
    conflictCount > 0 || status === 'failed'
      ? AlertTriangle
      : status === 'offline'
      ? WifiOff
      : status === 'syncing'
      ? RefreshCw
      : status === 'pending'
      ? Clock
      : Check;

  return (
    <button
      type="button"
      onClick={onRetrySync}
      title={copy.sync.checkTitle}
      className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg bg-[#FAF8F1] dark:bg-[#24231F] text-[#24231F] dark:text-[#FAF8F1] hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26] transition-colors whitespace-nowrap shrink-0"
    >
      <Icon className={`w-3.5 h-3.5 ${status === 'syncing' ? 'animate-spin' : ''}`} aria-hidden="true" />
      <span className="tabular-nums">{label}</span>
    </button>
  );
};

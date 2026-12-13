





import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  captureQuotaCacheGeneration,
  commitIfQuotaCacheCurrent,
  useNotificationStore,
} from '@/stores';
import { getQuotaMap, getQuotaSetter, type QuotaAdapter } from '@/features/quota/providers';
import type { AuthFileItem, CodexQuotaState } from '@/types';
import { getQuotaCacheKey } from '@/utils/quota/identity';
import { selectableResetCredits } from '@/utils/quota/resetCredits';

export function useCodexReset(name: string) {
  const { t } = useTranslation();
  const showNotification = useNotificationStore((state) => state.showNotification);
  const [busy, setBusy] = useState(false);

  const reset = useCallback(
    async (file: AuthFileItem, adapter: QuotaAdapter): Promise<boolean> => {
      const resetQuota = adapter.resetQuota;
      if (!resetQuota || busy) return false;
      const cacheKey = getQuotaCacheKey(file);
      // Redeem the credit that expires first, the same default upstream's picker selects.
      const quota = getQuotaMap(adapter)[cacheKey] as CodexQuotaState | undefined;
      const credit = selectableResetCredits(quota?.rateLimitResetCredits ?? [])[0];
      if (!credit) {
        showNotification(t('codex_quota.reset_credit_unavailable'), 'warning');
        return false;
      }
      const cacheGeneration = captureQuotaCacheGeneration(file.name);
      const setQuota = getQuotaSetter(adapter);
      setBusy(true);
      try {
        const state = await resetQuota(file, t, credit.id);
        commitIfQuotaCacheCurrent(cacheGeneration, () => {
          setQuota((prev) => ({ ...prev, [cacheKey]: state }));
          if (state.status === 'error') {
            showNotification(state.error ?? t('common.unknown_error'), 'warning');
          } else {
            showNotification(t('codex_quota.reset_success', { name }), 'success');
          }
        });
        if (state.status === 'error') return false;
        return true;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : t('common.unknown_error');
        commitIfQuotaCacheCurrent(cacheGeneration, () => {
          showNotification(t('codex_quota.reset_failed', { name, message }), 'error');
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, name, showNotification, t]
  );

  return { busy, reset };
}

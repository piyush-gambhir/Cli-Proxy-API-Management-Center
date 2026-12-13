




import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IconEye,
  IconEyeOff,
  IconPlus,
  IconRefreshCw,
  IconSearch,
  IconX,
} from '@/components/ui/icons';
import { useHeaderRefresh } from '@/hooks/useHeaderRefresh';
import { useInterval } from '@/hooks/useInterval';
import { useNow } from '@/hooks/useNow';
import { useAuthStore, useNotificationStore, useQuotaStore, useThemeStore } from '@/stores';
import type { AuthFileItem, ResolvedTheme } from '@/types';
import { copyToClipboard } from '@/utils/clipboard';
import { getQuotaCacheKey } from '@/utils/quota/identity';
import { isDisabledAuthFile } from '@/utils/quota/validators';
import { invalidateAuthFileDerivedCaches } from '@/features/authFiles/cacheInvalidation';
import { AuthFileModelsModal } from '@/features/authFiles/components/AuthFileModelsModal';
import { AuthFileRefreshResults } from '@/features/authFiles/components/AuthFileRefreshResults';
import { useModelCatalogSync } from '@/features/authFiles/hooks/useModelCatalogSync';
import {
  getTypeLabel,
  isRuntimeOnlyAuthFile,
  normalizeProviderKey,
} from '@/features/authFiles/constants';
import { useAuthFilesData } from '@/features/authFiles/hooks/useAuthFilesData';
import { useAuthFilesModels } from '@/features/authFiles/hooks/useAuthFilesModels';
import { useAuthFilesOauth } from '@/features/authFiles/hooks/useAuthFilesOauth';
import { useAuthFilesPrefixProxyEditor } from '@/features/authFiles/hooks/useAuthFilesPrefixProxyEditor';
import { buildWildcardSearch, matchesAuthFileSearch } from '@/features/authFiles/logic';
import { getAuthFileRefreshKey } from '@/features/authFiles/manualRefresh';
import { QUOTA_TAB_ORDER } from '@/features/quota/constants';
import { resolveQuotaProviderType, type QuotaFileEntry } from '@/features/quota/logic';
import { QUOTA_ADAPTERS, getQuotaSetter, type QuotaCardState } from '@/features/quota/providers';
import type { QuotaProviderType } from '@/features/quota/providers/types';
import { useQuotaActions } from '@/features/quota/hooks/useQuotaActions';
import { useQuotaBatchLoader } from '@/features/quota/hooks/useQuotaBatchLoader';
import { QuotaTimeline } from '@/features/quota/components/QuotaTimeline';
import { getQuotaDisplayName } from '@/utils/quota/identity';
import { schedulerQuotaState } from '@/ledger/scheduler';
import { maskEmails } from '@/ledger/maskEmail';
import { useLedgerUi } from '@/ledger/uiState';
import { useQuotaAutoLoad } from '@/ledger/useQuotaAutoLoad';
import { useSchedulerStatus } from '@/ledger/useSchedulerStatus';
import { AccountTabs } from '@/ledger/sections';
import { AccountRow } from './AccountRow';
import { AccountSheet } from './AccountSheet';
import { AddAccountSheet, type AddAccountSheetHandle } from './AddAccountSheet';
import { OAUTH_PROVIDERS } from '@/features/oauth/providers';
import { accountCooldown, accountHealth } from './accountHealth';
import { reauthenticationProvider } from './reauthentication';
import styles from './AccountsScreen.module.scss';


const SEARCH_MIN_ACCOUNTS = 9;

type AccountFilter = 'all' | 'attention' | 'cooling' | 'paused';
const FILTERS: AccountFilter[] = ['all', 'attention', 'cooling', 'paused'];

const providerKeyOf = (file: AuthFileItem) =>
  normalizeProviderKey(String(file.type ?? file.provider ?? ''));





const asActive = (file: AuthFileItem): AuthFileItem =>
  isDisabledAuthFile(file) ? { ...file, disabled: false } : file;


const providerRank = (key: string) => {
  const index = QUOTA_TAB_ORDER.indexOf(key as QuotaProviderType);
  return index === -1 ? QUOTA_TAB_ORDER.length : index;
};

export function AccountsScreen() {
  const { t } = useTranslation();
  const showNotification = useNotificationStore((state) => state.showNotification);
  const connectionStatus = useAuthStore((state) => state.connectionStatus);
  const resolvedTheme: ResolvedTheme = useThemeStore((state) => state.resolvedTheme);
  const showEmails = useLedgerUi((state) => state.showEmails);
  const toggleEmails = useLedgerUi((state) => state.toggleEmails);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AccountFilter>('all');
  const now = useNow();
  const [addOpen, setAddOpen] = useState(false);
  const accountSignIn = useRef<AddAccountSheetHandle>(null);
  const disableControls = connectionStatus !== 'connected';



  const {
    modelsModalOpen,
    modelsLoading,
    modelsList,
    modelsFileName,
    modelsFileType,
    modelsError,
    showModels,
    closeModelsModal,
    invalidateModels,
  } = useAuthFilesModels();

  const invalidateDerivedCaches = useCallback(
    (names?: string[]) => invalidateAuthFileDerivedCaches(invalidateModels, names),
    [invalidateModels]
  );

  const {
    files,
    loading,
    error,
    uploading,
    deleting,
    statusUpdating,
    fileInputRef,
    loadFiles,
    handleUploadClick,
    handleFileChange,
    handleDelete,
    handleDownload,
    handleStatusToggle,
    handleCooldownReset,
    cooldownResetting,
    handleRefreshAllCredentials,
    refreshingAllCredentials,
    refreshResults,
    closeRefreshResults,
  } = useAuthFilesData({ onFilesMutated: invalidateDerivedCaches });

  const { syncingModelCatalog, syncModelCatalog } = useModelCatalogSync(invalidateModels);


  const { excluded, loadExcluded } = useAuthFilesOauth();

  const {
    prefixProxyEditor,
    prefixProxyUpdatedText,
    prefixProxyDirty,
    openPrefixProxyEditor,
    closePrefixProxyEditor,
    handlePrefixProxyChange,
    handlePrefixProxySave,
  } = useAuthFilesPrefixProxyEditor({
    disableControls,
    loadFiles,
    onFilesMutated: invalidateDerivedCaches,
  });



  const antigravityQuota = useQuotaStore((state) => state.antigravityQuota);
  const claudeQuota = useQuotaStore((state) => state.claudeQuota);
  const codexQuota = useQuotaStore((state) => state.codexQuota);
  const copilotQuota = useQuotaStore((state) => state.copilotQuota);
  const devinQuota = useQuotaStore((state) => state.devinQuota);
  const googleUltraQuota = useQuotaStore((state) => state.googleUltraQuota);
  const kimiQuota = useQuotaStore((state) => state.kimiQuota);
  const metaQuota = useQuotaStore((state) => state.metaQuota);
  const pluginQuota = useQuotaStore((state) => state.pluginQuota);
  const xaiQuota = useQuotaStore((state) => state.xaiQuota);
  const quotaByType = useMemo<Record<QuotaProviderType, Record<string, QuotaCardState>>>(
    () => ({
      antigravity: antigravityQuota,
      claude: claudeQuota,
      codex: codexQuota,
      copilot: copilotQuota,
      devin: devinQuota,
      'google-ultra': googleUltraQuota,
      kimi: kimiQuota,
      meta: metaQuota,
      plugin: pluginQuota,
      xai: xaiQuota,
    }),
    [
      antigravityQuota,
      claudeQuota,
      codexQuota,
      copilotQuota,
      devinQuota,
      googleUltraQuota,
      kimiQuota,
      metaQuota,
      pluginQuota,
      xaiQuota,
    ]
  );
  const getQuota = useCallback(
    (entry: QuotaFileEntry): QuotaCardState | undefined =>
      quotaByType[entry.type]?.[getQuotaCacheKey(entry.file)],
    [quotaByType]
  );

  const { batchLoading, loadQuota } = useQuotaBatchLoader();
  const { resettingQuotaName, refreshQuota, resetQuota } = useQuotaActions(disableControls);



  const reloadAll = useCallback(async () => {
    await Promise.all([loadFiles({ background: true }), loadExcluded()]);
  }, [loadFiles, loadExcluded]);

  useHeaderRefresh(reloadAll);

  useEffect(() => {
    void loadFiles();
    loadExcluded();
  }, [loadFiles, loadExcluded]);

  useInterval(() => {
    void loadFiles({ background: true }).catch(() => {});
  }, 240_000);



  const rows = useMemo(
    () =>
      files.map((file) => {


        const quotaType = resolveQuotaProviderType({ ...file, disabled: false });
        return {
          file,
          provider: providerKeyOf(file),

          entry:
            quotaType && !isRuntimeOnlyAuthFile(file)
              ? ({ file, type: quotaType } as QuotaFileEntry)
              : null,
        };
      }),
    [files]
  );

  const providerCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    rows.forEach((row) => {
      counts[row.provider] = (counts[row.provider] ?? 0) + 1;
    });
    return counts;
  }, [rows]);


  const flagsOf = useCallback(
    (row: (typeof rows)[number]) => {
      const paused = isDisabledAuthFile(row.file);
      const quota = row.entry ? getQuota(row.entry) : undefined;
      return {
        paused,

        attention:
          !paused &&
          (Boolean(accountHealth(row.file, quota).authentication) || quota?.status === 'error'),
        cooling: accountCooldown(row.file, now) !== null,
      };
    },
    [getQuota, now]
  );
  const filterCounts = useMemo(() => {
    const counts: Record<AccountFilter, number> = {
      all: rows.length,
      attention: 0,
      cooling: 0,
      paused: 0,
    };
    rows.forEach((row) => {
      const flags = flagsOf(row);
      if (flags.attention) counts.attention += 1;
      if (flags.cooling) counts.cooling += 1;
      if (flags.paused) counts.paused += 1;
    });
    return counts;
  }, [rows, flagsOf]);


  const activeFilter = filterCounts[filter] > 0 ? filter : 'all';
  useEffect(() => {
    if (filter !== 'all' && filterCounts[filter] === 0) setFilter('all');
  }, [filter, filterCounts]);
  const shownFilters = FILTERS.filter((key) => key === 'all' || filterCounts[key] > 0);

  const wildcard = useMemo(() => buildWildcardSearch(search.trim()), [search]);
  const visibleRows = useMemo(
    () =>
      rows
        .filter((row) => activeFilter === 'all' || flagsOf(row)[activeFilter])
        .filter((row) => matchesAuthFileSearch(row.file, search.trim(), wildcard))
        .sort(
          (a, b) =>
            providerRank(a.provider) - providerRank(b.provider) ||
            a.provider.localeCompare(b.provider) ||
            Number(isDisabledAuthFile(a.file)) - Number(isDisabledAuthFile(b.file)) ||
            (a.file.email ?? a.file.name).localeCompare(b.file.email ?? b.file.name)
        ),
    [rows, search, wildcard, activeFilter, flagsOf]
  );

  const quotaEntries = useCallback(
    (list: typeof rows, enabledOnly = false) =>
      list
        .map((row) => row.entry)
        .filter(
          (entry): entry is QuotaFileEntry =>
            entry !== null && !(enabledOnly && isDisabledAuthFile(entry.file))
        ),
    []
  );

  const visibleEntries = useMemo(() => quotaEntries(visibleRows), [quotaEntries, visibleRows]);
  const allEntries = useMemo(() => quotaEntries(rows), [quotaEntries, rows]);




  const scheduler = useSchedulerStatus(!disableControls);
  const autoLoadEntries = useMemo(
    () =>
      visibleEntries.filter(
        (entry) => !(scheduler.supported && (entry.type === 'claude' || entry.type === 'codex'))
      ),
    [visibleEntries, scheduler.supported]
  );
  useQuotaAutoLoad(
    autoLoadEntries,
    disableControls || loading || batchLoading || Boolean(error) || !scheduler.loaded,
    loadQuota,
    getQuota
  );




  const initialFiles = useRef(files);
  useEffect(() => {
    if (files === initialFiles.current) return;
    const survivors = new Map<QuotaProviderType, Set<string>>(
      QUOTA_TAB_ORDER.map((type) => [type, new Set<string>()])
    );
    allEntries.forEach((entry) => survivors.get(entry.type)?.add(getQuotaCacheKey(entry.file)));
    QUOTA_TAB_ORDER.forEach((type) => {
      const keep = survivors.get(type) ?? new Set<string>();
      getQuotaSetter(QUOTA_ADAPTERS[type])((prev) => {
        const stale = Object.keys(prev).filter((key) => !keep.has(key));
        if (stale.length === 0) return prev;
        const next = { ...prev };
        stale.forEach((key) => delete next[key]);
        return next;
      });
    });
  }, [files, allEntries]);

  const enabledCount = rows.length - filterCounts.paused;
  const attentionCount = filterCounts.attention;





  const timelineQuota = useCallback(
    (entry: QuotaFileEntry): QuotaCardState | undefined => {
      const live = getQuota(entry);
      if (live?.status === 'success') return live;
      const snapshot = scheduler.status?.accounts[entry.file.name];
      if (snapshot && (entry.type === 'claude' || entry.type === 'codex'))
        return schedulerQuotaState(snapshot, t) as unknown as QuotaCardState;
      return live;
    },
    [getQuota, scheduler.status, t]
  );
  const timelineNames = useMemo(() => {
    const names = new Map<string, string>();
    files.forEach((file) => {
      const identity = file.email?.trim() || getQuotaDisplayName(file);
      names.set(file.name, showEmails ? identity : maskEmails(identity));
    });
    return names;
  }, [files, showEmails]);
  const timelineName = useCallback(
    (name: string) => timelineNames.get(name) ?? (showEmails ? name : maskEmails(name)),
    [timelineNames, showEmails]
  );





  const [refreshingAll, setRefreshingAll] = useState(false);

  const refreshQuotaAll = useCallback(async () => {
    setRefreshingAll(true);
    try {
      await Promise.all([
        scheduler.reload(),
        loadFiles({ background: true }),
        autoLoadEntries.length > 0 ? loadQuota(autoLoadEntries) : Promise.resolve(),
      ]);
    } finally {
      setRefreshingAll(false);
    }
  }, [scheduler, loadFiles, autoLoadEntries, loadQuota]);

  const reloadFiles = useCallback(() => {
    void loadFiles({ background: true });
  }, [loadFiles]);


  const credentialsAdded = useCallback(() => {
    invalidateDerivedCaches();
    reloadFiles();
  }, [invalidateDerivedCaches, reloadFiles]);

  const closeAddAccount = useCallback(() => {
    setAddOpen(false);
    reloadFiles();
  }, [reloadFiles]);

  const copyTextWithNotification = useCallback(
    async (text: string) => {
      const copied = await copyToClipboard(text);
      showNotification(
        copied
          ? t('notification.link_copied', { defaultValue: 'Copied to clipboard' })
          : t('notification.copy_failed', { defaultValue: 'Copy failed' }),
        copied ? 'success' : 'error'
      );
    },
    [showNotification, t]
  );



  return (
    <div className={styles.page}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        multiple
        className={styles.fileInput}
        onChange={handleFileChange}
      />

      <header className={styles.header}>
        <div className={styles.copy}>
          <h1 className={styles.srOnly}>{t('ledger.accounts_title')}</h1>
          <AccountTabs />
          <p className={styles.meta}>
            {t('ledger.meta_accounts', { count: rows.length })}
            {enabledCount < rows.length &&
              ` · ${t('ledger.meta_enabled', { count: enabledCount })}`}
            {attentionCount > 0 && (
              <span className={styles.attention}>
                {' · '}
                {t('ledger.meta_attention', { count: attentionCount })}
              </span>
            )}
          </p>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.iconAction}
            onClick={toggleEmails}
            aria-pressed={showEmails}
            title={t(showEmails ? 'ledger.hide_emails' : 'ledger.show_emails')}
            aria-label={t(showEmails ? 'ledger.hide_emails' : 'ledger.show_emails')}
          >
            {showEmails ? <IconEyeOff size={16} /> : <IconEye size={16} />}
          </button>
          <button
            type="button"
            className={styles.secondaryAction}
            onClick={() => void refreshQuotaAll()}
            disabled={disableControls || batchLoading || refreshingAll}
          >
            <IconRefreshCw
              size={14}
              className={batchLoading || refreshingAll ? styles.spinning : undefined}
            />
            {t('ledger.refresh_quota')}
          </button>
          <button
            type="button"
            className={styles.secondaryAction}
            onClick={handleRefreshAllCredentials}
            disabled={disableControls || refreshingAllCredentials}
            title={t('ledger.refresh_signins_hint')}
          >
            {t('ledger.refresh_signins')}
          </button>
          <button
            type="button"
            className={styles.secondaryAction}
            onClick={() => void syncModelCatalog()}
            disabled={disableControls || syncingModelCatalog}
            title={t('ledger.sync_models_hint')}
          >
            {t('ledger.sync_models')}
          </button>
          <button
            type="button"
            className={styles.primaryAction}
            onClick={() => setAddOpen(true)}
            disabled={disableControls}
          >
            <IconPlus size={14} />
            {t('ledger.add_account')}
          </button>
        </div>
      </header>

      {(rows.length >= SEARCH_MIN_ACCOUNTS || shownFilters.length > 1) && (
        <div className={styles.toolbar}>
          {shownFilters.length > 1 && (
            <div className={styles.filters} role="group" aria-label={t('ledger.filter_label')}>
              {shownFilters.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`${styles.filter} ${activeFilter === key ? styles.filterActive : ''}`}
                  aria-pressed={activeFilter === key}
                  onClick={() => setFilter(key)}
                >
                  {t(`ledger.filter_${key}`)}
                  <span className={styles.filterCount}>{filterCounts[key]}</span>
                </button>
              ))}
            </div>
          )}
          {rows.length >= SEARCH_MIN_ACCOUNTS && (
            <div className={styles.search}>
              <IconSearch size={15} className={styles.searchIcon} aria-hidden="true" />
              <input
                className={styles.searchInput}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('ledger.search_placeholder')}
                aria-label={t('ledger.search_placeholder')}
              />
              {search && (
                <button
                  type="button"
                  className={styles.clearSearch}
                  aria-label={t('ledger.clear_search')}
                  onClick={() => setSearch('')}
                >
                  <IconX size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {visibleRows.length === 0 && !loading ? (
        <p className={styles.empty}>
          {search.trim() || activeFilter !== 'all'
            ? t('ledger.search_empty')
            : t('ledger.empty_title')}
        </p>
      ) : (
        <div className={styles.list}>
          {visibleRows.map((row, index) => {
            const startsGroup = index === 0 || visibleRows[index - 1].provider !== row.provider;
            const cacheKey = getQuotaCacheKey(row.file);
            return (
              <Fragment key={cacheKey}>
                {startsGroup && (
                  <h2 className={styles.groupTitle}>
                    {getTypeLabel(t, row.provider)}
                    <span className={styles.groupCount}>{providerCounts[row.provider] ?? 0}</span>
                  </h2>
                )}
                <AccountRow
                  file={row.file}
                  entry={row.entry}
                  quota={row.entry ? getQuota(row.entry) : undefined}
                  scheduled={scheduler.status?.accounts[row.file.name]}
                  resolvedTheme={resolvedTheme}
                  showEmails={showEmails}
                  disableControls={disableControls}
                  statusUpdating={statusUpdating[getAuthFileRefreshKey(row.file)] === true}
                  deleting={deleting === row.file.name}
                  resetting={resettingQuotaName === cacheKey}
                  onToggleStatus={(enabled) => void handleStatusToggle(row.file, enabled)}
                  onRefreshQuota={() => {
                    if (row.entry)
                      void refreshQuota(asActive(row.file), QUOTA_ADAPTERS[row.entry.type]);
                  }}
                  onResetQuota={() => {
                    if (row.entry) resetQuota(asActive(row.file), QUOTA_ADAPTERS[row.entry.type]);
                  }}
                  onShowModels={() => showModels(row.file)}
                  onReauthenticate={
                    reauthenticationProvider(row.file, OAUTH_PROVIDERS)
                      ? () => accountSignIn.current?.reauthenticate(row.file)
                      : undefined
                  }
                  onOpenSettings={() => openPrefixProxyEditor(row.file)}
                  onClearCooldown={() => handleCooldownReset(row.file)}
                  clearingCooldown={
                    cooldownResetting[String(row.file.authIndex ?? '').trim()] === true
                  }
                  onDownload={() => handleDownload(row.file.name)}
                  onDelete={() => handleDelete(row.file.name)}
                />
              </Fragment>
            );
          })}
        </div>
      )}

      {visibleEntries.length > 0 && (
        <QuotaTimeline
          entries={visibleEntries}
          quotaFor={timelineQuota}
          displayNameFor={timelineName}
          resolvedTheme={resolvedTheme}
        />
      )}

      <AuthFileModelsModal
        open={modelsModalOpen}
        fileName={showEmails ? modelsFileName : maskEmails(modelsFileName)}
        fileType={modelsFileType}
        loading={modelsLoading}
        error={modelsError}
        models={modelsList}
        excluded={excluded}
        onClose={closeModelsModal}
        onCopyText={copyTextWithNotification}
      />

      <AuthFileRefreshResults
        results={
          refreshResults &&
          (showEmails
            ? refreshResults
            : refreshResults.map((result) => ({
                ...result,
                id: maskEmails(result.id),
                error: result.error && maskEmails(result.error),
              })))
        }
        onClose={closeRefreshResults}
      />

      <AccountSheet
        disableControls={disableControls}
        editor={prefixProxyEditor}
        updatedText={prefixProxyUpdatedText}
        dirty={prefixProxyDirty}
        onClose={closePrefixProxyEditor}
        onCopyText={copyTextWithNotification}
        onSave={handlePrefixProxySave}
        onChange={handlePrefixProxyChange}
      />

      <AddAccountSheet
        ref={accountSignIn}
        open={addOpen}
        uploading={uploading}
        disableControls={disableControls}
        onClose={closeAddAccount}
        onUpload={handleUploadClick}
        onAdded={credentialsAdded}
      />
    </div>
  );
}

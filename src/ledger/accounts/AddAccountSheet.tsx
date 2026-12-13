








import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { IconUpload } from '@/components/ui/icons';
import { Sheet } from '@/components/ui/Sheet/Sheet';
import { useAuthStore, useThemeStore } from '@/stores';
import type { AuthFileItem } from '@/types';
import { getQuotaDisplayName } from '@/utils/quota/identity';
import { maskEmails } from '@/ledger/maskEmail';
import { useLedgerUi } from '@/ledger/uiState';
import iconCodex from '@/assets/icons/codex.svg';
import iconVertex from '@/assets/icons/vertex.svg';
import { OAuthFlowDialog } from '@/features/oauth/components/OAuthFlowDialog';
import { SiwcBindDialog } from '@/features/oauth/components/SiwcBindDialog';
import { VertexImportDialog } from '@/features/oauth/components/VertexImportDialog';
import { useOAuthFlows, usePluginOAuthProviders } from '@/features/oauth/hooks/useOAuthFlows';
import { useVertexImport } from '@/features/oauth/hooks/useVertexImport';
import {
  OAUTH_PROVIDERS,
  resolveThemedIcon,
  supportsManualCallback,
  type OAuthProviderCard,
} from '@/features/oauth/providers';
import styles from './AddAccountSheet.module.scss';
import { reauthenticationProvider } from './reauthentication';

const VERTEX_ID = '__vertex__';

type Dialog = { kind: 'oauth'; id: string; account?: AuthFileItem } | { kind: 'vertex' } | null;

export type AddAccountSheetHandle = {
  reauthenticate: (file: AuthFileItem) => void;
};

export type AddAccountSheetProps = {
  ref?: Ref<AddAccountSheetHandle>;
  open: boolean;
  uploading: boolean;
  disableControls: boolean;
  onClose: () => void;
  onUpload: () => void;

  onAdded: () => void;
};

type SheetItemProps = {
  icon: ReactNode;
  label: string;
  caption: string;

  emphasis?: boolean;
  disabled: boolean;
  onOpen: () => void;
};

function SheetItem({ icon, label, caption, emphasis, disabled, onOpen }: SheetItemProps) {
  return (
    <li>
      <button type="button" className={styles.item} onClick={onOpen} disabled={disabled}>
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
        <span className={styles.label}>{label}</span>
        <span className={emphasis ? styles.status : styles.caption}>{caption}</span>
      </button>
    </li>
  );
}

export function AddAccountSheet(props: AddAccountSheetProps) {
  const { ref, open, uploading, disableControls, onClose, onUpload, onAdded } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const apiBase = useAuthStore((state) => state.apiBase);
  const resolvedTheme = useThemeStore((state) => state.resolvedTheme);
  const showEmails = useLedgerUi((state) => state.showEmails);

  const pluginProviders = usePluginOAuthProviders(apiBase);
  const cards = useMemo<OAuthProviderCard[]>(
    () => [...OAUTH_PROVIDERS, ...pluginProviders],
    [pluginProviders]
  );

  const focusedRef = useRef<string | null>(null);
  // Tracks which account name (or null for an untargeted new login) owns each provider's active OAuth flow.
  const sessionTargetRef = useRef<Record<string, string | null>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [siwcKey, setSiwcKey] = useState(0);
  const [siwcOpen, setSiwcOpen] = useState(false);

  const flows = useOAuthFlows({
    providerCards: cards,
    isFocused: (provider) => focusedRef.current === provider,
  });
  const vertexImport = useVertexImport({
    isFocused: () => focusedRef.current === VERTEX_ID,
    onCredentialAdded: flows.recordCredentialAdded,
  });

  const addedCount = flows.addedCount;
  const handledAddedCount = useRef(0);
  useEffect(() => {
    if (addedCount > handledAddedCount.current) onAdded();
    handledAddedCount.current = addedCount;
  }, [addedCount, onAdded]);

  useImperativeHandle(ref, () => ({
    reauthenticate: (file) => {
      const card = reauthenticationProvider(file, cards);
      if (!card || disableControls) return;
      focusedRef.current = card.id;
      sessionTargetRef.current[card.id] = file.name;
      setDialog({ kind: 'oauth', id: card.id, account: file });
      setDialogOpen(true);
      void flows.startAuth(card.id, { name: file.name });
    },
  }));

  const labelOf = (card: OAuthProviderCard) =>
    card.kind === 'plugin'
      ? card.title
      : typeof card.label === 'string'
        ? card.label
        : t(card.label.key);
  const methodOf = (card: OAuthProviderCard) =>
    card.kind === 'plugin'
      ? t('auth_login.method_plugin')
      : t(card.flow === 'device' ? 'auth_login.method_device' : 'auth_login.method_browser');
  const iconOf = (card: OAuthProviderCard) =>
    card.kind === 'plugin' ? card.icon : resolveThemedIcon(card.icon, resolvedTheme);
  const statusOf = (id: string) => {
    const status = flows.states[id]?.status;
    return status === 'waiting' || status === 'success' || status === 'error'
      ? t(`auth_login.tile_${status}`)
      : null;
  };

  const openProvider = (card: OAuthProviderCard) => {
    focusedRef.current = card.id;
    setDialog({ kind: 'oauth', id: card.id });
    setDialogOpen(true);

    const hasTargetedSession = sessionTargetRef.current[card.id] != null;
    if (!flows.states[card.id]?.status || hasTargetedSession) {
      sessionTargetRef.current[card.id] = null;
      void flows.startAuth(card.id);
    }
  };
  const openVertex = () => {
    focusedRef.current = VERTEX_ID;
    setDialog({ kind: 'vertex' });
    setDialogOpen(true);
  };
  const closeDialog = () => {
    if (dialog?.kind === 'oauth') flows.dismissSuccess(dialog.id);
    if (dialog?.kind === 'vertex' && vertexImport.vertex.result) vertexImport.resetForAnother();
    focusedRef.current = null;
    setDialogOpen(false);
  };
  const openSiwc = () => {
    setSiwcKey((key) => key + 1);
    setSiwcOpen(true);
  };
  const finish = () => {
    closeDialog();
    setSiwcOpen(false);
    onClose();
  };
  // A provider that needs config first (Google Ultra) opens the Ledger config tab at that field.
  const configureProvider = (fieldId: string) => {
    finish();
    void navigate(`/ledger/config?field=${encodeURIComponent(fieldId)}`);
  };

  const dialogCard =
    dialog?.kind === 'oauth' ? cards.find((card) => card.id === dialog.id) : undefined;
  const accountName =
    dialog?.kind === 'oauth' && dialog.account
      ? dialog.account.email?.trim() || getQuotaDisplayName(dialog.account)
      : null;

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        size="md"
        title={t('ledger.add_account')}
        ariaLabel={t('ledger.add_account')}

        confirmClose={() => !document.querySelector('.modal-overlay')}
      >
        <ul className={styles.list}>
          {cards.map((card) => (
            <SheetItem
              key={card.id}
              icon={<img src={iconOf(card)} alt="" />}
              label={labelOf(card)}
              caption={statusOf(card.id) ?? methodOf(card)}
              emphasis={statusOf(card.id) !== null}
              disabled={disableControls}
              onOpen={() => openProvider(card)}
            />
          ))}
        </ul>
        <ul className={styles.list}>
          <SheetItem
            icon={<img src={iconVertex} alt="" />}
            label="Vertex AI"
            caption={t('vertex_import.file_label')}
            disabled={disableControls}
            onOpen={openVertex}
          />
          <SheetItem
            icon={<img src={iconCodex} alt="" />}
            label={t('siwc.bind')}
            caption={t('siwc.tile_caption')}
            disabled={disableControls}
            onOpen={openSiwc}
          />
          <SheetItem
            icon={<IconUpload size={16} />}
            label={t('ledger.upload_file')}
            caption={t('ledger.upload_caption')}
            disabled={disableControls || uploading}
            onOpen={onUpload}
          />
        </ul>
      </Sheet>

      {dialogCard && (
        <OAuthFlowDialog
          open={dialogOpen && dialog?.kind === 'oauth'}
          providerId={dialogCard.id}
          heading={{
            title:
              dialogCard.kind === 'plugin'
                ? t('auth_login.plugin_oauth_title', { name: dialogCard.title })
                : t(dialogCard.titleKey),
            caption: accountName
              ? t('ledger.reauthenticate_account', {
                  name: showEmails ? accountName : maskEmails(accountName),
                })
              : methodOf(dialogCard),
            icon: iconOf(dialogCard),
          }}
          state={flows.states[dialogCard.id] ?? {}}
          text={(suffix) => flows.providerText(dialogCard.id, suffix)}
          supportsCallback={supportsManualCallback(dialogCard)}
          onStart={() => {
            const target =
              dialog?.kind === 'oauth' && dialog.account ? { name: dialog.account.name } : undefined;
            sessionTargetRef.current[dialogCard.id] = target?.name ?? null;
            void flows.startAuth(dialogCard.id, target);
          }}
          onCancel={() => void flows.cancelAuth(dialogCard.id)}
          onCallbackChange={(value) => flows.setCallbackInput(dialogCard.id, value)}
          onCallbackSubmit={() => void flows.submitCallback(dialogCard.id)}
          onViewAuthFiles={finish}
          onConfigure={configureProvider}
          onClose={closeDialog}
        />
      )}

      <VertexImportDialog
        open={dialogOpen && dialog?.kind === 'vertex'}
        heading={{
          title: t('vertex_import.title'),
          caption: t('vertex_import.file_label'),
          icon: iconVertex,
        }}
        vertex={vertexImport.vertex}
        onPickFile={vertexImport.pickFile}
        onLocationChange={vertexImport.setLocation}
        onImport={() => void vertexImport.importCredential()}
        onImportAnother={vertexImport.resetForAnother}
        onViewAuthFiles={finish}
        onClose={closeDialog}
      />

      {siwcKey > 0 && (
        <SiwcBindDialog
          key={siwcKey}
          open={siwcOpen}
          onClose={() => setSiwcOpen(false)}
          onViewAuthFiles={finish}
        />
      )}
    </>
  );
}

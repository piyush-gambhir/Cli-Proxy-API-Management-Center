

import { create } from 'zustand';

type Persisted = { showEmails?: boolean };

const KEY = 'ledger.ui';

const read = (): Persisted => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Persisted;
    return { showEmails: typeof parsed.showEmails === 'boolean' ? parsed.showEmails : undefined };
  } catch {
    return {};
  }
};

const write = (patch: Persisted) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  } catch {
    // Storage can be full or blocked; the setting then lasts for this page only.
  }
};

type LedgerUiState = {

  showEmails: boolean;
  toggleEmails: () => void;
};

export const useLedgerUi = create<LedgerUiState>((set, get) => ({
  showEmails: read().showEmails ?? false,
  toggleEmails: () => {
    const showEmails = !get().showEmails;
    write({ showEmails });
    set({ showEmails });
  },
}));

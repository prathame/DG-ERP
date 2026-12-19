/**
 * Connection / sync status for Offline Mobile OnlineStatus UI.
 */
import { loadLicense } from '../../src/platforms/service-mobile/licenseStore';
import { serviceMobileAppVersion } from '../../src/platforms/service-mobile/mode';

export type SyncConnectionStatus = {
  status: 'online' | 'offline' | 'syncing';
  lastSync: string | null;
  version: string;
  validUntil: string | null;
  licenseValid: boolean | null;
};

type Listener = () => void;

const listeners = new Set<Listener>();

let state: SyncConnectionStatus = {
  status: typeof navigator !== 'undefined' && navigator.onLine ? 'online' : 'offline',
  lastSync: null,
  version: serviceMobileAppVersion(),
  validUntil: loadLicense()?.validUntil ?? null,
  licenseValid: null,
};

export function getSyncState(): SyncConnectionStatus {
  return { ...state };
}

export function subscribeSyncState(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(): void {
  for (const l of listeners) l();
}

export function patchSyncState(partial: Partial<SyncConnectionStatus>): void {
  state = { ...state, ...partial };
  emit();
}

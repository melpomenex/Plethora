import { invoke, isTauri } from './tauri';

const APP_CREDENTIAL_SERVICE = 'com.plethora.app';

export async function vaultSetSecret(account: string, value: string): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    await invoke('secure_storage_set', {
      service: APP_CREDENTIAL_SERVICE,
      account,
      value,
    });
    return true;
  } catch {
    return false;
  }
}

export async function vaultGetSecret(account: string): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    const val = await invoke<string | null>('secure_storage_get', {
      service: APP_CREDENTIAL_SERVICE,
      account,
    });
    return val ?? null;
  } catch {
    return null;
  }
}

export async function vaultClearSecret(account: string): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    await invoke('secure_storage_clear', {
      service: APP_CREDENTIAL_SERVICE,
      account,
    });
    return true;
  } catch {
    return false;
  }
}

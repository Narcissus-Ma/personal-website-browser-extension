import type {
  StorageMessage,
  StorageResponse,
  StorageWriteMode,
} from './storage-messages';
import {
  isStorageReadResponse,
  isStorageWriteResponse,
} from './storage-messages';

type StorageValues = Record<string, unknown>;

interface StorageChange {
  newValue?: unknown;
}

interface ExtensionStorageApi {
  local: {
    get: (key: string) => Promise<Record<string, unknown>>;
    set: (values: StorageValues) => Promise<void>;
  };
  onChanged: {
    addListener: (listener: StorageChangeListener) => void;
    removeListener: (listener: StorageChangeListener) => void;
  };
}

interface ExtensionRuntimeApi {
  sendMessage: (message: StorageMessage) => Promise<StorageResponse>;
}

type StorageChangeListener = (
  changes: Record<string, StorageChange>,
  areaName: string
) => void;

const getChromeStorage = (): ExtensionStorageApi => {
  const extensionChrome = globalThis.chrome as
    | { storage?: ExtensionStorageApi }
    | undefined;
  if (!extensionChrome?.storage?.local) {
    throw new Error('当前环境不是浏览器扩展，无法访问 chrome.storage.local');
  }

  return extensionChrome.storage;
};

const getChromeRuntime = (): ExtensionRuntimeApi | undefined => {
  const extensionChrome = globalThis.chrome as
    | { runtime?: ExtensionRuntimeApi }
    | undefined;
  return extensionChrome?.runtime;
};

export const getLocal = async <T>(key: string): Promise<T | undefined> => {
  const values = await getChromeStorage().local.get(key);
  return values[key] as T | undefined;
};

export const setLocal = async (values: StorageValues): Promise<void> => {
  await getChromeStorage().local.set(values);
};

export const readStorageSnapshot = async (
  keys: string[]
): Promise<{ revision: number; values: StorageValues }> => {
  const runtime = getChromeRuntime();
  if (!runtime) {
    return {
      revision: 0,
      values: await getChromeStorage().local.get(keys[0] ?? ''),
    };
  }

  const response = await runtime.sendMessage({
    type: 'extension-storage-read',
    keys,
  });
  if (!response.ok) throw new Error(response.error);
  if (!isStorageReadResponse(response)) {
    throw new Error('存储读取响应格式无效');
  }
  return { revision: response.revision, values: response.values };
};

export const writeStorageSnapshot = async (
  values: StorageValues,
  mode: StorageWriteMode,
  expectedRevision?: number
): Promise<number> => {
  const runtime = getChromeRuntime();
  if (!runtime) {
    await setLocal(values);
    return 0;
  }

  const response = await runtime.sendMessage({
    type: 'extension-storage-write',
    mode,
    expectedRevision,
    values,
  });
  if (!response.ok) throw new Error(response.error);
  if (!isStorageWriteResponse(response)) {
    throw new Error('存储写入响应格式无效');
  }
  return response.revision;
};

export const addStorageListener = (
  listener: StorageChangeListener
): (() => void) => {
  const storage = getChromeStorage();
  storage.onChanged.addListener(listener);

  return () => storage.onChanged.removeListener(listener);
};

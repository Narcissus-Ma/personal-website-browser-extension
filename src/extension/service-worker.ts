import {
  STORAGE_REVISION_KEY,
  type StorageMessage,
  type StorageResponse,
} from './storage-messages';

interface WorkerStorage {
  get: (keys: string[]) => Promise<Record<string, unknown>>;
  set: (values: Record<string, unknown>) => Promise<void>;
}

let writeQueue: Promise<void> = Promise.resolve();

const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
  const result = writeQueue.then(task);
  writeQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
};

const getRevision = (values: Record<string, unknown>): number =>
  typeof values[STORAGE_REVISION_KEY] === 'number' &&
  Number.isSafeInteger(values[STORAGE_REVISION_KEY]) &&
  values[STORAGE_REVISION_KEY] >= 0
    ? values[STORAGE_REVISION_KEY]
    : 0;

const staleWriteResponse = (): StorageResponse => ({
  ok: false,
  error: '数据已被其它页面更新，请刷新后重试',
});

/**
 * 所有新标签页写入都经过同一个 MV3 worker。每次成功写入都会推进 revision，旧页面
 * 携带的 revision 因而被拒绝，不能覆盖其它页面或导入完成后的数据。
 */
export const createStorageWriteMessageHandler =
  (
    storage: WorkerStorage
  ): ((message: unknown) => Promise<StorageResponse | undefined>) =>
  async (message: unknown) => {
    const request = message as StorageMessage;
    if (
      !request ||
      (request.type !== 'extension-storage-read' &&
        request.type !== 'extension-storage-write')
    ) {
      return undefined;
    }

    return enqueue(async () => {
      if (request.type === 'extension-storage-read') {
        const values = await storage.get([
          ...request.keys,
          STORAGE_REVISION_KEY,
        ]);
        const revision = getRevision(values);
        delete values[STORAGE_REVISION_KEY];
        return { ok: true, revision, values };
      }

      const revisionValues = await storage.get([STORAGE_REVISION_KEY]);
      const currentRevision = getRevision(revisionValues);
      if (
        request.mode === 'regular' &&
        request.expectedRevision !== currentRevision
      ) {
        return staleWriteResponse();
      }

      const nextRevision = currentRevision + 1;
      await storage.set({
        ...request.values,
        [STORAGE_REVISION_KEY]: nextRevision,
      });
      return { ok: true, revision: nextRevision };
    });
  };

const extensionChrome = globalThis.chrome as
  | {
      runtime?: {
        onMessage?: {
          addListener: (
            listener: (message: unknown) => Promise<StorageResponse | undefined>
          ) => void;
        };
      };
      storage?: { local?: WorkerStorage };
    }
  | undefined;

if (extensionChrome?.runtime?.onMessage && extensionChrome.storage?.local) {
  extensionChrome.runtime.onMessage.addListener(
    createStorageWriteMessageHandler(extensionChrome.storage.local)
  );
}

let writeQueue: Promise<void> = Promise.resolve();
let stateVersion = 0;
let replacementCount = 0;

const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
  const result = writeQueue.then(task);
  writeQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
};

const createImportInProgressError = (): Error =>
  new Error('导入操作进行中，请稍后重试');

/**
 * 普通写入在创建时绑定当前版本；导入开始后，旧页面产生的写入不会覆盖导入快照。
 */
export const runRegularStorageWrite = <T>(
  task: () => Promise<T>
): Promise<T> => {
  if (replacementCount > 0) {
    return Promise.reject(createImportInProgressError());
  }

  const expectedVersion = stateVersion;
  return enqueue(async () => {
    if (expectedVersion !== stateVersion) {
      throw createImportInProgressError();
    }
    return task();
  });
};

/**
 * 整包导入会立即推进版本并阻断后续普通写入，且仍保持单次 chrome.storage 写入。
 */
export const runStorageReplacement = <T>(
  task: () => Promise<T>
): Promise<T> => {
  stateVersion += 1;
  replacementCount += 1;

  return enqueue(task).finally(() => {
    replacementCount -= 1;
  });
};

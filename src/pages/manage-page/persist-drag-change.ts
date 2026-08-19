interface PersistCallbacks {
  onFailure?: (errorMessage: string) => void;
  onSuccess?: () => void;
}

export const persistDragChange = async (
  saveToStorage: () => Promise<void>,
  { onFailure, onSuccess }: PersistCallbacks = {}
): Promise<boolean> => {
  try {
    await saveToStorage();
    onSuccess?.();
    return true;
  } catch {
    onFailure?.('保存失败，请重试');
    return false;
  }
};

import { describe, expect, it, vi } from 'vitest';

import { persistDragChange } from '../../../src/pages/manage-page/persist-drag-change';

describe('拖拽变更持久化', () => {
  it('等待保存完成后才报告成功', async () => {
    const save = vi.fn().mockResolvedValue(undefined);

    await expect(persistDragChange(save)).resolves.toBe(true);
    expect(save).toHaveBeenCalledOnce();
  });

  it('保存失败时返回失败结果，不留下未处理拒绝', async () => {
    const save = vi.fn().mockRejectedValue(new Error('写入失败'));

    await expect(persistDragChange(save)).resolves.toBe(false);
  });

  it('保存失败时提示错误且不执行成功路径', async () => {
    const save = vi.fn().mockRejectedValue(new Error('写入失败'));
    const onFailure = vi.fn();
    const onSuccess = vi.fn();

    await expect(
      persistDragChange(save, { onFailure, onSuccess })
    ).resolves.toBe(false);

    expect(onFailure).toHaveBeenCalledWith('保存失败，请重试');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('新增标签链接保存失败时不重置表单', async () => {
    const save = vi.fn().mockRejectedValue(new Error('写入失败'));
    const resetForm = vi.fn();

    await persistDragChange(save, { onSuccess: resetForm });

    expect(resetForm).not.toHaveBeenCalled();
  });

  it('编辑标签链接保存失败时保持编辑状态', async () => {
    const save = vi.fn().mockRejectedValue(new Error('写入失败'));
    const clearEditing = vi.fn();

    await persistDragChange(save, { onSuccess: clearEditing });

    expect(clearEditing).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from 'vitest';

import {
  readStorageSnapshot,
  writeStorageSnapshot,
} from '../../src/extension/chrome-api';

describe('扩展存储消息响应', () => {
  it('读取收到写入响应时拒绝该响应', async () => {
    vi.stubGlobal('chrome', {
      runtime: {
        sendMessage: vi.fn(async () => ({ ok: true, revision: 1 })),
      },
      storage: { local: { get: vi.fn(), set: vi.fn() } },
    });

    await expect(readStorageSnapshot(['site-data-v1'])).rejects.toThrow(
      '存储读取响应格式无效'
    );
  });

  it('写入收到读取响应时拒绝该响应', async () => {
    vi.stubGlobal('chrome', {
      runtime: {
        sendMessage: vi.fn(async () => ({
          ok: true,
          revision: 1,
          values: {},
        })),
      },
      storage: { local: { get: vi.fn(), set: vi.fn() } },
    });

    await expect(
      writeStorageSnapshot({ 'site-data-v1': {} }, 'regular', 0)
    ).rejects.toThrow('存储写入响应格式无效');
  });
});

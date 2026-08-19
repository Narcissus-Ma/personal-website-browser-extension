import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStorageWriteMessageHandler } from '../../src/extension/service-worker';

const storageData: Record<string, unknown> = {};

const storageLocal = {
  get: vi.fn(async (keys: string | string[]) => {
    const requestedKeys = Array.isArray(keys) ? keys : [keys];
    return Object.fromEntries(
      requestedKeys.map(key => [key, storageData[key]])
    );
  }),
  set: vi.fn(async (values: Record<string, unknown>) => {
    Object.assign(storageData, values);
  }),
};

beforeEach(() => {
  Object.keys(storageData).forEach(key => delete storageData[key]);
  storageLocal.get.mockClear();
  storageLocal.set.mockClear();
});

describe('跨新标签页存储写入', () => {
  it('拒绝独立旧上下文基于旧 revision 的普通保存', async () => {
    const handleMessage = createStorageWriteMessageHandler(storageLocal);
    const createContext = async () => {
      vi.resetModules();
      vi.stubGlobal('chrome', {
        runtime: {
          sendMessage: (message: unknown) => handleMessage(message),
        },
        storage: {
          local: storageLocal,
          onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
        },
      });
      const { SiteDataRepository } =
        await import('../../src/extension/site-data-repository');
      return new SiteDataRepository();
    };

    const contextA = await createContext();
    await contextA.load();
    const contextB = await createContext();
    await contextB.load();

    await contextA.save({
      categories: [{ name: '页面 A', en_name: 'Tab A', icon: '', web: [] }],
    });

    await expect(
      contextB.save({
        categories: [{ name: '页面 B', en_name: 'Tab B', icon: '', web: [] }],
      })
    ).rejects.toThrow('数据已被其它页面更新');
    expect(storageData['site-data-v1']).toEqual(
      expect.objectContaining({
        categories: [expect.objectContaining({ name: '页面 A' })],
      })
    );
  });

  it('拒绝独立旧上下文在 replaceAll 后提交的旧快照', async () => {
    const handleMessage = createStorageWriteMessageHandler(storageLocal);
    const createContext = async () => {
      vi.resetModules();
      vi.stubGlobal('chrome', {
        runtime: {
          sendMessage: (message: unknown) => handleMessage(message),
        },
        storage: {
          local: storageLocal,
          onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
        },
      });
      const { SiteDataRepository } =
        await import('../../src/extension/site-data-repository');
      const { ExtensionStateRepository } =
        await import('../../src/extension/extension-state-repository');
      return {
        siteDataRepository: new SiteDataRepository(),
        stateRepository: new ExtensionStateRepository(),
      };
    };

    const oldContext = await createContext();
    await oldContext.siteDataRepository.load();

    const importingContext = await createContext();
    await importingContext.stateRepository.replaceAll(
      {
        categories: [
          { name: '导入分类', en_name: 'Imported', icon: '', web: [] },
        ],
      },
      { language: 'en', theme: 'light', selectedHomeBackground: null }
    );

    await expect(
      oldContext.siteDataRepository.save({
        categories: [{ name: '旧分类', en_name: 'Stale', icon: '', web: [] }],
      })
    ).rejects.toThrow('数据已被其它页面更新');
    expect(storageData['site-data-v1']).toEqual(
      expect.objectContaining({
        categories: [expect.objectContaining({ name: '导入分类' })],
      })
    );
  });
});

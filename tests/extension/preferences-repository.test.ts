import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_EXTENSION_PREFERENCES,
  PreferencesRepository,
} from '../../src/extension/preferences-repository';
import { ExtensionStateRepository } from '../../src/extension/extension-state-repository';
import { SiteDataRepository } from '../../src/extension/site-data-repository';

const storageData: Record<string, unknown> = {};
const storageLocal = {
  get: vi.fn(async (key: string) => ({ [key]: storageData[key] })),
  set: vi.fn(async (values: Record<string, unknown>) => {
    Object.assign(storageData, values);
  }),
};

beforeEach(() => {
  Object.keys(storageData).forEach(key => delete storageData[key]);
  storageLocal.get.mockClear();
  storageLocal.set.mockClear();
  vi.stubGlobal('chrome', {
    storage: {
      local: storageLocal,
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
});

describe('PreferencesRepository', () => {
  it('缺失偏好时返回默认值', async () => {
    await expect(new PreferencesRepository().load()).resolves.toEqual(
      DEFAULT_EXTENSION_PREFERENCES
    );
  });

  it('保存后可加载偏好', async () => {
    const repository = new PreferencesRepository();
    await repository.save({
      language: 'en',
      theme: 'light',
      selectedHomeBackground: 'https://example.com/bg.jpg',
    });

    await expect(
      repository.load(['https://example.com/bg.jpg'])
    ).resolves.toEqual({
      language: 'en',
      theme: 'light',
      selectedHomeBackground: 'https://example.com/bg.jpg',
    });
  });

  it('无效或不匹配的背景偏好安全回退', async () => {
    storageData['extension-preferences-v1'] = {
      language: 'bad',
      theme: 'dark',
      selectedHomeBackground: 'https://example.com/missing.jpg',
    };

    await expect(
      new PreferencesRepository().load(['https://example.com/exists.jpg'])
    ).resolves.toEqual({
      language: 'zh',
      theme: 'dark',
      selectedHomeBackground: null,
    });
  });

  it('并发更新会保留每个偏好字段的最新值', async () => {
    storageData['extension-preferences-v1'] = {
      language: 'zh',
      theme: 'dark',
      selectedHomeBackground: null,
    };
    const repository = new PreferencesRepository();

    await Promise.all([
      repository.update({ language: 'en' }),
      repository.update({ theme: 'light' }),
      repository.update({
        selectedHomeBackground: 'https://example.com/bg.jpg',
      }),
    ]);

    expect(storageData['extension-preferences-v1']).toEqual({
      language: 'en',
      theme: 'light',
      selectedHomeBackground: 'https://example.com/bg.jpg',
    });
  });

  it('多个仓库实例并发更新仍会保留每个偏好字段', async () => {
    storageData['extension-preferences-v1'] = {
      language: 'zh',
      theme: 'dark',
      selectedHomeBackground: null,
    };

    await Promise.all([
      new PreferencesRepository().update({ language: 'en' }),
      new PreferencesRepository().update({ theme: 'light' }),
    ]);

    expect(storageData['extension-preferences-v1']).toEqual({
      language: 'en',
      theme: 'light',
      selectedHomeBackground: null,
    });
  });
});

describe('ExtensionStateRepository', () => {
  it('replaceAll 只进行一次原子批量写入', async () => {
    const repository = new ExtensionStateRepository();

    await repository.replaceAll(
      { categories: [] },
      { language: 'en', theme: 'light', selectedHomeBackground: null }
    );

    expect(storageLocal.set).toHaveBeenCalledOnce();
    expect(storageLocal.set.mock.calls[0]?.[0]).toEqual({
      'site-data-v1': expect.any(Object),
      'extension-preferences-v1': {
        language: 'en',
        theme: 'light',
        selectedHomeBackground: null,
      },
    });
  });

  it('replaceAll 会清空导入数据中不存在的背景偏好', async () => {
    const repository = new ExtensionStateRepository();

    await repository.replaceAll(
      {
        categories: [],
        backgrounds: [
          { name: '默认背景', url: null },
          { name: '有效背景', url: 'https://example.com/valid.jpg' },
        ],
      },
      {
        language: 'en',
        theme: 'light',
        selectedHomeBackground: 'https://example.com/missing.jpg',
      }
    );

    expect(storageLocal.set).toHaveBeenCalledWith({
      'site-data-v1': expect.any(Object),
      'extension-preferences-v1': {
        language: 'en',
        theme: 'light',
        selectedHomeBackground: null,
      },
    });
  });

  it('批量写入失败时不改变存储状态', async () => {
    const before = { ...storageData };
    storageLocal.set.mockRejectedValueOnce(new Error('写入失败'));

    await expect(
      new ExtensionStateRepository().replaceAll(
        { categories: [] },
        { language: 'zh', theme: 'dark', selectedHomeBackground: null }
      )
    ).rejects.toThrow('写入失败');

    expect(storageData).toEqual(before);
  });

  it('导入开始后拒绝旧页面的站点与偏好写入，避免覆盖整包数据', async () => {
    const stateRepository = new ExtensionStateRepository();
    const siteRepository = new SiteDataRepository();
    const preferencesRepository = new PreferencesRepository();

    const importTask = stateRepository.replaceAll(
      {
        categories: [
          { name: '导入分类', en_name: 'Imported', icon: '', web: [] },
        ],
      },
      { language: 'en', theme: 'light', selectedHomeBackground: null }
    );
    const staleSiteSave = siteRepository.save({
      categories: [{ name: '旧分类', en_name: 'Stale', icon: '', web: [] }],
    });
    const stalePreferenceSave = preferencesRepository.update({ theme: 'dark' });

    await expect(importTask).resolves.toEqual(
      expect.objectContaining({
        data: expect.objectContaining({
          categories: [expect.objectContaining({ name: '导入分类' })],
        }),
      })
    );
    await expect(staleSiteSave).rejects.toThrow('导入操作');
    await expect(stalePreferenceSave).rejects.toThrow('导入操作');
    expect(storageData['site-data-v1']).toEqual(
      expect.objectContaining({
        categories: [expect.objectContaining({ name: '导入分类' })],
      })
    );
    expect(storageData['extension-preferences-v1']).toEqual({
      language: 'en',
      theme: 'light',
      selectedHomeBackground: null,
    });
  });

  it('多仓库实例在导入期间不会将旧快照写回存储', async () => {
    const importTask = new ExtensionStateRepository().replaceAll(
      {
        categories: [
          { name: '导入分类', en_name: 'Imported', icon: '', web: [] },
        ],
      },
      { language: 'en', theme: 'light', selectedHomeBackground: null }
    );

    const writes = [
      new SiteDataRepository().save({
        categories: [{ name: '旧页面一', en_name: 'Stale 1', icon: '', web: [] }],
      }),
      new SiteDataRepository().replace({
        categories: [{ name: '旧页面二', en_name: 'Stale 2', icon: '', web: [] }],
      }),
      new PreferencesRepository().save({ language: 'zh', theme: 'dark' }),
    ];

    await expect(importTask).resolves.toBeDefined();
    await Promise.all(
      writes.map(write => expect(write).rejects.toThrow('导入操作'))
    );
    expect(storageData['site-data-v1']).toEqual(
      expect.objectContaining({
        categories: [expect.objectContaining({ name: '导入分类' })],
      })
    );
  });
});

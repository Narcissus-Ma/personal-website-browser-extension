import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  normalizeRecentWebsites,
  RECENT_WEBSITES_STORAGE_KEY,
  RecentSitesRepository,
} from '../../src/extension/recent-sites-repository';
import { STORAGE_REVISION_KEY } from '../../src/extension/storage-messages';

const storageData: Record<string, unknown> = {};
const storageChanged = {
  addListener: vi.fn(),
  removeListener: vi.fn(),
};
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

const website = {
  title: '示例网站',
  url: 'https://example.com/',
  logo: 'https://example.com/favicon.ico',
  desc: '示例描述',
};

beforeEach(() => {
  Object.keys(storageData).forEach(key => delete storageData[key]);
  storageLocal.get.mockClear();
  storageLocal.set.mockClear();
  storageChanged.addListener.mockClear();
  storageChanged.removeListener.mockClear();
  vi.stubGlobal('chrome', {
    storage: { local: storageLocal, onChanged: storageChanged },
  });
});

describe('最近打开网站存储', () => {
  it('规范化记录、过滤非法链接并按 URL 去重', () => {
    expect(
      normalizeRecentWebsites([
        website,
        { ...website, title: '重复网站' },
        { ...website, url: 'javascript:alert(1)' },
        { title: '缺少地址' },
      ])
    ).toEqual([website]);
  });

  it('加载空存储时返回空列表', async () => {
    await expect(new RecentSitesRepository().load()).resolves.toEqual([]);
  });

  it('添加网站并将重复网站移动到首位', async () => {
    const repository = new RecentSitesRepository();
    const secondWebsite = {
      ...website,
      title: '第二个网站',
      url: 'https://second.example.com/',
    };

    await repository.add(website);
    await expect(repository.add(secondWebsite)).resolves.toEqual([
      secondWebsite,
      website,
    ]);
    await expect(repository.add(website)).resolves.toEqual([
      website,
      secondWebsite,
    ]);

    expect(storageData[RECENT_WEBSITES_STORAGE_KEY]).toEqual([
      website,
      secondWebsite,
    ]);
  });

  it('同步其它新标签页写入并更新 revision', () => {
    const repository = new RecentSitesRepository();
    const listener = vi.fn();
    repository.subscribe(listener);

    const storageListener = storageChanged.addListener.mock.calls[0]?.[0] as (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string
    ) => void;
    storageListener(
      {
        [STORAGE_REVISION_KEY]: { newValue: 4 },
        [RECENT_WEBSITES_STORAGE_KEY]: { newValue: [website] },
      },
      'local'
    );

    expect(listener).toHaveBeenCalledWith([website]);
    expect(storageChanged.removeListener).not.toHaveBeenCalled();
  });
});

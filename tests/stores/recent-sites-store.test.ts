import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RECENT_WEBSITES_STORAGE_KEY } from '../../src/extension/recent-sites-repository';
import { useRecentSitesStore } from '../../src/stores/recent-sites-store';

const storageData: Record<string, unknown> = {};
const storageChanged = {
  addListener: vi.fn(),
  removeListener: vi.fn(),
};
const storageLocal = {
  get: vi.fn(async (key: string) => ({ [key]: storageData[key] })),
  set: vi.fn(async (values: Record<string, unknown>) => {
    Object.assign(storageData, values);
  }),
};

const firstWebsite = {
  title: '第一个网站',
  url: 'https://first.example.com/',
  logo: 'https://first.example.com/favicon.ico',
  desc: '',
};
const secondWebsite = {
  title: '第二个网站',
  url: 'https://second.example.com/',
  logo: 'https://second.example.com/favicon.ico',
  desc: '',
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
  useRecentSitesStore.getState().stopStorageSync();
  useRecentSitesStore.setState({ recentWebsites: [], isLoading: true });
});

describe('最近打开网站状态', () => {
  it('加载后保存点击记录，并将重复点击的网站移到首位', async () => {
    await useRecentSitesStore.getState().loadFromStorage();

    useRecentSitesStore.getState().addRecentWebsite(firstWebsite);
    useRecentSitesStore.getState().addRecentWebsite(secondWebsite);
    useRecentSitesStore.getState().addRecentWebsite(firstWebsite);

    expect(useRecentSitesStore.getState().recentWebsites).toEqual([
      firstWebsite,
      secondWebsite,
    ]);

    await vi.waitFor(() =>
      expect(storageData[RECENT_WEBSITES_STORAGE_KEY]).toEqual([
        firstWebsite,
        secondWebsite,
      ])
    );
  });
});

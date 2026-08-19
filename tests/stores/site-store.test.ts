import { beforeEach, describe, expect, it, vi } from 'vitest';

const repositoryMock = vi.hoisted(() => ({
  load: vi.fn(async () => ({
    categories: [],
    searchEngines: [],
    backgrounds: [{ name: '默认背景', url: null }],
    headerTagLinks: [],
    footerTagLinks: [],
  })),
  save: vi.fn(),
  subscribe: vi.fn(),
}));

vi.mock('../../src/extension/site-data-repository', () => ({
  SiteDataRepository: class {
    load = repositoryMock.load;
    save = repositoryMock.save;
    subscribe = repositoryMock.subscribe;
  },
}));

import { useSiteStore } from '../../src/stores/site-store';

describe('site store 的扩展存储同步', () => {
  beforeEach(() => {
    repositoryMock.load.mockClear();
    repositoryMock.save.mockClear();
    repositoryMock.subscribe.mockClear();
    repositoryMock.subscribe.mockReturnValue(vi.fn());
    useSiteStore.getState().stopStorageSync();
  });

  it('加载后仅注册一次订阅，并将外部站点数据变更应用到 UI 状态', async () => {
    await useSiteStore.getState().loadFromStorage();
    await useSiteStore.getState().loadFromStorage();

    expect(repositoryMock.subscribe).toHaveBeenCalledOnce();
    const listener = repositoryMock.subscribe.mock.calls[0]?.[0] as (data: {
      categories: Array<{ name: string }>;
    }) => void;
    listener({
      categories: [
        { name: '来自外部', en_name: 'External', icon: '', web: [] },
      ],
      searchEngines: [],
      backgrounds: [{ name: '默认背景', url: null }],
      headerTagLinks: [],
      footerTagLinks: [],
    });

    expect(useSiteStore.getState().categories[0]?.name).toBe('来自外部');
  });

  it('停止同步会取消订阅', async () => {
    const unsubscribe = vi.fn();
    repositoryMock.subscribe.mockReturnValueOnce(unsubscribe);
    useSiteStore.getState().startStorageSync();

    useSiteStore.getState().stopStorageSync();

    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('外部存储变更先到达时，不会被较旧的初始加载结果覆盖', async () => {
    let resolveLoad:
      | ((data: ReturnType<typeof useSiteStore.getState>) => void)
      | undefined;
    repositoryMock.load.mockReturnValueOnce(
      new Promise(resolve => {
        resolveLoad = resolve as typeof resolveLoad;
      })
    );
    const loading = useSiteStore.getState().loadFromStorage();
    const listener = repositoryMock.subscribe.mock.calls[0]?.[0] as (data: {
      categories: Array<{ name: string }>;
    }) => void;
    listener({
      categories: [{ name: '外部新数据', en_name: 'New', icon: '', web: [] }],
      searchEngines: [],
      backgrounds: [{ name: '默认背景', url: null }],
      headerTagLinks: [],
      footerTagLinks: [],
    });
    resolveLoad?.({
      categories: [{ name: '旧加载数据', en_name: 'Old', icon: '', web: [] }],
      searchEngines: [],
      backgrounds: [{ name: '默认背景', url: null }],
      headerTagLinks: [],
      footerTagLinks: [],
    } as ReturnType<typeof useSiteStore.getState>);
    await loading;

    expect(useSiteStore.getState().categories[0]?.name).toBe('外部新数据');
  });
});

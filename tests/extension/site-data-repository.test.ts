import { beforeEach, describe, expect, it, vi } from 'vitest';

import defaultSiteData from '../../src/data/default-site-data.json';
import { getLocal } from '../../src/extension/chrome-api';
import { SiteDataRepository } from '../../src/extension/site-data-repository';
import { normalizeSiteData } from '../../src/extension/site-data-schema';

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

describe('SiteDataRepository', () => {
  it('非扩展运行时明确拒绝访问存储', async () => {
    vi.stubGlobal('chrome', undefined);

    await expect(getLocal('site-data-v1')).rejects.toThrow(
      '当前环境不是浏览器扩展'
    );
  });

  it('空存储时初始化默认数据并立即保存', async () => {
    const repository = new SiteDataRepository();

    const data = await repository.load();

    expect(data).toEqual(
      expect.objectContaining({
        categories: normalizeSiteData(defaultSiteData).categories,
      })
    );
    expect(storageLocal.set).toHaveBeenCalledOnce();
    expect(storageLocal.set).toHaveBeenCalledWith({ 'site-data-v1': data });
  });

  it('保存后可读回规范化站点数据', async () => {
    const repository = new SiteDataRepository();
    const saved = await repository.save({
      categories: [{ name: '测试', en_name: 'Test', icon: '', web: [] }],
    });

    const loaded = await repository.load();

    expect(loaded).toEqual(saved);
    expect(loaded.categories[0]?.name).toBe('测试');
  });

  it('损坏存量会重置为默认数据', async () => {
    storageData['site-data-v1'] = '{损坏 JSON';
    const repository = new SiteDataRepository();

    const data = await repository.load();

    expect(data.categories).toEqual(
      normalizeSiteData(defaultSiteData).categories
    );
    expect(storageLocal.set).toHaveBeenCalledWith({ 'site-data-v1': data });
  });

  it('写入失败时将错误抛给调用者', async () => {
    storageLocal.set.mockRejectedValueOnce(new Error('写入失败'));
    const repository = new SiteDataRepository();

    await expect(repository.save({ categories: [] })).rejects.toThrow(
      '写入失败'
    );
  });

  it('只响应站点数据键的存储变更且可取消订阅', () => {
    const repository = new SiteDataRepository();
    const listener = vi.fn();

    const unsubscribe = repository.subscribe(listener);
    const storageListener = storageChanged.addListener.mock.calls[0]?.[0] as (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string
    ) => void;
    storageListener({ unrelated: { newValue: {} } }, 'local');
    storageListener(
      { 'site-data-v1': { newValue: { categories: [] } } },
      'local'
    );
    unsubscribe();

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ categories: [] })
    );
    expect(storageChanged.removeListener).toHaveBeenCalledWith(storageListener);
  });
});

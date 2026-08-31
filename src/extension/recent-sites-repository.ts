import {
  addStorageListener,
  readStorageSnapshot,
  writeStorageSnapshot,
} from './chrome-api';
import { STORAGE_REVISION_KEY } from './storage-messages';
import { runRegularStorageWrite } from './storage-write-coordinator';
import type { Website } from '../types';

export const RECENT_WEBSITES_STORAGE_KEY = 'recent-websites-v1';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== 'string' || value.trim() === '') return false;

  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

export const normalizeWebsite = (value: unknown): Website | null => {
  if (!isRecord(value) || !isHttpUrl(value.url)) {
    return null;
  }

  const title = typeof value.title === 'string' ? value.title : '';
  const logo = typeof value.logo === 'string' ? value.logo : '';
  const desc = typeof value.desc === 'string' ? value.desc : '';
  const website: Website = {
    url: value.url.trim(),
    logo,
    title,
    desc,
  };

  if (typeof value.is_hot === 'boolean') {
    website.is_hot = value.is_hot;
  }

  return website;
};

export const normalizeRecentWebsites = (value: unknown): Website[] => {
  const rawWebsites = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.recentWebsites)
      ? value.recentWebsites
      : [];
  const seenUrls = new Set<string>();

  return rawWebsites.reduce<Website[]>((websites, item) => {
    const website = normalizeWebsite(item);
    if (!website || seenUrls.has(website.url)) {
      return websites;
    }

    seenUrls.add(website.url);
    websites.push(website);
    return websites;
  }, []);
};

const isRevision = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

const isStaleWriteError = (error: unknown): boolean =>
  error instanceof Error && error.message.includes('数据已被其它页面更新');

/**
 * 最近打开网站的扩展本地存储仓库。
 *
 * 最近打开记录与可编辑站点数据分开保存，因此不会被管理页面的站点保存或备份导入覆盖。
 */
export class RecentSitesRepository {
  private revision: number | undefined;

  async load(): Promise<Website[]> {
    const snapshot = await readStorageSnapshot([RECENT_WEBSITES_STORAGE_KEY]);
    this.revision = snapshot.revision;
    return normalizeRecentWebsites(
      snapshot.values[RECENT_WEBSITES_STORAGE_KEY]
    );
  }

  /**
   * 添加一条最近访问记录。写入前重新读取最新列表，避免多个新标签页互相覆盖。
   */
  async add(website: Website): Promise<Website[]> {
    const normalizedWebsite = normalizeWebsite(website);
    if (!normalizedWebsite) {
      return this.load();
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await runRegularStorageWrite(async () => {
          const snapshot = await readStorageSnapshot([
            RECENT_WEBSITES_STORAGE_KEY,
          ]);
          this.revision = snapshot.revision;
          const currentWebsites = normalizeRecentWebsites(
            snapshot.values[RECENT_WEBSITES_STORAGE_KEY]
          );
          const nextWebsites = [
            normalizedWebsite,
            ...currentWebsites.filter(
              item => item.url !== normalizedWebsite.url
            ),
          ];

          this.revision = await writeStorageSnapshot(
            { [RECENT_WEBSITES_STORAGE_KEY]: nextWebsites },
            'regular',
            this.revision
          );
          return nextWebsites;
        });
      } catch (error) {
        if (!isStaleWriteError(error) || attempt === 2) {
          throw error;
        }
        this.revision = undefined;
      }
    }

    throw new Error('最近打开记录保存失败');
  }

  subscribe(listener: (websites: Website[]) => void): () => void {
    return addStorageListener((changes, areaName) => {
      if (areaName !== 'local') return;

      const revision = changes[STORAGE_REVISION_KEY]?.newValue;
      if (isRevision(revision)) {
        this.revision = revision;
      }

      const changed = changes[RECENT_WEBSITES_STORAGE_KEY];
      if (!changed) return;

      listener(normalizeRecentWebsites(changed.newValue));
    });
  }
}

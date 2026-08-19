import defaultSiteData from '../data/default-site-data.json';
import {
  addStorageListener,
  readStorageSnapshot,
  writeStorageSnapshot,
} from './chrome-api';
import { normalizeSiteData, parseSiteData } from './site-data-schema';
import { runRegularStorageWrite } from './storage-write-coordinator';
import type { SiteData } from '../types';

export const SITE_DATA_STORAGE_KEY = 'site-data-v1';

export class SiteDataRepository {
  private revision: number | undefined;

  async load(): Promise<SiteData> {
    const snapshot = await readStorageSnapshot([SITE_DATA_STORAGE_KEY]);
    this.revision = snapshot.revision;
    const saved = snapshot.values[SITE_DATA_STORAGE_KEY];

    if (saved === undefined) {
      const data = normalizeSiteData(defaultSiteData);
      this.revision = await runRegularStorageWrite(() =>
        writeStorageSnapshot(
          { [SITE_DATA_STORAGE_KEY]: data },
          'regular',
          this.revision
        )
      );
      return data;
    }

    try {
      return parseSiteData(saved);
    } catch {
      const data = normalizeSiteData(defaultSiteData);
      this.revision = await runRegularStorageWrite(() =>
        writeStorageSnapshot(
          { [SITE_DATA_STORAGE_KEY]: data },
          'regular',
          this.revision
        )
      );
      return data;
    }
  }

  async save(data: unknown): Promise<SiteData> {
    const parsed = parseSiteData(data);
    await this.ensureRevision();
    this.revision = await runRegularStorageWrite(() =>
      writeStorageSnapshot(
        { [SITE_DATA_STORAGE_KEY]: parsed },
        'regular',
        this.revision
      )
    );
    return parsed;
  }

  async replace(data: unknown): Promise<SiteData> {
    return this.save(data);
  }

  subscribe(listener: (data: SiteData) => void): () => void {
    return addStorageListener((changes, areaName) => {
      if (areaName !== 'local') return;
      const changed = changes[SITE_DATA_STORAGE_KEY];
      if (!changed?.newValue) return;

      try {
        listener(parseSiteData(changed.newValue));
      } catch {
        // 忽略其它上下文写入的损坏数据，下一次加载时会恢复默认值。
      }
    });
  }

  private async ensureRevision(): Promise<void> {
    if (this.revision !== undefined) return;
    const snapshot = await readStorageSnapshot([SITE_DATA_STORAGE_KEY]);
    this.revision = snapshot.revision;
  }
}

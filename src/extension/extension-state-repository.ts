import { writeStorageSnapshot } from './chrome-api';
import {
  PREFERENCES_STORAGE_KEY,
  PreferencesRepository,
} from './preferences-repository';
import { SITE_DATA_STORAGE_KEY } from './site-data-repository';
import { parseSiteData } from './site-data-schema';
import { runStorageReplacement } from './storage-write-coordinator';
import type { ExtensionPreferences } from './preferences-repository';
import type { SiteData } from '../types';

export class ExtensionStateRepository {
  async replaceAll(
    data: unknown,
    preferences: unknown
  ): Promise<{ data: SiteData; preferences: ExtensionPreferences }> {
    const normalizedData = parseSiteData(data);
    const backgroundUrls = normalizedData.backgrounds.flatMap(background =>
      background.url ? [background.url] : []
    );
    const normalizedPreferences = new PreferencesRepository().parse(
      preferences,
      backgroundUrls
    );

    await runStorageReplacement(() =>
      writeStorageSnapshot(
        {
          [SITE_DATA_STORAGE_KEY]: normalizedData,
          [PREFERENCES_STORAGE_KEY]: normalizedPreferences,
        },
        'replacement'
      )
    );

    return { data: normalizedData, preferences: normalizedPreferences };
  }
}

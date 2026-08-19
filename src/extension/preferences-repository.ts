import { readStorageSnapshot, writeStorageSnapshot } from './chrome-api';
import { runRegularStorageWrite } from './storage-write-coordinator';

export type ExtensionLanguage = 'zh' | 'en';
export type ExtensionTheme = 'light' | 'dark';

export interface ExtensionPreferences {
  language: ExtensionLanguage;
  theme: ExtensionTheme;
  selectedHomeBackground: string | null;
}

export const PREFERENCES_STORAGE_KEY = 'extension-preferences-v1';

export const DEFAULT_EXTENSION_PREFERENCES: ExtensionPreferences = {
  language: 'zh',
  theme: 'dark',
  selectedHomeBackground: null,
};

const normalizePreferences = (
  value: unknown,
  backgroundUrls?: readonly string[]
): ExtensionPreferences => {
  const raw =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const selectedHomeBackground =
    typeof raw.selectedHomeBackground === 'string' &&
    (!backgroundUrls || backgroundUrls.includes(raw.selectedHomeBackground))
      ? raw.selectedHomeBackground
      : null;

  return {
    language: raw.language === 'en' ? 'en' : 'zh',
    theme: raw.theme === 'light' ? 'light' : 'dark',
    selectedHomeBackground,
  };
};

export class PreferencesRepository {
  private revision: number | undefined;

  async load(
    backgroundUrls?: readonly string[]
  ): Promise<ExtensionPreferences> {
    const snapshot = await readStorageSnapshot([PREFERENCES_STORAGE_KEY]);
    this.revision = snapshot.revision;
    const saved = snapshot.values[PREFERENCES_STORAGE_KEY];
    return normalizePreferences(saved, backgroundUrls);
  }

  async save(preferences: unknown): Promise<ExtensionPreferences> {
    const normalized = normalizePreferences(preferences);
    await this.ensureRevision();
    return runRegularStorageWrite(async () => {
      this.revision = await writeStorageSnapshot(
        { [PREFERENCES_STORAGE_KEY]: normalized },
        'regular',
        this.revision
      );
      return normalized;
    });
  }

  async update(
    preferences: Partial<ExtensionPreferences>
  ): Promise<ExtensionPreferences> {
    return runRegularStorageWrite(async () => {
      const current = await this.load();
      const normalized = normalizePreferences({ ...current, ...preferences });
      this.revision = await writeStorageSnapshot(
        { [PREFERENCES_STORAGE_KEY]: normalized },
        'regular',
        this.revision
      );
      return normalized;
    });
  }

  parse(
    preferences: unknown,
    backgroundUrls?: readonly string[]
  ): ExtensionPreferences {
    return normalizePreferences(preferences, backgroundUrls);
  }

  private async ensureRevision(): Promise<void> {
    if (this.revision !== undefined) return;
    const snapshot = await readStorageSnapshot([PREFERENCES_STORAGE_KEY]);
    this.revision = snapshot.revision;
  }
}

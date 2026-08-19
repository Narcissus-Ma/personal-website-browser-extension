import { create } from 'zustand';
import { PreferencesRepository } from '../extension/preferences-repository';
import type { ExtensionPreferences } from '../extension/preferences-repository';

export type ThemeMode = 'light' | 'dark';

interface SyncHomeBackgroundOptions {
  isHomePage: boolean;
  backgroundUrl: string | null;
}

interface ThemeState {
  theme: ThemeMode;
  selectedHomeBackground: string | null;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  selectHomeBackground: (backgroundUrl: string | null) => void;
  applyImportedPreferences: (
    preferences: Pick<ExtensionPreferences, 'theme' | 'selectedHomeBackground'>
  ) => void;
  hydrate: (backgroundUrls?: readonly string[]) => Promise<void>;
  syncHomeBackground: (options: SyncHomeBackgroundOptions) => void;
  clearHomeBackground: () => void;
}

const preferencesRepository = new PreferencesRepository();

const applyThemeToDocument = (theme: ThemeMode) => {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
};

const applyHomeBackgroundToDocument = ({
  isHomePage,
  backgroundUrl,
  theme,
}: SyncHomeBackgroundOptions & { theme: ThemeMode }) => {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  const isActive = isHomePage && theme === 'light' && !!backgroundUrl;

  root.dataset.homeBackground = isActive ? 'active' : 'inactive';
  root.style.setProperty(
    '--home-bg-image',
    backgroundUrl ? `url("${backgroundUrl}")` : 'none'
  );
};

const clearHomeBackgroundFromDocument = () => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.homeBackground = 'inactive';
  root.style.setProperty('--home-bg-image', 'none');
};

export const useThemeStore = create<ThemeState>((set, get) => {
  applyThemeToDocument('dark');
  clearHomeBackgroundFromDocument();

  return {
    theme: 'dark',
    selectedHomeBackground: null,
    setTheme: (theme: ThemeMode) => {
      set({ theme });
      applyThemeToDocument(theme);
      void preferencesRepository.update({ theme }).catch(console.error);
    },
    toggleTheme: () => {
      const nextTheme: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
      get().setTheme(nextTheme);
    },
    selectHomeBackground: (backgroundUrl: string | null) => {
      set({ selectedHomeBackground: backgroundUrl });
      void preferencesRepository
        .update({ selectedHomeBackground: backgroundUrl })
        .catch(console.error);
    },
    applyImportedPreferences: ({ theme, selectedHomeBackground }) => {
      set({ theme, selectedHomeBackground });
      applyThemeToDocument(theme);
      clearHomeBackgroundFromDocument();
    },
    hydrate: async backgroundUrls => {
      const preferences = await preferencesRepository.load(backgroundUrls);
      set({
        theme: preferences.theme,
        selectedHomeBackground: preferences.selectedHomeBackground,
      });
      applyThemeToDocument(preferences.theme);
      clearHomeBackgroundFromDocument();
    },
    syncHomeBackground: (options: SyncHomeBackgroundOptions) => {
      applyHomeBackgroundToDocument({
        ...options,
        theme: get().theme,
      });
    },
    clearHomeBackground: () => {
      clearHomeBackgroundFromDocument();
    },
  };
});

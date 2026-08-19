import { create } from 'zustand';
import { PreferencesRepository } from '@/extension/preferences-repository';

export type Language = 'zh' | 'en';

interface LanguageState {
  language: Language;
  setLanguage: (language: Language) => void;
  hydrate: () => Promise<void>;
}

const preferencesRepository = new PreferencesRepository();

export const useLanguageStore = create<LanguageState>(set => {
  return {
    language: 'zh',
    setLanguage: (language: Language) => {
      set({ language });
      void preferencesRepository.update({ language }).catch(console.error);
    },
    hydrate: async () => {
      const preferences = await preferencesRepository.load();
      set({ language: preferences.language });
    },
  };
});

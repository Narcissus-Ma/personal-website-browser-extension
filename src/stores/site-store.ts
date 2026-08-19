import { create } from 'zustand';
import {
  DEFAULT_SITE_DATA,
  normalizeSiteData,
} from '../extension/site-data-schema';
import { SiteDataRepository } from '../extension/site-data-repository';
import type {
  BackgroundImage,
  Category,
  SearchEngine,
  SiteData,
  TagLinkItem,
  Website,
} from '../types';

interface SiteStore extends SiteData {
  setCategories: (categories: Category[]) => void;
  setSearchEngines: (engines: SearchEngine[]) => void;
  setBackgrounds: (backgrounds: BackgroundImage[]) => void;
  setHeaderTagLinks: (tagLinks: TagLinkItem[]) => void;
  setFooterTagLinks: (tagLinks: TagLinkItem[]) => void;
  addCategory: (category: Category) => void;
  updateCategory: (index: number, category: Category) => void;
  deleteCategory: (index: number) => void;
  reorderCategories: (oldIndex: number, newIndex: number) => void;
  addWebsite: (categoryIndex: number, website: Website) => void;
  updateWebsite: (
    categoryIndex: number,
    siteIndex: number,
    website: Website
  ) => void;
  deleteWebsite: (categoryIndex: number, siteIndex: number) => void;
  moveWebsite: (
    fromCategoryIndex: number,
    toCategoryIndex: number,
    siteIndex: number
  ) => void;
  reorderWebsites: (
    categoryIndex: number,
    oldIndex: number,
    newIndex: number
  ) => void;
  addSearchEngine: (engine: SearchEngine) => void;
  updateSearchEngine: (index: number, engine: SearchEngine) => void;
  deleteSearchEngine: (index: number) => void;
  reorderSearchEngines: (oldIndex: number, newIndex: number) => void;
  setDefaultEngine: (index: number) => void;
  addBackground: (background: BackgroundImage) => void;
  updateBackground: (index: number, background: BackgroundImage) => void;
  deleteBackground: (index: number) => void;
  addTagLink: (position: 'header' | 'footer', tagLink: TagLinkItem) => void;
  updateTagLink: (
    position: 'header' | 'footer',
    tagLinkId: string,
    tagLink: Partial<TagLinkItem>
  ) => void;
  deleteTagLink: (position: 'header' | 'footer', tagLinkId: string) => void;
  reorderTagLinks: (
    position: 'header' | 'footer',
    oldIndex: number,
    newIndex: number
  ) => void;
  saveToStorage: () => Promise<void>;
  loadFromStorage: () => Promise<void>;
  startStorageSync: () => void;
  stopStorageSync: () => void;
  isLoading: boolean;
  setIsLoading: (isLoading: boolean) => void;
}

const getTagLinkKey = (position: 'header' | 'footer') =>
  position === 'header' ? 'headerTagLinks' : 'footerTagLinks';

const initialSiteData = normalizeSiteData(DEFAULT_SITE_DATA);
const siteDataRepository = new SiteDataRepository();
let stopStorageSync: (() => void) | undefined;
let storageSyncGeneration = 0;

export const useSiteStore = create<SiteStore>((set, get) => ({
  ...initialSiteData,
  isLoading: true,
  setIsLoading: isLoading => set({ isLoading }),
  setCategories: categories => set({ categories }),
  setSearchEngines: searchEngines => set({ searchEngines }),
  setBackgrounds: backgrounds =>
    set({ backgrounds: normalizeSiteData({ backgrounds }).backgrounds }),
  setHeaderTagLinks: headerTagLinks =>
    set({
      headerTagLinks: normalizeSiteData({ headerTagLinks }).headerTagLinks,
    }),
  setFooterTagLinks: footerTagLinks =>
    set({
      footerTagLinks: normalizeSiteData({ footerTagLinks }).footerTagLinks,
    }),
  addCategory: category =>
    set(state => ({ categories: [...state.categories, category] })),
  updateCategory: (index, category) =>
    set(state => {
      const newCategories = [...state.categories];
      newCategories[index] = category;
      return { categories: newCategories };
    }),
  deleteCategory: index =>
    set(state => {
      if (state.categories.length <= 1) return state;
      const newCategories = [...state.categories];
      newCategories.splice(index, 1);
      return { categories: newCategories };
    }),
  reorderCategories: (oldIndex, newIndex) =>
    set(state => {
      if (oldIndex === newIndex) return state;
      const newCategories = [...state.categories];
      if (
        oldIndex < 0 ||
        newIndex < 0 ||
        oldIndex >= newCategories.length ||
        newIndex >= newCategories.length
      ) {
        return state;
      }
      const [movedItem] = newCategories.splice(oldIndex, 1);
      if (!movedItem) return state;
      newCategories.splice(newIndex, 0, movedItem);
      return { categories: newCategories };
    }),
  addWebsite: (categoryIndex, website) =>
    set(state => {
      const newCategories = [...state.categories];
      newCategories[categoryIndex].web = [
        ...(newCategories[categoryIndex].web || []),
        website,
      ];
      return { categories: newCategories };
    }),
  updateWebsite: (categoryIndex, siteIndex, website) =>
    set(state => {
      const newCategories = [...state.categories];
      if (newCategories[categoryIndex].web) {
        newCategories[categoryIndex].web![siteIndex] = website;
      }
      return { categories: newCategories };
    }),
  deleteWebsite: (categoryIndex, siteIndex) =>
    set(state => {
      const newCategories = [...state.categories];
      if (newCategories[categoryIndex].web) {
        newCategories[categoryIndex].web!.splice(siteIndex, 1);
      }
      return { categories: newCategories };
    }),
  moveWebsite: (fromCategoryIndex, toCategoryIndex, siteIndex) =>
    set(state => {
      const newCategories = [...state.categories];
      if (
        newCategories[fromCategoryIndex].web &&
        newCategories[toCategoryIndex].web !== undefined
      ) {
        const website = newCategories[fromCategoryIndex].web![siteIndex];
        newCategories[fromCategoryIndex].web!.splice(siteIndex, 1);
        newCategories[toCategoryIndex].web = [
          ...(newCategories[toCategoryIndex].web || []),
          website,
        ];
      }
      return { categories: newCategories };
    }),
  reorderWebsites: (categoryIndex, oldIndex, newIndex) =>
    set(state => {
      const newCategories = [...state.categories];
      if (newCategories[categoryIndex].web) {
        const websites = [...newCategories[categoryIndex].web!];
        const [movedItem] = websites.splice(oldIndex, 1);
        websites.splice(newIndex, 0, movedItem);
        newCategories[categoryIndex].web = websites;
      }
      return { categories: newCategories };
    }),
  addSearchEngine: engine =>
    set(state => ({ searchEngines: [...state.searchEngines, engine] })),
  updateSearchEngine: (index, engine) =>
    set(state => {
      const newEngines = [...state.searchEngines];
      newEngines[index] = engine;
      return { searchEngines: newEngines };
    }),
  deleteSearchEngine: index =>
    set(state => {
      const newEngines = [...state.searchEngines];
      newEngines.splice(index, 1);
      return { searchEngines: newEngines };
    }),
  reorderSearchEngines: (oldIndex, newIndex) =>
    set(state => {
      if (oldIndex === newIndex) return state;
      const newEngines = [...state.searchEngines];
      if (
        oldIndex < 0 ||
        newIndex < 0 ||
        oldIndex >= newEngines.length ||
        newIndex >= newEngines.length
      ) {
        return state;
      }
      const [movedItem] = newEngines.splice(oldIndex, 1);
      if (!movedItem) return state;
      newEngines.splice(newIndex, 0, movedItem);
      return { searchEngines: newEngines };
    }),
  setDefaultEngine: () => {},
  addBackground: background =>
    set(state => ({ backgrounds: [...state.backgrounds, background] })),
  updateBackground: (index, background) =>
    set(state => {
      const newBackgrounds = [...state.backgrounds];
      newBackgrounds[index] = background;
      return {
        backgrounds: normalizeSiteData({ backgrounds: newBackgrounds })
          .backgrounds,
      };
    }),
  deleteBackground: index =>
    set(state => {
      const target = state.backgrounds[index];
      if (!target || target.url === null) {
        return state;
      }
      const newBackgrounds = [...state.backgrounds];
      newBackgrounds.splice(index, 1);
      return {
        backgrounds: normalizeSiteData({ backgrounds: newBackgrounds })
          .backgrounds,
      };
    }),
  addTagLink: (position, tagLink) =>
    set(state => {
      const key = getTagLinkKey(position);
      const currentLinks = [...state[key]];
      const nextLink = {
        ...tagLink,
        position,
        target: tagLink.target || (tagLink.isExternal ? '_blank' : '_self'),
        order: currentLinks.length + 1,
      };
      return {
        [key]: [...currentLinks, nextLink],
      } as Pick<SiteStore, typeof key>;
    }),
  updateTagLink: (position, tagLinkId, tagLink) =>
    set(state => {
      const key = getTagLinkKey(position);
      const currentLinks = [...state[key]];
      const nextLinks = currentLinks.map(item => {
        if (item.id !== tagLinkId) return item;
        const merged = { ...item, ...tagLink, position };
        return {
          ...merged,
          target: merged.target || (merged.isExternal ? '_blank' : '_self'),
        };
      });
      return { [key]: nextLinks } as Pick<SiteStore, typeof key>;
    }),
  deleteTagLink: (position, tagLinkId) =>
    set(state => {
      const key = getTagLinkKey(position);
      const currentLinks = [...state[key]];
      const nextLinks = currentLinks
        .filter(item => item.id !== tagLinkId)
        .map((item, index) => ({ ...item, order: index + 1 }));
      return { [key]: nextLinks } as Pick<SiteStore, typeof key>;
    }),
  reorderTagLinks: (position, oldIndex, newIndex) =>
    set(state => {
      if (oldIndex === newIndex) return state;
      const key = getTagLinkKey(position);
      const currentLinks = [...state[key]];
      if (
        oldIndex < 0 ||
        newIndex < 0 ||
        oldIndex >= currentLinks.length ||
        newIndex >= currentLinks.length
      ) {
        return state;
      }
      const [movedItem] = currentLinks.splice(oldIndex, 1);
      if (!movedItem) return state;
      currentLinks.splice(newIndex, 0, movedItem);
      return {
        [key]: currentLinks.map((item, index) => ({
          ...item,
          order: index + 1,
        })),
      } as Pick<SiteStore, typeof key>;
    }),
  loadFromStorage: async () => {
    set({ isLoading: true });
    const loadGeneration = storageSyncGeneration;
    get().startStorageSync();
    try {
      const data = await siteDataRepository.load();
      if (loadGeneration === storageSyncGeneration) {
        set({ ...data });
      }
    } finally {
      set({ isLoading: false });
    }
  },
  saveToStorage: async () => {
    const {
      categories,
      searchEngines,
      backgrounds,
      headerTagLinks,
      footerTagLinks,
    } = get();
    await siteDataRepository.save({
      categories,
      searchEngines,
      backgrounds,
      headerTagLinks,
      footerTagLinks,
    });
  },
  startStorageSync: () => {
    if (stopStorageSync) return;
    stopStorageSync = siteDataRepository.subscribe(data => {
      storageSyncGeneration += 1;
      set({ ...data });
    });
  },
  stopStorageSync: () => {
    stopStorageSync?.();
    stopStorageSync = undefined;
  },
}));

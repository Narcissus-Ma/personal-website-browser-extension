import { create } from 'zustand';
import { RecentSitesRepository } from '../extension/recent-sites-repository';
import type { Website } from '@/types';

interface RecentSitesState {
  /** 最近点击过的网站快照，按最近点击顺序排列 */
  recentWebsites: Website[];
  /** 是否正在从扩展本地存储恢复 */
  isLoading: boolean;
  /** 从扩展本地存储加载最近访问记录 */
  loadFromStorage: () => Promise<void>;
  /** 添加网站记录，并将重复网站移动到列表首位 */
  addRecentWebsite: (website: Website) => void;
  /** 开始监听其它新标签页的最近访问变更 */
  startStorageSync: () => void;
  /** 停止监听最近访问变更 */
  stopStorageSync: () => void;
}

const recentSitesRepository = new RecentSitesRepository();
let stopStorageSync: (() => void) | undefined;
let storageSyncGeneration = 0;

export const useRecentSitesStore = create<RecentSitesState>((set, get) => ({
  recentWebsites: [],
  isLoading: true,
  loadFromStorage: async () => {
    set({ isLoading: true });
    const loadGeneration = storageSyncGeneration;
    get().startStorageSync();

    try {
      const websites = await recentSitesRepository.load();
      if (loadGeneration === storageSyncGeneration) {
        set({ recentWebsites: websites });
      }
    } finally {
      set({ isLoading: false });
    }
  },
  addRecentWebsite: website => {
    storageSyncGeneration += 1;
    set(state => ({
      recentWebsites: [
        website,
        ...state.recentWebsites.filter(item => item.url !== website.url),
      ],
    }));

    void recentSitesRepository.add(website).catch(() => {
      console.warn('最近打开记录保存失败，将继续打开网站。');
    });
  },
  startStorageSync: () => {
    if (stopStorageSync) return;

    stopStorageSync = recentSitesRepository.subscribe(websites => {
      storageSyncGeneration += 1;
      set({ recentWebsites: websites });
    });
  },
  stopStorageSync: () => {
    stopStorageSync?.();
    stopStorageSync = undefined;
  },
}));

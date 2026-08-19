// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const storageLocal = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
}));

vi.stubGlobal('chrome', {
  storage: {
    local: storageLocal,
  },
});

import { useThemeStore } from '../../src/stores/theme-store';

describe('ThemeStore 导入偏好同步', () => {
  beforeEach(() => {
    storageLocal.set.mockClear();
    useThemeStore.setState({
      theme: 'dark',
      selectedHomeBackground: null,
    });
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.style.colorScheme = 'dark';
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('导入后同步主题内存和 document，且不额外写入存储', () => {
    useThemeStore.getState().applyImportedPreferences({
      theme: 'light',
      selectedHomeBackground: 'https://example.com/background.jpg',
    });

    expect(useThemeStore.getState()).toMatchObject({
      theme: 'light',
      selectedHomeBackground: 'https://example.com/background.jpg',
    });
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(storageLocal.set).not.toHaveBeenCalled();
  });
});

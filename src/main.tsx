import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { ConfigProvider, theme as antdTheme } from 'antd';
import { router } from './router';
import 'antd/dist/reset.css';
import './assets/styles/global.less';
import { useTheme } from '@/hooks';
import { ClickEffect, Loading } from './components';
import { useSiteStore } from './stores/site-store';
import { useRecentSitesStore } from './stores/recent-sites-store';
import { useLanguageStore } from './stores/language-store';
import { useThemeStore } from './stores/theme-store';

const AppRoot: React.FC = () => {
  const { theme } = useTheme();
  const { isLoading } = useSiteStore();
  const [hasHydrated, setHasHydrated] = useState(false);
  const hasStartedHydrating = useRef(false);

  useEffect(() => {
    if (hasStartedHydrating.current) return;
    hasStartedHydrating.current = true;

    const hydrate = async () => {
      const siteStore = useSiteStore.getState();
      await Promise.all([
        siteStore.loadFromStorage(),
        useRecentSitesStore.getState().loadFromStorage(),
        useLanguageStore.getState().hydrate(),
        useThemeStore.getState().hydrate(),
      ]);
      const backgroundUrls = useSiteStore
        .getState()
        .backgrounds.flatMap(background =>
          background.url ? [background.url] : []
        );
      await useThemeStore.getState().hydrate(backgroundUrls);
    };

    void hydrate()
      .catch(console.error)
      .finally(() => setHasHydrated(true));
  }, []);

  return (
    <ConfigProvider
      theme={{
        algorithm:
          theme === 'dark'
            ? antdTheme.darkAlgorithm
            : antdTheme.defaultAlgorithm,
      }}
    >
      <Loading isLoading={isLoading || !hasHydrated} />
      <RouterProvider router={router} />
      <ClickEffect type="fireworks" />
    </ConfigProvider>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppRoot />
  </React.StrictMode>
);

import { useEffect, useRef } from 'react';
import { useSiteStore } from '../stores';

export const useCategories = () => {
  const { categories, setCategories, loadFromStorage } = useSiteStore();
  const hasLoaded = useRef(false);

  useEffect(() => {
    if (hasLoaded.current) {
      return;
    }
    if (categories.length === 0) {
      void loadFromStorage().catch(console.error);
    }
    hasLoaded.current = true;
  }, [categories.length, setCategories, loadFromStorage]);

  return { categories, setCategories };
};

import type {
  BackgroundImage,
  Category,
  SearchEngine,
  SiteData,
  TagLinkItem,
  Website,
} from '@/types';

const DEFAULT_BACKGROUNDS: BackgroundImage[] = [
  {
    name: '默认背景',
    url: null,
  },
];

const DEFAULT_HEADER_TAG_LINKS: TagLinkItem[] = [
  {
    id: 'about',
    name: '关于我',
    en_name: 'About',
    url: '/about',
    isExternal: false,
    position: 'header',
    target: '_self',
    iconType: 'antd',
    iconName: 'InfoCircleOutlined',
    iconUrl: '',
    order: 1,
    enabled: true,
  },
];

const DEFAULT_FOOTER_TAG_LINKS: TagLinkItem[] = [
  {
    id: 'friend-github',
    name: 'GitHub',
    en_name: 'GitHub',
    url: 'https://github.com/Narcissus-Ma',
    isExternal: true,
    position: 'footer',
    target: '_blank',
    iconType: 'antd',
    iconName: 'GithubOutlined',
    iconUrl: '',
    order: 1,
    enabled: true,
  },
];

export const DEFAULT_SITE_DATA: SiteData = {
  categories: [],
  searchEngines: [],
  backgrounds: DEFAULT_BACKGROUNDS,
  headerTagLinks: DEFAULT_HEADER_TAG_LINKS,
  footerTagLinks: DEFAULT_FOOTER_TAG_LINKS,
};

type SiteDataKey = keyof SiteData;

const siteDataKeys: SiteDataKey[] = [
  'categories',
  'searchEngines',
  'backgrounds',
  'headerTagLinks',
  'footerTagLinks',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== 'string' || value.trim() === '') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

const isSafeBackgroundUrl = (value: unknown): value is string =>
  isHttpUrl(value) ||
  (typeof value === 'string' && value.startsWith('data:image/'));

const isRelativePath = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.startsWith('/') &&
  !value.startsWith('//') &&
  !value.includes('\\\\');

const isWebsite = (value: unknown): value is Website =>
  isRecord(value) &&
  typeof value.title === 'string' &&
  typeof value.logo === 'string' &&
  (value.desc === undefined || typeof value.desc === 'string') &&
  isHttpUrl(value.url) &&
  (value.is_hot === undefined || typeof value.is_hot === 'boolean');

const isCategory = (
  value: unknown,
  ancestors: readonly object[] = []
): value is Category => {
  if (
    !isRecord(value) ||
    typeof value.name !== 'string' ||
    typeof value.en_name !== 'string' ||
    typeof value.icon !== 'string' ||
    ancestors.includes(value)
  ) {
    return false;
  }

  const nextAncestors = [...ancestors, value];
  if (
    value.web !== undefined &&
    (!Array.isArray(value.web) || !value.web.every(isWebsite))
  ) {
    return false;
  }
  return (
    value.children === undefined ||
    (Array.isArray(value.children) &&
      value.children.every(child => isCategory(child, nextAncestors)))
  );
};

const isSearchEngine = (value: unknown): value is SearchEngine =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  typeof value.icon === 'string' &&
  isHttpUrl(value.url);

const isBackgroundImage = (value: unknown): value is BackgroundImage =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  (isSafeBackgroundUrl(value.url) || value.url === null);

const isTagLink = (
  value: unknown,
  position: 'header' | 'footer'
): value is TagLinkItem => {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.en_name !== 'string' ||
    typeof value.isExternal !== 'boolean' ||
    value.position !== position ||
    !Number.isFinite(value.order) ||
    typeof value.enabled !== 'boolean'
  ) {
    return false;
  }

  const validUrl = value.isExternal
    ? isHttpUrl(value.url)
    : isRelativePath(value.url);
  if (!validUrl) return false;

  return (
    (value.target === undefined ||
      value.target === '_self' ||
      value.target === '_blank') &&
    (value.iconType === undefined ||
      value.iconType === 'none' ||
      value.iconType === 'antd' ||
      value.iconType === 'image') &&
    (value.iconName === undefined || typeof value.iconName === 'string') &&
    (value.iconUrl === undefined ||
      value.iconUrl === '' ||
      isHttpUrl(value.iconUrl))
  );
};

const projectWebsite = (value: Website): Website => ({
  title: value.title,
  url: value.url,
  logo: value.logo,
  desc: value.desc ?? '',
  ...(value.is_hot === undefined ? {} : { is_hot: value.is_hot }),
});

const projectCategory = (value: Category): Category => ({
  name: value.name,
  en_name: value.en_name,
  icon: value.icon,
  ...(value.web === undefined ? {} : { web: value.web.map(projectWebsite) }),
  ...(value.children === undefined
    ? {}
    : { children: value.children.map(projectCategory) }),
});

const projectSearchEngine = (value: SearchEngine): SearchEngine => ({
  name: value.name,
  icon: value.icon,
  url: value.url,
});

const projectBackground = (value: BackgroundImage): BackgroundImage => ({
  name: value.name,
  url: value.url,
});

const projectTagLink = (value: TagLinkItem): TagLinkItem => ({
  id: value.id,
  name: value.name,
  en_name: value.en_name,
  url: value.url,
  isExternal: value.isExternal,
  position: value.position,
  target: value.target,
  iconType: value.iconType,
  iconName: value.iconName,
  iconUrl: value.iconUrl,
  order: value.order,
  enabled: value.enabled,
});

const cloneValue = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map(item => cloneValue(item)) as T;
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, cloneValue(item)])
    ) as T;
  }
  return value;
};

const cloneItems = <T>(items: T[]): T[] => items.map(item => cloneValue(item));

const normalizeBackgrounds = (backgrounds: unknown): BackgroundImage[] => {
  if (!Array.isArray(backgrounds) || backgrounds.length === 0) {
    return cloneItems(DEFAULT_SITE_DATA.backgrounds);
  }

  const validBackgrounds = backgrounds
    .filter(isBackgroundImage)
    .map(projectBackground);
  if (validBackgrounds.length === 0) {
    return cloneItems(DEFAULT_SITE_DATA.backgrounds);
  }

  const hasDefaultBackground = validBackgrounds.some(item => item.url === null);
  return hasDefaultBackground
    ? cloneItems(validBackgrounds)
    : [
        ...cloneItems(DEFAULT_SITE_DATA.backgrounds),
        ...cloneItems(validBackgrounds),
      ];
};

const normalizeTagLinks = (
  tagLinks: unknown,
  position: 'header' | 'footer',
  fallback: TagLinkItem[]
): TagLinkItem[] => {
  if (tagLinks === undefined) {
    return cloneItems(fallback);
  }

  if (!Array.isArray(tagLinks) || tagLinks.length === 0) {
    return [];
  }

  const filteredLinks = tagLinks
    .filter(
      (item): item is Record<string, unknown> =>
        isRecord(item) && item.position === position && Boolean(item.url)
    )
    .map((item, index) => {
      const isExternal = Boolean(item.isExternal);
      const target =
        item.target === '_self' || item.target === '_blank'
          ? item.target
          : isExternal
            ? '_blank'
            : '_self';
      const iconType =
        item.iconType === 'none' ||
        item.iconType === 'antd' ||
        item.iconType === 'image'
          ? item.iconType
          : 'none';

      return projectTagLink({
        id: typeof item.id === 'string' ? item.id : '',
        name: typeof item.name === 'string' ? item.name : '',
        en_name: typeof item.en_name === 'string' ? item.en_name : '',
        url: item.url as string,
        isExternal,
        position,
        target,
        iconType,
        iconName: typeof item.iconName === 'string' ? item.iconName : '',
        iconUrl: typeof item.iconUrl === 'string' ? item.iconUrl : '',
        order: typeof item.order === 'number' ? item.order : index + 1,
        enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
      });
    })
    .sort((first, second) => first.order - second.order);

  return filteredLinks.length > 0 ? filteredLinks : cloneItems(fallback);
};

export const normalizeSiteData = (raw: unknown): SiteData => {
  const data = isRecord(raw) ? raw : {};

  return {
    categories: Array.isArray(data.categories)
      ? data.categories.map(item => projectCategory(item as Category))
      : [],
    searchEngines: Array.isArray(data.searchEngines)
      ? data.searchEngines.map(item =>
          projectSearchEngine(item as SearchEngine)
        )
      : [],
    backgrounds: normalizeBackgrounds(data.backgrounds),
    headerTagLinks: normalizeTagLinks(
      data.headerTagLinks,
      'header',
      DEFAULT_SITE_DATA.headerTagLinks
    ),
    footerTagLinks: normalizeTagLinks(
      data.footerTagLinks,
      'footer',
      DEFAULT_SITE_DATA.footerTagLinks
    ),
  };
};

export const parseSiteData = (raw: unknown): SiteData => {
  if (!isRecord(raw)) {
    throw new Error('备份数据格式无效：必须是对象');
  }

  const hasInvalidArrayField = siteDataKeys.some(
    key => raw[key] !== undefined && !Array.isArray(raw[key])
  );
  if (hasInvalidArrayField) {
    throw new Error('备份数据格式无效：站点数据字段必须是数组');
  }

  const hasOnlyValidItems = <T>(
    value: unknown,
    validator: (item: unknown) => item is T
  ): boolean =>
    value === undefined ||
    (Array.isArray(value) && value.every(item => validator(item)));

  if (
    !hasOnlyValidItems(raw.categories, isCategory) ||
    !hasOnlyValidItems(raw.searchEngines, isSearchEngine) ||
    !hasOnlyValidItems(raw.backgrounds, isBackgroundImage) ||
    !hasOnlyValidItems(raw.headerTagLinks, item => isTagLink(item, 'header')) ||
    !hasOnlyValidItems(raw.footerTagLinks, item => isTagLink(item, 'footer'))
  ) {
    throw new Error('备份数据格式无效：包含非法站点数据项');
  }

  return normalizeSiteData(raw);
};

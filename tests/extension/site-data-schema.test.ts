import { describe, expect, it } from 'vitest';

import defaultSiteData from '../../src/data/default-site-data.json';
import {
  DEFAULT_SITE_DATA,
  normalizeSiteData,
  parseSiteData,
} from '../../src/extension/site-data-schema';
import type { Category } from '../../src/types';

describe('站点数据规范', () => {
  it('接受默认站点数据快照', () => {
    expect(parseSiteData(defaultSiteData)).toEqual(
      normalizeSiteData(defaultSiteData)
    );
  });

  it('保留完整站点数据并返回新的数组引用', () => {
    const raw = {
      categories: [
        {
          name: '常用',
          en_name: 'Common',
          icon: 'linecons-star',
          web: [],
        },
      ],
      searchEngines: [
        { name: '百度', icon: 'baidu', url: 'https://www.baidu.com/s?wd=' },
      ],
      backgrounds: [{ name: '自定义背景', url: 'https://example.com/bg.jpg' }],
      headerTagLinks: [
        {
          id: 'home',
          name: '首页',
          en_name: 'Home',
          url: '/',
          isExternal: false,
          position: 'header',
          order: 2,
          enabled: true,
        },
      ],
      footerTagLinks: [
        {
          id: 'github',
          name: 'GitHub',
          en_name: 'GitHub',
          url: 'https://github.com',
          isExternal: true,
          position: 'footer',
          order: 1,
          enabled: true,
        },
      ],
    };

    const result = normalizeSiteData(raw);

    expect(result.categories).toEqual(raw.categories);
    expect(result.searchEngines).toEqual(raw.searchEngines);
    expect(result.backgrounds).toEqual([
      DEFAULT_SITE_DATA.backgrounds[0],
      ...raw.backgrounds,
    ]);
    expect(result.headerTagLinks[0]).toMatchObject({
      id: 'home',
      target: '_self',
      iconType: 'none',
      iconName: '',
      iconUrl: '',
    });
    expect(result.footerTagLinks[0]).toMatchObject({
      id: 'github',
      target: '_blank',
      iconType: 'none',
      iconName: '',
      iconUrl: '',
    });
    expect(result.categories).not.toBe(raw.categories);
    expect(result.searchEngines).not.toBe(raw.searchEngines);
    expect(result.backgrounds).not.toBe(raw.backgrounds);
    expect(result.headerTagLinks).not.toBe(raw.headerTagLinks);
    expect(result.footerTagLinks).not.toBe(raw.footerTagLinks);
  });

  it('为缺失字段补齐空数组和默认展示配置', () => {
    const result = normalizeSiteData({ categories: [] });

    expect(result.categories).toEqual([]);
    expect(result.searchEngines).toEqual([]);
    expect(result.backgrounds).toEqual(DEFAULT_SITE_DATA.backgrounds);
    expect(result.headerTagLinks).toEqual(DEFAULT_SITE_DATA.headerTagLinks);
    expect(result.footerTagLinks).toEqual(DEFAULT_SITE_DATA.footerTagLinks);
  });

  it('过滤非法标签链接并拒绝无效备份数据', () => {
    const result = normalizeSiteData({
      backgrounds: [{ name: '错误背景', url: 123 }],
      headerTagLinks: [
        {
          id: 'invalid',
          name: '无效',
          en_name: 'Invalid',
          url: '',
          isExternal: false,
          position: 'header',
          order: 1,
          enabled: true,
        },
        {
          id: 'later',
          name: '后面',
          en_name: 'Later',
          url: '/later',
          isExternal: false,
          position: 'header',
          order: 2,
          enabled: true,
        },
        {
          id: 'first',
          name: '前面',
          en_name: 'First',
          url: '/first',
          isExternal: false,
          position: 'header',
          order: 1,
          enabled: true,
        },
      ],
    });

    expect(result.headerTagLinks.map(item => item.id)).toEqual([
      'first',
      'later',
    ]);
    expect(result.backgrounds).toEqual(DEFAULT_SITE_DATA.backgrounds);
    expect(() => parseSiteData('错误输入')).toThrow('备份数据格式无效');
    expect(() => parseSiteData({ categories: '错误类型' })).toThrow(
      '备份数据格式无效'
    );
  });

  it('严格拒绝分类、网站和搜索引擎中的恶意或错误条目', () => {
    const invalidCases = [
      {
        categories: [
          { name: '分类', en_name: 'Category', icon: '', web: '不是数组' },
        ],
      },
      {
        categories: [
          {
            name: '分类',
            en_name: 'Category',
            icon: '',
            web: [
              {
                title: '恶意链接',
                url: 'javascript:alert(1)',
                logo: '',
                desc: '',
              },
            ],
          },
        ],
      },
      {
        categories: [
          {
            name: '父分类',
            en_name: 'Parent',
            icon: '',
            web: [],
            children: [{ name: '子分类', icon: '', web: [] }],
          },
        ],
      },
      {
        searchEngines: [
          { name: '错误搜索', icon: '', url: 'data:text/html,恶意内容' },
        ],
      },
      {
        headerTagLinks: [
          {
            id: 'bad',
            name: '恶意',
            en_name: 'Bad',
            url: 'javascript:alert(1)',
            isExternal: false,
            position: 'header',
            order: 1,
            enabled: true,
          },
        ],
      },
    ];

    invalidCases.forEach(data => {
      expect(() => parseSiteData(data)).toThrow('备份数据格式无效');
    });
  });

  it('允许内部标签链接使用相对路径，但外部链接必须使用 HTTP(S)', () => {
    expect(
      parseSiteData({
        headerTagLinks: [
          {
            id: 'about',
            name: '关于',
            en_name: 'About',
            url: '/about',
            isExternal: false,
            position: 'header',
            order: 1,
            enabled: true,
          },
        ],
      }).headerTagLinks[0]?.url
    ).toBe('/about');

    expect(() =>
      parseSiteData({
        footerTagLinks: [
          {
            id: 'bad-external',
            name: '错误',
            en_name: 'Bad',
            url: '/relative',
            isExternal: true,
            position: 'footer',
            order: 1,
            enabled: true,
          },
        ],
      })
    ).toThrow('备份数据格式无效');
  });

  it('深拷贝分类下的网站与子分类，避免修改结果污染默认快照', () => {
    const raw = {
      categories: [
        {
          name: '父分类',
          en_name: 'Parent',
          icon: '',
          web: [{ title: '原始网站', url: 'https://example.com' }],
          children: [
            { name: '原始子分类', en_name: 'Child', icon: '', web: [] },
          ],
        },
      ],
    };
    const normalizedRaw = normalizeSiteData(raw);
    normalizedRaw.categories[0]!.web![0]!.title = '已被修改';
    (
      normalizedRaw.categories[0] as Category & { children?: Category[] }
    ).children![0]!.name = '已被修改的子分类';

    expect(raw.categories[0]!.web[0]!.title).toBe('原始网站');
    expect(raw.categories[0]!.children[0]!.name).toBe('原始子分类');

    const first = normalizeSiteData(defaultSiteData);
    const firstCategory = first.categories[0]!;
    firstCategory.web![0]!.title = '已被修改';

    const second = normalizeSiteData(defaultSiteData);

    expect(second.categories[0]!.web![0]!.title).not.toBe('已被修改');
  });

  it('为缺失的网站描述补齐空字符串', () => {
    const result = parseSiteData({
      categories: [
        {
          name: '分类',
          en_name: 'Category',
          icon: '',
          web: [{ title: '网站', url: 'https://example.com', logo: '' }],
        },
      ],
    });

    expect(result.categories[0]?.web?.[0]?.desc).toBe('');
  });

  it('显式投影允许字段，不持久化未知的嵌套字段', () => {
    const result = parseSiteData({
      categories: [
        {
          name: '分类',
          en_name: 'Category',
          icon: '',
          unexpected: '分类未知字段',
          web: [
            {
              title: '网站',
              url: 'https://example.com',
              logo: '',
              desc: '',
              unexpected: '网站未知字段',
            },
          ],
          children: [
            {
              name: '子分类',
              en_name: 'Child',
              icon: '',
              unexpected: '子分类未知字段',
            },
          ],
        },
      ],
      searchEngines: [
        {
          name: '搜索',
          icon: '',
          url: 'https://example.com/search',
          unexpected: '搜索未知字段',
        },
      ],
      backgrounds: [
        {
          name: '背景',
          url: 'https://example.com/background.jpg',
          unexpected: '背景未知字段',
        },
      ],
      headerTagLinks: [
        {
          id: 'about',
          name: '关于',
          en_name: 'About',
          url: '/about',
          isExternal: false,
          position: 'header',
          order: 1,
          enabled: true,
          unexpected: '标签未知字段',
        },
      ],
    });

    expect(JSON.stringify(result)).not.toContain('未知字段');
    expect(result.categories[0]).toEqual({
      name: '分类',
      en_name: 'Category',
      icon: '',
      web: [
        {
          title: '网站',
          url: 'https://example.com',
          logo: '',
          desc: '',
        },
      ],
      children: [{ name: '子分类', en_name: 'Child', icon: '' }],
    });
  });
});

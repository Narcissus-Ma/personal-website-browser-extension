import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = process.cwd();
const sourceRoot = resolve(projectRoot, 'src');

const collectSourceFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const entryPath = resolve(directory, entry.name);

    if (entry.isDirectory()) {
      return collectSourceFiles(entryPath);
    }

    return /\.(ts|tsx)$/.test(entry.name) ? [entryPath] : [];
  });

const sourceFiles = collectSourceFiles(sourceRoot);
const forbiddenPatterns = [
  /\bAPI_BASE\b/,
  /\buseAuthStore\b/,
  /\bAuthModal\b/,
  /\bsaveToServer\b/,
  /\bloadFromServer\b/,
  /\bwindow\.localStorage\b/,
  /(?:fetch|axios\.[a-z]+)\s*\(\s*['"`]\/?api\//,
  /https?:\/\/localhost(?::\d+)?\/api(?:[/?#]|$)/i,
  /https?:\/\/(?:[a-z0-9-]+\.)*workers\.dev\/api(?:[/?#]|$)/i,
];

describe('扩展前端不依赖后端', () => {
  it('移除了鉴权与 API 专属模块', () => {
    expect(existsSync(resolve(sourceRoot, 'config/api-base.ts'))).toBe(false);
    expect(existsSync(resolve(sourceRoot, 'stores/auth-store.ts'))).toBe(false);
    expect(existsSync(resolve(sourceRoot, 'components/auth-modal'))).toBe(
      false
    );
  });

  it('源代码不保留后端鉴权、本地存储或旧的服务端保存接口', () => {
    sourceFiles.forEach(filePath => {
      const source = readFileSync(filePath, 'utf-8');
      const matchedPattern = forbiddenPatterns.find(pattern =>
        pattern.test(source)
      );

      expect(matchedPattern, filePath).toBeUndefined();
    });
  });

  it('识别项目后端的 localhost 与 Workers 绝对 API 地址', () => {
    const projectBackendUrls = [
      'http://localhost:3000/api/site-data',
      'https://localhost:3000/api/site-data',
      'http://site-data.workers.dev/api/site-data',
      'https://site-data.workers.dev/api/site-data',
    ];

    projectBackendUrls.forEach(url => {
      expect(
        forbiddenPatterns.some(pattern => pattern.test(url)),
        url
      ).toBe(true);
    });
  });

  it('不误判第三方图片 URL 中的 api 路径', () => {
    const thirdPartyImageUrl =
      'https://img1.tucang.cc/api/image/show/example-image';

    expect(
      forbiddenPatterns.some(pattern => pattern.test(thirdPartyImageUrl))
    ).toBe(false);
  });
});

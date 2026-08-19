import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = process.cwd();
const outputRoot = resolve(projectRoot, 'dist-extension');
const forbiddenBuildFiles = [
  'server.mjs',
  'cloudflare',
  '.env',
  '.env.local',
  '.env.production',
];
const forbiddenApiReferences = [
  'localhost:3000/api',
  'workers.dev/api',
  '/api/save',
];

const collectJavaScriptFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const entryPath = resolve(directory, entry.name);

    if (entry.isDirectory()) {
      return collectJavaScriptFiles(entryPath);
    }

    return entry.name.endsWith('.js') ? [entryPath] : [];
  });

describe('扩展构建产物', () => {
  it('生成可离线加载的新标签页扩展，且不携带后端文件或 API 地址', () => {
    execFileSync('pnpm', ['run', 'extension:build'], {
      cwd: projectRoot,
      stdio: 'pipe',
    });

    expect(existsSync(resolve(outputRoot, 'manifest.json'))).toBe(true);
    expect(existsSync(resolve(outputRoot, 'index.html'))).toBe(true);
    expect(existsSync(resolve(outputRoot, 'service-worker.js'))).toBe(true);

    const manifest = JSON.parse(
      readFileSync(resolve(outputRoot, 'manifest.json'), 'utf-8')
    ) as {
      background?: { service_worker?: string };
      chrome_url_overrides?: { newtab?: string };
    };

    expect(manifest.chrome_url_overrides?.newtab).toBe('index.html');
    expect(manifest.background?.service_worker).toBe('service-worker.js');

    forbiddenBuildFiles.forEach(filePath => {
      expect(existsSync(resolve(outputRoot, filePath)), filePath).toBe(false);
    });

    collectJavaScriptFiles(outputRoot).forEach(filePath => {
      const source = readFileSync(filePath, 'utf-8');

      forbiddenApiReferences.forEach(reference => {
        expect(source, relative(outputRoot, filePath)).not.toContain(reference);
      });
    });
  }, 15_000);
});

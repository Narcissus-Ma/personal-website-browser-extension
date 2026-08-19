import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface ExtensionManifest {
  background?: unknown;
  chrome_url_overrides?: {
    newtab?: string;
  };
  content_scripts?: unknown;
  content_security_policy?: unknown;
  host_permissions?: string[];
  icons?: Record<string, string>;
  manifest_version?: number;
  permissions?: string[];
}

const manifestPath = resolve(process.cwd(), 'public/manifest.json');

const expectedIcons = {
  '16': 'icons/icon-16.png',
  '48': 'icons/icon-48.png',
  '128': 'icons/icon-128.png',
};

const readPngDimensions = (
  iconPath: string
): { height: number; width: number } => {
  const png = readFileSync(iconPath);

  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
  };
};

describe('Chrome 扩展清单', () => {
  it('仅声明新标签页与 storage 权限', () => {
    const manifest: ExtensionManifest = JSON.parse(
      readFileSync(manifestPath, 'utf-8')
    );

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.chrome_url_overrides).toEqual({ newtab: 'index.html' });
    expect(manifest.permissions).toEqual(['storage']);
    expect(manifest.permissions).not.toContain('downloads');
    expect(manifest.icons).toEqual(expectedIcons);
    expect(manifest.background).toEqual({
      service_worker: 'service-worker.js',
      type: 'module',
    });
    expect(manifest).not.toHaveProperty('content_scripts');
    expect(manifest).not.toHaveProperty('content_security_policy');
    expect(manifest).not.toHaveProperty('host_permissions');
  });

  it('提供各尺寸对应的 PNG 图标文件', () => {
    const manifest: ExtensionManifest = JSON.parse(
      readFileSync(manifestPath, 'utf-8')
    );

    Object.entries(expectedIcons).forEach(([size, iconPath]) => {
      const resolvedIconPath = resolve(process.cwd(), 'public', iconPath);

      expect(existsSync(resolvedIconPath)).toBe(true);
      expect(readPngDimensions(resolvedIconPath)).toEqual({
        width: Number(size),
        height: Number(size),
      });
      expect(manifest.icons?.[size]).toBe(iconPath);
    });
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  createBackup,
  parseBackup,
  serializeBackup,
} from '../../src/extension/backup-codec';
import {
  BACKUP_FILE_MAX_SIZE,
  createBackupFilename,
  downloadBackup,
  readBackupFile,
} from '../../src/extension/backup-file';

const data = {
  categories: [],
  searchEngines: [],
  backgrounds: [{ name: '默认背景', url: null }],
  headerTagLinks: [],
  footerTagLinks: [],
};

const preferences = {
  language: 'en' as const,
  theme: 'light' as const,
  selectedHomeBackground: null,
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('版本化备份编解码', () => {
  it('创建带固定格式、版本和规范化数据的备份', () => {
    const backup = createBackup(
      { categories: [], headerTagLinks: [] },
      { language: 'invalid', theme: 'light', selectedHomeBackground: 'x' }
    );

    expect(backup).toMatchObject({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      data: {
        categories: [],
        searchEngines: [],
        headerTagLinks: [],
        footerTagLinks: expect.any(Array),
      },
      preferences: { language: 'zh', theme: 'light', selectedHomeBackground: null },
    });
    expect(new Date(backup.exportedAt).toISOString()).toBe(backup.exportedAt);
  });

  it('序列化为两空格缩进的 JSON，并可解析回规范化结果', () => {
    const text = serializeBackup(data, preferences);

    expect(text).toContain('\n  "format":');
    expect(parseBackup(text)).toMatchObject({ data, preferences });
  });

  it.each([
    ['错误 JSON', '{'],
    ['错误 format', JSON.stringify({ format: 'other', version: 1, exportedAt: new Date().toISOString(), data, preferences })],
    ['更高版本', JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION + 1, exportedAt: new Date().toISOString(), data, preferences })],
    ['非对象 data', JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data: [], preferences })],
    ['非对象 preferences', JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data, preferences: [] })],
  ])('拒绝%s', (_name, text) => {
    expect(() => parseBackup(text)).toThrow(/备份/);
  });

  it('拒绝未知旧版本与缺失 envelope 字段', () => {
    expect(() =>
      parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 0, exportedAt: new Date().toISOString(), data, preferences }))
    ).toThrow(/版本/);
    expect(() => parseBackup(JSON.stringify({}))).toThrow(/备份/);
  });

  it('拒绝包含未知顶层字段的备份 envelope', () => {
    expect(() =>
      parseBackup(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          exportedAt: '2026-08-18T00:00:00.000Z',
          data,
          preferences,
          unexpected: true,
        })
      )
    ).toThrow(/备份/);
  });

  it('拒绝不是合法 ISO 时间的 exportedAt', () => {
    expect(() =>
      parseBackup(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          exportedAt: '2026-08-18',
          data,
          preferences,
        })
      )
    ).toThrow(/导出时间/);
  });

  it('解析时为可兼容的缺失字段补齐 schema 默认值', () => {
    const result = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: '2026-08-18T00:00:00.000Z',
        data: { categories: [] },
        preferences: {},
      })
    );

    expect(result.data.searchEngines).toEqual([]);
    expect(result.data.backgrounds).toEqual([{ name: '默认背景', url: null }]);
    expect(result.preferences).toEqual({
      language: 'zh',
      theme: 'dark',
      selectedHomeBackground: null,
    });
  });
});

describe('备份文件适配', () => {
  it('生成日期化下载文件名', () => {
    expect(createBackupFilename(new Date('2026-08-18T12:00:00.000Z'))).toBe(
      'personal-website-backup-2026-08-18.json'
    );
  });

  it('使用 Blob、对象 URL 和临时链接下载，并在下一事件循环释放 URL', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:backup');
    const revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    downloadBackup('{"data":true}', 'personal-website-backup-2026-08-18.json');

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runOnlyPendingTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:backup');
  });

  it('点击下载异常时仍清理临时链接并安排释放 URL', () => {
    vi.useFakeTimers();
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:failed-backup'),
      revokeObjectURL,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('点击失败');
    });

    expect(() => downloadBackup('{}')).toThrow('点击失败');
    expect(document.body.querySelector('a[download]')).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runOnlyPendingTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:failed-backup');
  });

  it('读取合规 JSON 文件并拒绝类型或尺寸不合规的文件', async () => {
    const validFile = new File(['{"ok":true}'], 'backup.json', {
      type: 'application/json',
    });
    await expect(readBackupFile(validFile)).resolves.toBe('{"ok":true}');

    await expect(
      readBackupFile(new File(['{}'], 'backup.txt', { type: 'text/plain' }))
    ).rejects.toThrow(/JSON/);
    await expect(
      readBackupFile({ name: 'backup.json', type: 'application/json', size: BACKUP_FILE_MAX_SIZE + 1, text: async () => '{}' } as File)
    ).rejects.toThrow(/2 MB/);
  });
});

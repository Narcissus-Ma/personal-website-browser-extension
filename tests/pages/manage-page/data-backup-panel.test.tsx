// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { message } from 'antd';

const replaceAll = vi.hoisted(() => vi.fn());
const downloadBackup = vi.hoisted(() => vi.fn());
const readBackupFile = vi.hoisted(() => vi.fn((file: File) => file.text()));

vi.mock('../../../src/extension/extension-state-repository', () => ({
  ExtensionStateRepository: class {
    replaceAll = replaceAll;
  },
}));

vi.mock('../../../src/extension/backup-file', async importOriginal => ({
  ...(await importOriginal<
    typeof import('../../../src/extension/backup-file')
  >()),
  downloadBackup,
  readBackupFile,
}));

import DataBackupPanel from '../../../src/pages/manage-page/data-backup-panel';
import type { ExtensionPreferences } from '../../../src/extension/preferences-repository';
import type { SiteData } from '../../../src/types';

const data: SiteData = {
  categories: [
    {
      name: '开发',
      en_name: 'Development',
      icon: 'linecons-cog',
      web: [
        { title: '示例网站', url: 'https://example.com', logo: '', desc: '' },
      ],
    },
  ],
  searchEngines: [
    { name: 'Google', url: 'https://google.com?q={query}', icon: '' },
  ],
  backgrounds: [{ name: '默认背景', url: null }],
  headerTagLinks: [],
  footerTagLinks: [],
};

const preferences: ExtensionPreferences = {
  language: 'zh',
  theme: 'dark',
  selectedHomeBackground: null,
};

const createFile = (contents: unknown): File =>
  new File([JSON.stringify(contents)], 'backup.json', {
    type: 'application/json',
  });

const createBackupFile = (): File =>
  createBackupFileFor(data, { ...preferences, language: 'en', theme: 'light' });

const createBackupFileFor = (
  backupData: SiteData,
  backupPreferences: ExtensionPreferences
): File =>
  createFile({
    format: 'personal-website-backup',
    version: 1,
    exportedAt: '2026-08-18T00:00:00.000Z',
    data: backupData,
    preferences: backupPreferences,
  });

const createDeferred = <Value,>() => {
  let resolve: (value: Value) => void;
  const promise = new Promise<Value>(currentResolve => {
    resolve = currentResolve;
  });
  return { promise, resolve };
};

describe('数据备份面板', () => {
  const onImportSuccess = vi.fn();

  beforeEach(() => {
    readBackupFile.mockReset();
    replaceAll.mockReset();
    readBackupFile.mockImplementation((file: File) => file.text());
    replaceAll.mockResolvedValue({
      data,
      preferences: { ...preferences, language: 'en', theme: 'light' },
    });
  });

  afterEach(() => {
    cleanup();
    message.destroy();
    vi.clearAllMocks();
  });

  it('导出当前数据和偏好为 JSON 备份', async () => {
    const user = userEvent.setup();
    render(
      <DataBackupPanel
        data={data}
        preferences={preferences}
        onImportSuccess={onImportSuccess}
      />
    );

    await user.click(screen.getByRole('button', { name: '导出备份' }));

    expect(downloadBackup).toHaveBeenCalledOnce();
    expect(downloadBackup.mock.calls[0]?.[0]).toContain(
      'personal-website-backup'
    );
  });

  it('选择有效文件后仅显示只读摘要，不写入数据', async () => {
    render(
      <DataBackupPanel
        data={data}
        preferences={preferences}
        onImportSuccess={onImportSuccess}
      />
    );

    fireEvent.change(screen.getByLabelText('选择 JSON 备份文件'), {
      target: { files: [createBackupFile()] },
    });

    expect(await screen.findByText('备份摘要')).toBeTruthy();
    expect(screen.getByText('分类 1 个，网站 1 个')).toBeTruthy();
    expect(replaceAll).not.toHaveBeenCalled();
    expect(onImportSuccess).not.toHaveBeenCalled();
  });

  it('乱序读取时只展示最新选择的备份', async () => {
    const pendingA = createDeferred<string>();
    const pendingB = createDeferred<string>();
    const backupB = createBackupFileFor(
      { ...data, categories: [] },
      { ...preferences, language: 'zh', theme: 'dark' }
    );
    readBackupFile
      .mockImplementationOnce(() => pendingA.promise)
      .mockImplementationOnce(() => pendingB.promise);
    render(
      <DataBackupPanel
        data={data}
        preferences={preferences}
        onImportSuccess={onImportSuccess}
      />
    );
    const input = screen.getByLabelText(
      '选择 JSON 备份文件'
    ) as HTMLInputElement;

    fireEvent.change(input, { target: { files: [createBackupFile()] } });
    expect(input.value).toBe('');
    fireEvent.change(input, { target: { files: [backupB] } });
    pendingB.resolve(await backupB.text());

    expect(await screen.findByText('分类 0 个，网站 0 个')).toBeTruthy();
    pendingA.resolve(await createBackupFile().text());

    await waitFor(() =>
      expect(screen.getByText('分类 0 个，网站 0 个')).toBeTruthy()
    );
    expect(screen.queryByText('偏好：英文、浅色主题')).toBeNull();
  });

  it('取消确认时不写入数据', async () => {
    const user = userEvent.setup();
    render(
      <DataBackupPanel
        data={data}
        preferences={preferences}
        onImportSuccess={onImportSuccess}
      />
    );
    fireEvent.change(screen.getByLabelText('选择 JSON 备份文件'), {
      target: { files: [createBackupFile()] },
    });
    await screen.findByText('备份摘要');

    await user.click(
      screen.getByRole('button', { name: '导入并覆盖当前数据' })
    );
    expect(
      await screen.findByText('导入将覆盖当前全部导航和偏好设置')
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /取\s*消/ }));

    expect(replaceAll).not.toHaveBeenCalled();
    expect(onImportSuccess).not.toHaveBeenCalled();
  });

  it('确认后只批量替换一次并同步返回的规范化数据', async () => {
    const user = userEvent.setup();
    const importedPreferences = {
      ...preferences,
      language: 'en' as const,
      theme: 'light' as const,
    };
    replaceAll.mockResolvedValueOnce({
      data,
      preferences: importedPreferences,
    });
    render(
      <DataBackupPanel
        data={data}
        preferences={preferences}
        onImportSuccess={onImportSuccess}
      />
    );
    fireEvent.change(screen.getByLabelText('选择 JSON 备份文件'), {
      target: { files: [createBackupFile()] },
    });
    await screen.findByText('备份摘要');
    await user.click(
      screen.getByRole('button', { name: '导入并覆盖当前数据' })
    );
    await user.click(screen.getByRole('button', { name: '确认覆盖' }));

    await waitFor(() => expect(replaceAll).toHaveBeenCalledOnce());
    expect(replaceAll).toHaveBeenCalledWith(data, importedPreferences);
    expect(onImportSuccess).toHaveBeenCalledWith(data, importedPreferences);
    expect(await screen.findByText('备份导入成功')).toBeTruthy();
  });

  it('确认弹窗打开后冻结 A 备份，禁止替换为 B', async () => {
    const user = userEvent.setup();
    const backupA = createBackupFile();
    const importedPreferences = {
      ...preferences,
      language: 'en' as const,
      theme: 'light' as const,
    };
    replaceAll.mockResolvedValueOnce({
      data,
      preferences: importedPreferences,
    });
    render(
      <DataBackupPanel
        data={data}
        preferences={preferences}
        onImportSuccess={onImportSuccess}
      />
    );
    const input = screen.getByLabelText(
      '选择 JSON 备份文件'
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [backupA] } });
    await screen.findByText('备份摘要');
    await user.click(
      screen.getByRole('button', { name: '导入并覆盖当前数据' })
    );

    expect(input.disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: '确认覆盖' }));

    await waitFor(() => expect(replaceAll).toHaveBeenCalledOnce());
    expect(replaceAll).toHaveBeenCalledWith(data, importedPreferences);
  });

  it('拒绝无效备份且不显示导入摘要', async () => {
    render(
      <DataBackupPanel
        data={data}
        preferences={preferences}
        onImportSuccess={onImportSuccess}
      />
    );

    fireEvent.change(screen.getByLabelText('选择 JSON 备份文件'), {
      target: { files: [createFile({ invalid: true })] },
    });

    expect(
      await screen.findByText('备份文件格式无效：包含未知字段')
    ).toBeTruthy();
    expect(screen.queryByText('备份摘要')).toBeNull();
    expect(replaceAll).not.toHaveBeenCalled();
  });

  it('批量写入失败时不同步 Store，并显示错误', async () => {
    const user = userEvent.setup();
    replaceAll.mockRejectedValueOnce(new Error('写入失败'));
    render(
      <DataBackupPanel
        data={data}
        preferences={preferences}
        onImportSuccess={onImportSuccess}
      />
    );
    fireEvent.change(screen.getByLabelText('选择 JSON 备份文件'), {
      target: { files: [createBackupFile()] },
    });
    await screen.findByText('备份摘要');
    await user.click(
      screen.getByRole('button', { name: '导入并覆盖当前数据' })
    );
    await user.click(screen.getByRole('button', { name: '确认覆盖' }));

    expect(await screen.findByText('导入失败：写入失败')).toBeTruthy();
    expect(onImportSuccess).not.toHaveBeenCalled();
  });
});

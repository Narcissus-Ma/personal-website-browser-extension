import { PreferencesRepository } from './preferences-repository';
import { parseSiteData } from './site-data-schema';
import type { ExtensionPreferences } from './preferences-repository';
import type { SiteData } from '../types';

export const BACKUP_FORMAT = 'personal-website-backup';
export const BACKUP_VERSION = 1;

const backupEnvelopeKeys = new Set([
  'format',
  'version',
  'exportedAt',
  'data',
  'preferences',
]);

export interface BackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  data: SiteData;
  preferences: ExtensionPreferences;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizePreferences = (
  preferences: unknown,
  data: SiteData
): ExtensionPreferences => {
  const backgroundUrls = data.backgrounds.flatMap(background =>
    background.url ? [background.url] : []
  );
  return new PreferencesRepository().parse(preferences, backgroundUrls);
};

const parseExportedAt = (value: unknown): string => {
  if (typeof value !== 'string') {
    throw new Error('备份文件格式无效：缺少导出时间');
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString() !== value) {
    throw new Error('备份文件格式无效：导出时间无效');
  }
  return value;
};

export const createBackup = (
  data: unknown,
  preferences: unknown
): BackupEnvelope => {
  const normalizedData = parseSiteData(data);

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: normalizedData,
    preferences: normalizePreferences(preferences, normalizedData),
  };
};

export const serializeBackup = (data: unknown, preferences: unknown): string =>
  JSON.stringify(createBackup(data, preferences), null, 2);

export const parseBackup = (text: string): BackupEnvelope => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('备份文件不是有效的 JSON');
  }

  if (!isRecord(parsed)) {
    throw new Error('备份文件格式无效：根节点必须是对象');
  }
  if (Object.keys(parsed).some(key => !backupEnvelopeKeys.has(key))) {
    throw new Error('备份文件格式无效：包含未知字段');
  }
  if (parsed.format !== BACKUP_FORMAT) {
    throw new Error('备份文件格式无效：不支持的备份格式');
  }
  if (!Number.isInteger(parsed.version) || parsed.version !== BACKUP_VERSION) {
    throw new Error('备份文件版本不受支持');
  }
  if (!isRecord(parsed.data)) {
    throw new Error('备份文件格式无效：data 必须是对象');
  }
  if (!isRecord(parsed.preferences)) {
    throw new Error('备份文件格式无效：preferences 必须是对象');
  }

  const data = parseSiteData(parsed.data);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: parseExportedAt(parsed.exportedAt),
    data,
    preferences: normalizePreferences(parsed.preferences, data),
  };
};

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Button, Card, Modal, message } from 'antd';
import { parseBackup, serializeBackup } from '../../extension/backup-codec';
import { downloadBackup, readBackupFile } from '../../extension/backup-file';
import { ExtensionStateRepository } from '../../extension/extension-state-repository';
import type { BackupEnvelope } from '../../extension/backup-codec';
import type { ExtensionPreferences } from '../../extension/preferences-repository';
import type { SiteData } from '../../types';
import styles from './data-backup-panel.module.less';

interface DataBackupPanelProps {
  data: SiteData;
  preferences: ExtensionPreferences;
  onImportSuccess: (data: SiteData, preferences: ExtensionPreferences) => void;
}

const extensionStateRepository = new ExtensionStateRepository();

const getWebsiteCount = (data: SiteData): number =>
  data.categories.reduce(
    (total, category) => total + (category.web?.length ?? 0),
    0
  );

/**
 * 数据备份面板。
 *
 * 文件选择阶段只会解析和展示摘要；只有在用户确认覆盖后才写入扩展存储。
 */
const DataBackupPanel: React.FC<DataBackupPanelProps> = ({
  data,
  preferences,
  onImportSuccess,
}) => {
  const [parsedBackup, setParsedBackup] = useState<BackupEnvelope | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupEnvelope | null>(
    null
  );
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const readGenerationRef = useRef(0);

  const summary = useMemo(() => {
    if (!parsedBackup) return null;
    const { data: importedData, preferences: importedPreferences } =
      parsedBackup;
    return {
      categoryCount: importedData.categories.length,
      websiteCount: getWebsiteCount(importedData),
      searchEngineCount: importedData.searchEngines.length,
      backgroundCount: importedData.backgrounds.length,
      language: importedPreferences.language === 'en' ? '英文' : '中文',
      theme: importedPreferences.theme === 'light' ? '浅色' : '深色',
    };
  }, [parsedBackup]);

  const handleExport = useCallback(() => {
    downloadBackup(serializeBackup(data, preferences));
    message.success('备份已导出');
  }, [data, preferences]);

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      event.target.value = '';
      const readGeneration = readGenerationRef.current + 1;
      readGenerationRef.current = readGeneration;

      try {
        const text = await readBackupFile(file);
        if (readGeneration !== readGenerationRef.current) return;
        setParsedBackup(parseBackup(text));
      } catch (error) {
        if (readGeneration !== readGenerationRef.current) return;
        setParsedBackup(null);
        message.error(
          error instanceof Error ? error.message : '备份文件读取失败'
        );
      }
    },
    []
  );

  const handleOpenConfirm = useCallback(() => {
    if (!parsedBackup) return;
    setPendingBackup(parsedBackup);
    setIsConfirmOpen(true);
  }, [parsedBackup]);

  const handleCancelConfirm = useCallback(() => {
    if (isImporting) return;
    setPendingBackup(null);
    setIsConfirmOpen(false);
  }, [isImporting]);

  const handleConfirmImport = useCallback(async () => {
    if (!pendingBackup) return;

    setIsImporting(true);
    try {
      const imported = await extensionStateRepository.replaceAll(
        pendingBackup.data,
        pendingBackup.preferences
      );
      onImportSuccess(imported.data, imported.preferences);
      setParsedBackup(null);
      setPendingBackup(null);
      setIsConfirmOpen(false);
      message.success('备份导入成功');
    } catch (error) {
      message.error(
        `导入失败：${error instanceof Error ? error.message : '未知错误'}`
      );
    } finally {
      setIsImporting(false);
    }
  }, [onImportSuccess, pendingBackup]);

  return (
    <Card className={styles.card} title="数据备份">
      <div className={styles.panel}>
        <p className={styles.description}>
          导出当前导航与偏好设置，或导入 JSON 备份恢复全部数据。
        </p>
        <div className={styles.actions}>
          <Button type="primary" onClick={handleExport}>
            导出备份
          </Button>
          <div className={styles.fileField}>
            <label htmlFor="data-backup-file">选择 JSON 备份文件</label>
            <input
              accept="application/json,.json"
              disabled={isConfirmOpen || isImporting}
              id="data-backup-file"
              type="file"
              onChange={handleFileChange}
            />
          </div>
        </div>

        {summary && (
          <section aria-live="polite" className={styles.summary}>
            <h3>备份摘要</h3>
            <p>
              分类 {summary.categoryCount} 个，网站 {summary.websiteCount} 个
            </p>
            <p>
              搜索引擎 {summary.searchEngineCount} 个，背景{' '}
              {summary.backgroundCount} 个
            </p>
            <p>
              偏好：{summary.language}、{summary.theme}主题
            </p>
            <Button danger onClick={handleOpenConfirm}>
              导入并覆盖当前数据
            </Button>
          </section>
        )}
      </div>

      <Modal
        cancelText="取消"
        confirmLoading={isImporting}
        okText="确认覆盖"
        open={isConfirmOpen}
        title="导入将覆盖当前全部导航和偏好设置"
        onCancel={handleCancelConfirm}
        onOk={handleConfirmImport}
      >
        <p>此操作会替换当前全部导航数据和偏好设置，且无法撤销。是否继续？</p>
      </Modal>
    </Card>
  );
};

export default DataBackupPanel;

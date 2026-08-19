export const BACKUP_FILE_MAX_SIZE = 2 * 1024 * 1024;

export const createBackupFilename = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `personal-website-backup-${year}-${month}-${day}.json`;
};

export const downloadBackup = (
  text: string,
  filename: string = createBackupFilename()
): void => {
  const blob = new Blob([text], { type: 'application/json' });
  const objectUrl = URL.createObjectURL(blob);
  let link: HTMLAnchorElement | null = null;

  try {
    link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.append(link);
    link.click();
  } finally {
    link?.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
};

const isJsonFile = (file: File): boolean =>
  file.name.toLowerCase().endsWith('.json') ||
  file.type.toLowerCase() === 'application/json';

export const readBackupFile = async (file: File): Promise<string> => {
  if (!isJsonFile(file)) {
    throw new Error('请选择 JSON 备份文件');
  }
  if (file.size > BACKUP_FILE_MAX_SIZE) {
    throw new Error('备份文件不能超过 2 MB');
  }
  return file.text();
};

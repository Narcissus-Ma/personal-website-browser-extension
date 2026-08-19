import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sourcePath = resolve(
  process.cwd(),
  'src/pages/manage-page/tag-link-manage.tsx'
);
const source = readFileSync(sourcePath, 'utf-8');

describe('标签链接保存失败处理', () => {
  it('新增保存失败时不重置表单', () => {
    expect(source).toMatch(
      /if \(await persist\('标签链接已添加'\)\) \{\s+formMap\[position\]\.resetFields\(\);/
    );
  });

  it('编辑保存失败时保持编辑状态', () => {
    expect(source).toMatch(
      /if \(\s+await handleUpdateField\([\s\S]*?'标签链接已更新'\s*\)\s*\) \{\s+setEditingItemMap/
    );
  });
});

# Personal Website Browser Extension

一个独立运行的 Chromium Manifest V3 新标签页导航扩展。它使用 `chrome.storage.local` 保存导航数据和偏好设置，不依赖本地服务、Cloudflare Worker、远程 API 或管理密码。

## 构建与加载

前置环境：Node.js **20.19+ 或 22.12+**，以及 pnpm。

```bash
pnpm install
pnpm run extension:build
```

随后在 Chromium 浏览器扩展管理页开启开发者模式，加载 `dist-extension/` 目录。卸载扩展、清除扩展数据或更换浏览器配置文件可能导致数据丢失，请在管理页面定期导出 JSON 备份。

## 功能

- 分类展示常用网站与链接，支持中英文、主题和背景设置。
- 点击网站后自动记录到顶部的「最近打开」分类，并保存在当前扩展本地。
- 管理页面可维护分类、链接、搜索引擎、背景和标签链接。
- 数据保存在当前浏览器扩展的 `chrome.storage.local`。
- 支持版本化 JSON 导入、导出与确认覆盖恢复。

完整构建、开发重载、数据备份和限制说明见 [浏览器扩展指南](docs/browser-extension.md)。

## 开发

```bash
pnpm dev
pnpm run extension:watch
```

开发时扩展资源更新后，请在浏览器扩展管理页重新加载扩展。

## 许可证

本项目采用 [MIT License](LICENSE)。

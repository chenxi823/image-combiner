# Image Combiner

把一组图片整理成 PDF、CBZ 漫画或固定版式 EPUB。支持拖放图片、预览、手动调整页序和按文件名自然排序。

当前分支 `build-one` 包含源码、测试和打包配置。只想使用应用可直接下载 [Windows x64 免安装版](https://github.com/chenxi823/image-combiner/releases/latest)，或查看 [main 使用说明](https://github.com/chenxi823/image-combiner/tree/main)。

## 开发环境

使用 Windows x64、Node.js 24 和 npm 11 验证。首次安装会下载 Electron 运行时。

```powershell
npm ci
npm run dev
```

如果无法从默认地址下载 Electron，可先在当前 PowerShell 窗口设置 `$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'`，再重试。

## 测试与打包

```powershell
npm run typecheck
npm test
npm run package:win
```

`package:win` 会先编译主进程和界面，再将未签名的 Windows x64 便携版写入 `dist/`。只编译可运行 `npm run build`。

## 代码结构

- `src/main/` 负责窗口、文件选择、缩略图生成和三种格式的导出。
- `src/renderer/` 包含 React 界面与样式。
- `src/shared/` 包含共享类型、排序工具和测试。
- `assets/` 和 `public/assets/` 分别提供桌面程序与界面所需图标。

发布版使用本地页面和系统字体。导出的书籍会包含填写的标题和作者信息，EPUB 中还会保留原始图片文件名作为替代文本。分享作品前请检查这些信息。

# Image Combiner

把图片按顺序合成 PDF、CBZ 漫画或固定版式 EPUB。可以同时导出三种格式，图片处理在本机完成。

**[下载 Windows x64 免安装版（v0.1.0，约 69 MiB）](https://github.com/chenxi823/image-combiner/releases/download/v0.1.0/Image-Combiner-0.1.0-win-x64.exe)**

也可以点击 **Code → Download ZIP**。解压后双击 `Image-Combiner-0.1.0-win-x64.exe`，无需安装 Node.js 或其他依赖。启动时程序会先解压到临时目录，请稍候。

## 制作第一本书

1. 点击「选择图片」或拖入 JPG、PNG、WebP、GIF 文件。动图只取第一帧。
2. 拖动页面调整顺序，或点击「按文件名排序」，让第 2 页排在第 10 页前面。
3. 填写书名，选择输出目录。作者和封面可选。
4. 勾选需要的格式，点击「导出作品」。遇到同名文件时，程序会在新文件名后加上编号。

分享作品前请检查标题和作者。EPUB 会把图片原始文件名写入替代文本。

## 核对下载文件

此版本未进行代码签名。可在下载目录打开 PowerShell，运行以下命令，并将结果与 [SHA256SUMS.txt](./SHA256SUMS.txt) 对照。

```powershell
Get-FileHash .\Image-Combiner-0.1.0-win-x64.exe -Algorithm SHA256
```

[源码、测试与打包说明](https://github.com/chenxi823/image-combiner/tree/build-one) · [版本记录](https://github.com/chenxi823/image-combiner/releases)

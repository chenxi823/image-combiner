import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import sharp from 'sharp';
import type { ExportRequest, ExportResult } from '../shared/types';

const approvedOutputDirs = new Set<string>();
const approvedImagePaths = new Set<string>();
const approvedCoverPaths = new Set<string>();

function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

async function uniquePath(dir: string, base: string, ext: string): Promise<string> {
  let candidate = path.join(dir, `${base}${ext}`);
  let i = 2;
  while (fsSync.existsSync(candidate)) candidate = path.join(dir, `${base} (${i++})${ext}`);
  return candidate;
}

async function normalizedImage(filePath: string): Promise<Buffer> {
  return sharp(filePath, { animated: false }).rotate().png().toBuffer();
}

async function atomicWrite(filePath: string, data: Uint8Array | Buffer): Promise<void> {
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await fs.writeFile(tempPath, data);
    await fs.rename(tempPath, filePath);
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

async function previewImage(filePath: string): Promise<string> {
  if (!filePath || !fsSync.existsSync(filePath) || !/^\.(jpe?g|png|webp|gif)$/i.test(path.extname(filePath))) throw new Error('图片路径无效');
  const preview = await sharp(filePath, { animated: false }).rotate().resize({ width: 240, height: 240, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  approvedImagePaths.add(path.resolve(filePath));
  return `data:image/png;base64,${preview.toString('base64')}`;
}

async function writePdf(req: ExportRequest, output: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(req.title);
  if (req.author) pdf.setAuthor(req.author);
  for (const item of req.images) {
    const png = await normalizedImage(item.path);
    const image = await pdf.embedPng(png);
    const { width, height } = image.scale(1);
    const page = pdf.addPage([width, height]);
    page.drawImage(image, { x: 0, y: 0, width, height });
  }
  await atomicWrite(output, await pdf.save());
}

async function writeCbz(req: ExportRequest, output: string) {
  const zip = new JSZip();
  zip.file('ComicInfo.xml', `<?xml version="1.0" encoding="utf-8"?><ComicInfo><Title>${escapeXml(req.title)}</Title>${req.author ? `<Writer>${escapeXml(req.author)}</Writer>` : ''}<PageCount>${req.images.length}</PageCount><FrontCover>${req.coverPath ? 'true' : 'false'}</FrontCover></ComicInfo>`);
  for (let i = 0; i < req.images.length; i++) {
    const item = req.images[i];
    zip.file(`${String(i + 1).padStart(4, '0')}.png`, await normalizedImage(item.path));
  }
  await atomicWrite(output, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

async function writeEpub(req: ExportRequest, output: string) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.folder('META-INF')!.file('container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const oebps = zip.folder('OEBPS')!;
  const manifest: string[] = [];
  const spine: string[] = [];
  if (req.coverPath) {
    const coverName = 'cover.png';
    oebps.file(coverName, await normalizedImage(req.coverPath));
    manifest.push(`<item id="cover-image" href="${coverName}" media-type="image/png" properties="cover-image"/>`);
  }
  for (let i = 0; i < req.images.length; i++) {
    const id = `img${i + 1}`;
    const filename = `${id}.png`;
    oebps.file(filename, await normalizedImage(req.images[i].path));
    manifest.push(`<item id="${id}" href="${filename}" media-type="image/png"/>`);
    const pageName = `page${i + 1}.xhtml`;
    oebps.file(pageName, `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${escapeXml(req.title)}</title><meta name="viewport" content="width=device-width, height=device-height"/><link rel="stylesheet" href="style.css"/></head><body><img src="${filename}" alt="${escapeXml(req.images[i].name)}"/></body></html>`);
    manifest.push(`<item id="p${i + 1}" href="${pageName}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="p${i + 1}"/>`);
  }
  oebps.file('style.css', 'html,body{margin:0;padding:0;width:100%;height:100%;} body{text-align:center;} img{display:block;width:100%;height:100%;object-fit:contain;}');
  oebps.file('nav.xhtml', `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc" id="toc"><ol>${req.images.map((_, i) => `<li><a href="page${i + 1}.xhtml">${i + 1}</a></li>`).join('')}</ol></nav></body></html>`);
  manifest.push('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>');
  manifest.push('<item id="css" href="style.css" media-type="text/css"/>');
  oebps.file('content.opf', `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" prefix="rendition: http://www.idpf.org/vocab/rendition/#"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${Date.now()}</dc:identifier><dc:title>${escapeXml(req.title)}</dc:title>${req.author ? `<dc:creator>${escapeXml(req.author)}</dc:creator>` : ''}<meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">none</meta><meta property="rendition:orientation">auto</meta></metadata><manifest>${manifest.join('')}</manifest><spine page-progression-direction="ltr">${spine.join('')}</spine></package>`);
  await atomicWrite(output, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

async function exportBook(req: ExportRequest): Promise<ExportResult> {
  if (!req.title.trim()) throw new Error('书名不能为空');
  if (!req.images.length) throw new Error('请至少添加一张图片');
  const allowed = new Set(['pdf', 'cbz', 'epub']);
  if (!req.formats.length || req.formats.some((f) => !allowed.has(f))) throw new Error('导出格式无效');
  for (const item of req.images) {
    if (!item.path || !fsSync.existsSync(item.path) || !/^\.(jpe?g|png|webp|gif)$/i.test(path.extname(item.path))) throw new Error(`图片路径无效：${item.name}`);
  }
  if (req.coverPath && (!fsSync.existsSync(req.coverPath) || !/^\.(jpe?g|png|webp|gif)$/i.test(path.extname(req.coverPath)))) throw new Error('封面路径无效');
  await fs.mkdir(req.outputDir, { recursive: true });
  const files: string[] = [];
  const safeBase = req.title.trim().replace(/[\\/:*?"<>|]/g, '_');
  for (const format of req.formats) {
    const ext = format === 'pdf' ? '.pdf' : format === 'cbz' ? '.cbz' : '.epub';
    const target = await uniquePath(req.outputDir, safeBase, ext);
    if (format === 'pdf') await writePdf(req, target);
    else if (format === 'cbz') await writeCbz(req, target);
    else await writeEpub(req, target);
    files.push(target);
  }
  return { files };
}

function escapeXml(value: string): string { return value.replace(/[<>&'\"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!)); }

function createWindow() {
  const icon = path.join(__dirname, '../../assets/app-icon.png');
  const win = new BrowserWindow({ width: 1200, height: 820, minWidth: 900, minHeight: 650, icon, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const bundled = path.join(__dirname, '../../dist-renderer/index.html');
  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL).catch(() => win.loadFile(bundled));
  } else if (!app.isPackaged) {
    win.loadURL('http://127.0.0.1:5173').catch(() => win.loadFile(bundled));
  } else {
    win.loadFile(bundled);
  }
}

app.whenReady().then(() => {
  ipcMain.handle('choose-images', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }]
    });
    if (result.canceled) return [];
    return result.filePaths.map((filePath) => ({ path: filePath, name: path.basename(filePath) }));
  });
  ipcMain.handle('choose-output-dir', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled) return null;
    const selected = path.resolve(result.filePaths[0]);
    approvedOutputDirs.add(selected);
    return selected;
  });
  ipcMain.handle('choose-cover', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }] });
    if (result.canceled) return null;
    const selected = path.resolve(result.filePaths[0]);
    approvedCoverPaths.add(selected);
    return selected;
  });
  ipcMain.handle('preview-image', (_event, filePath: unknown) => previewImage(typeof filePath === 'string' ? filePath : ''));
  ipcMain.handle('export-book', (_event, req: ExportRequest) => {
    if (!req || typeof req.outputDir !== 'string' || !approvedOutputDirs.has(path.resolve(req.outputDir))) {
      throw new Error('请通过“选择输出目录”选择保存位置');
    }
    if (!req.images.every((item) => approvedImagePaths.has(path.resolve(item.path)))) {
      throw new Error('请通过文件选择器或拖放重新添加图片');
    }
    if (req.coverPath && !approvedCoverPaths.has(path.resolve(req.coverPath))) {
      throw new Error('请通过封面选择器重新选择封面');
    }
    return exportBook(req);
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

export { naturalCompare, uniquePath, exportBook };

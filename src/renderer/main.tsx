import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ExportFormat, ImageItem } from '../shared/types';
import './styles.css';

const naturalCompare = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

const idFor = (file: Pick<ImageItem, 'name' | 'path'>) => `${file.path}-${file.name}`;

const withPreview = async (item: ImageItem): Promise<ImageItem> => {
  try { return { ...item, preview: await window.imageCombiner.previewImage(item.path) }; }
  catch { return item; }
};

type StatusType = 'idle' | 'loading' | 'error' | 'success';

function DragHandle() {
  return (
    <span className="drag-handle" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <span key={i} className="drag-dot" />
      ))}
    </span>
  );
}

function App() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [coverPath, setCoverPath] = useState('');
  const [outputDir, setOutputDir] = useState('');
  const [formats, setFormats] = useState<ExportFormat[]>(['pdf']);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [statusType, setStatusType] = useState<StatusType>('idle');

  const setMsg = (msg: string, type: StatusType) => {
    setStatus(msg);
    setStatusType(type);
  };

  const addChosenFiles = async () => {
    const chosen = await window.imageCombiner.chooseImages();
    const prepared = await Promise.all(
      chosen.map(f => ({ ...f, id: idFor(f) })).map(withPreview)
    );
    setItems(prev => [
      ...prev,
      ...prepared.filter(f => !prev.some(e => e.id === f.id)),
    ]);
  };

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const added = await Promise.all(
      Array.from(files)
        .filter(f => /\.(jpe?g|png|webp|gif)$/i.test(f.name))
        .map(f => ({ name: f.name, path: window.imageCombiner.getPathForFile(f) }))
        .filter(f => f.path)
        .map(f => withPreview({ ...f, id: idFor(f) }))
    );
    setItems(prev => [...prev, ...added.filter(a => !prev.some(p => p.id === a.id))]);
  };

  const remove = (id: string) => setItems(prev => prev.filter(x => x.id !== id));

  const move = (from: number, to: number) =>
    setItems(prev => {
      const next = [...prev];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      return next;
    });

  const chooseDir = async () => {
    const d = await window.imageCombiner.chooseOutputDir();
    if (d) setOutputDir(d);
  };

  const chooseCover = async () => {
    const p = await window.imageCombiner.chooseCover();
    if (p) setCoverPath(p);
  };

  const toggleFormat = (f: ExportFormat) =>
    setFormats(prev =>
      prev.includes(f) ? prev.filter(x => x !== f) : [...prev, f]
    );

  const exportBook = async () => {
    if (!title.trim())   return setMsg('请填写书名', 'error');
    if (!outputDir)      return setMsg('请选择输出目录', 'error');
    if (!items.length)   return setMsg('请至少添加一张图片', 'error');
    if (!formats.length) return setMsg('请选择导出格式', 'error');
    setMsg('正在导出…', 'loading');
    try {
      const result = await window.imageCombiner.exportBook({
        title, author, coverPath, outputDir, formats, images: items,
      });
      const names = result.files.map(f => f.split(/[\\/]/).pop()).join('、');
      setMsg(`导出完成：${names}`, 'success');
    } catch (e) {
      setMsg(`导出失败：${e instanceof Error ? e.message : String(e)}`, 'error');
    }
  };

  const formatMeta: Record<ExportFormat, string> = {
    pdf:  '通用阅读 / 打印',
    cbz:  '漫画阅读器',
    epub: '固定版式电子书',
  };

  return (
    <div className="app-shell">
      <header>
        <div className="brand">
          <img className="brand-mark" src="./assets/app-icon.png" alt="" />
          <div className="brand-text">
            <h1>Image Combiner</h1>
            <p>Comic & Book Exporter</p>
          </div>
        </div>
        <div className="header-meta">
          <div>PDF · CBZ · EPUB</div>
          <div>v0.1.0</div>
        </div>
      </header>

      <main>
        {/* Drop zone */}
        <section className="panel">
          <p className="hero-title">把图片整理<br />成一本书</p>
          <p className="hero-sub">拖入页面，调整顺序，然后导出 PDF、CBZ 或固定版式 EPUB。</p>
          <div
            className="dropzone"
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); void addFiles(e.dataTransfer.files); }}
          >
            <button className="add-btn" onClick={addChosenFiles}>
              <span className="add-btn-icon">＋</span>
              选择图片
            </button>
            <p className="drop-hint">或将文件拖到此处<br />支持 JPG / PNG / WebP / GIF</p>
          </div>
        </section>

        {/* Page order */}
        <section className="panel">
          <div className="panel-row">
            <span className="panel-label">页面顺序</span>
            <button
              className="btn-ghost"
              onClick={() => setItems([...items].sort((a, b) => naturalCompare(a.name, b.name)))}
            >
              按文件名排序
            </button>
          </div>
          <div className="page-grid">
            {items.length === 0 ? (
              <div className="empty-state">// 还没有页面，先添加一些图片</div>
            ) : (
              items.map((item, idx) => (
                <div
                  key={item.id}
                  className="page-row"
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={e => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) move(dragIndex, idx);
                    setDragIndex(null);
                  }}
                >
                  <DragHandle />
                  {item.preview
                    ? <img className="page-thumb" src={item.preview} alt="" />
                    : <div className="thumb-placeholder" />
                  }
                  <div className="page-info">
                    <span className="page-num">{String(idx + 1).padStart(2, '0')}</span>
                    <span className="page-name">{item.name}</span>
                  </div>
                  <button
                    className="remove-btn"
                    aria-label={`移除 ${item.name}`}
                    onClick={() => remove(item.id)}
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Metadata */}
        <section className="panel">
          <span className="panel-label">书籍信息</span>
          <div className="form-grid">
            <div className="field">
              <span className="field-label required">书名</span>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="例如：夏日来信"
              />
            </div>
            <div className="field">
              <span className="field-label">作者</span>
              <input
                type="text"
                value={author}
                onChange={e => setAuthor(e.target.value)}
                placeholder="可选"
              />
            </div>
            <div className="field">
              <span className="field-label">封面（仅元数据）</span>
              <div className="field-row">
                <input type="text" value={coverPath} readOnly placeholder="可选" />
                <button className="btn-pick" onClick={chooseCover}>选择</button>
              </div>
            </div>
            <div className="field">
              <span className="field-label required">输出目录</span>
              <div className="field-row">
                <input type="text" value={outputDir} readOnly placeholder="请选择文件夹" />
                <button className="btn-pick" onClick={chooseDir}>选择</button>
              </div>
            </div>
          </div>
        </section>

        {/* Export */}
        <section className="panel">
          <span className="panel-label">导出格式</span>
          <div className="format-row">
            {(['pdf', 'cbz', 'epub'] as ExportFormat[]).map(f => (
              <label key={f} className={`format-card${formats.includes(f) ? ' active' : ''}`}>
                <input
                  type="checkbox"
                  checked={formats.includes(f)}
                  onChange={() => toggleFormat(f)}
                />
                <span className="format-name">{f.toUpperCase()}</span>
                <small className="format-desc">{formatMeta[f]}</small>
              </label>
            ))}
          </div>
          <button className="export-btn" onClick={exportBook}>导出作品</button>
          {status && (
            <div className={`status-msg${statusType !== 'idle' ? ` ${statusType}` : ''}`}>
              {status}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);

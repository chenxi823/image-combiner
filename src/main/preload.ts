import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { ExportRequest, ExportResult, ImageCombinerAPI } from '../shared/types';

const api: ImageCombinerAPI = {
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  chooseImages: () => ipcRenderer.invoke('choose-images'),
  chooseOutputDir: () => ipcRenderer.invoke('choose-output-dir'),
  chooseCover: () => ipcRenderer.invoke('choose-cover'),
  previewImage: (filePath: string) => ipcRenderer.invoke('preview-image', filePath),
  exportBook: (request: ExportRequest): Promise<ExportResult> => ipcRenderer.invoke('export-book', request)
};

contextBridge.exposeInMainWorld('imageCombiner', api);

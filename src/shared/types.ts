export type ExportFormat = 'pdf' | 'cbz' | 'epub';

export interface ImageItem {
  id: string;
  path: string;
  name: string;
  preview?: string;
}

export interface ExportRequest {
  title: string;
  author?: string;
  coverPath?: string;
  outputDir: string;
  formats: ExportFormat[];
  images: ImageItem[];
}

export interface ExportResult {
  files: string[];
}

export interface ImageCombinerAPI {
  getPathForFile: (file: File) => string;
  chooseImages: () => Promise<Array<Pick<ImageItem, 'path' | 'name'>>>;
  chooseOutputDir: () => Promise<string | null>;
  chooseCover: () => Promise<string | null>;
  previewImage: (filePath: string) => Promise<string>;
  exportBook: (request: ExportRequest) => Promise<ExportResult>;
}

declare global {
  interface Window {
    imageCombiner: ImageCombinerAPI;
  }
}

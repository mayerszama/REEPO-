import path from "path";
import fs from "fs/promises";
import { MediaFile } from "../types/plan.js";

export class FileDownloader {
  private downloadDir: string;
  private readonly LIMITS = {
    photo: 50 * 1024 * 1024,   // 50 MB
    video: 500 * 1024 * 1024,  // 500 MB
    audio: 100 * 1024 * 1024   // 100 MB
  };
  
  private readonly ALLOWED_MIMES = {
    photo: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    video: ['video/mp4', 'video/webm', 'video/quicktime'],
    audio: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/aac']
  };

  constructor(workDir: string) {
    this.downloadDir = path.join(workDir, "downloads");
  }

  async downloadFiles(files: MediaFile[]): Promise<MediaFile[]> {
    await fs.mkdir(this.downloadDir, { recursive: true });

    const results: MediaFile[] = [];

    for (const file of files) {
      if (this.isUrl(file.src)) {
        this.validateUrl(file.src);
        const downloaded = await this.downloadFile(file);
        results.push(downloaded);
      } else {
        results.push(file);
      }
    }

    return results;
  }

  private isUrl(src: string): boolean {
    return src.startsWith("http://") || src.startsWith("https://");
  }
  
  private validateUrl(url: string): void {
    // Только http/https
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      throw new Error(`Invalid URL protocol: ${url}. Only http/https allowed`);
    }
    
    // Проверка корректности URL
    try {
      new URL(url);
    } catch (e) {
      throw new Error(`Invalid URL format: ${url}`);
    }
  }

  private async downloadFile(file: MediaFile): Promise<MediaFile> {
    const ext = path.extname(new URL(file.src).pathname) || ".jpg";
    const filename = `${file.id}${ext}`;
    const localPath = path.join(this.downloadDir, filename);

    console.log(`📥 Загрузка файла: ${file.src}`);

    const response = await fetch(file.src, { method: 'HEAD' });
    if (!response.ok) {
      throw new Error(`Failed to access ${file.src}: ${response.status}`);
    }
    
    // Проверка Content-Type
    const contentType = response.headers.get('content-type');
    if (contentType) {
      const allowedTypes = this.ALLOWED_MIMES[file.type];
      if (!allowedTypes.some(type => contentType.includes(type))) {
        throw new Error(`Invalid MIME type for ${file.type}: ${contentType}. Allowed: ${allowedTypes.join(', ')}`);
      }
    }
    
    // Проверка размера
    const contentLength = response.headers.get('content-length');
    if (contentLength) {
      const size = parseInt(contentLength);
      const limit = this.LIMITS[file.type];
      if (size > limit) {
        throw new Error(`File too large: ${size} bytes. Max for ${file.type}: ${limit} bytes`);
      }
    }

    // Скачивание файла
    const fullResponse = await fetch(file.src);
    if (!fullResponse.ok) {
      throw new Error(`Failed to download ${file.src}: ${fullResponse.status}`);
    }

    const buffer = await fullResponse.arrayBuffer();
    await fs.writeFile(localPath, Buffer.from(buffer));

    console.log(`✅ Файл сохранен: ${localPath}`);

    return {
      ...file,
      src: localPath,
    };
  }

  async cleanup(): Promise<void> {
    try {
      await fs.rm(this.downloadDir, { recursive: true, force: true });
      console.log(`🧹 Очищена директория: ${this.downloadDir}`);
    } catch (e) {
      console.error(`Ошибка очистки: ${e}`);
    }
  }
}

import { runFFprobe, ffprobeJson } from "../utils/ffmpeg.js";
import fs from "fs/promises";
import path from "path";

export interface ValidationReport {
  hasVoice: boolean;
  hasMusic: boolean;
  hasSubtitlesBurned: boolean;
  hasTextOverlaysApplied: boolean;
  hasVideoOverlaysApplied: boolean;
  streamsSummary: {
    videoStreams: number;
    audioStreams: number;
    duration: number;
  };
}

export class PostRenderValidator {
  async validate(
    finalVideoPath: string,
    workDir: string,
    options: {
      expectTTS: boolean;
      expectMusic: boolean;
      expectSubtitles: boolean;
      expectTextOverlays: boolean;
      expectVideoOverlays: boolean;
    }
  ): Promise<ValidationReport> {
    console.log(`🔎 PostRenderValidator: начало валидации ${finalVideoPath}`);
    console.log(`📋 Опции валидации:`, options);
    
    const probe = await ffprobeJson(finalVideoPath);
    
    const videoStreams = probe?.streams?.filter((s: any) => s.codec_type === 'video').length || 0;
    const audioStreams = probe?.streams?.filter((s: any) => s.codec_type === 'audio').length || 0;
    const duration = Number(probe?.format?.duration) || 0;

    const hasVoice = options.expectTTS ? audioStreams > 0 : false;
    const hasMusic = options.expectMusic ? audioStreams > 0 : false;
    const hasSubtitlesBurned = options.expectSubtitles ? await this.checkFileExists(path.join(workDir, "subtitles.ass")) : false;
    const hasTextOverlaysApplied = options.expectTextOverlays ? await this.checkFileExists(path.join(workDir, "slides_with_overlays.mp4")) : false;
    const hasVideoOverlaysApplied = options.expectVideoOverlays ? await this.checkFileExists(path.join(workDir, "slides_with_overlays.mp4")) : false;

    const report = {
      hasVoice,
      hasMusic,
      hasSubtitlesBurned,
      hasTextOverlaysApplied,
      hasVideoOverlaysApplied,
      streamsSummary: {
        videoStreams,
        audioStreams,
        duration
      }
    };
    
    console.log(`✅ PostRenderValidator: валидация завершена успешно`);
    console.log(`📊 Стримы: видео=${videoStreams}, аудио=${audioStreams}, длительность=${duration}с`);
    
    return report;
  }

  private async checkFileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }
}

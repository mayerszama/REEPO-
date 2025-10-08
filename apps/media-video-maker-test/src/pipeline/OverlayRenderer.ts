import { OverlayItem } from "../types/plan.js";
import { runFFmpeg } from "../utils/ffmpeg.js";
import fs from "fs/promises";
import path from "path";

/**
 * Интерфейс для текстовых оверлеев
 */
export interface TextOverlay {
  type: "text";
  text: string;
  font?: string;
  size?: number;
  color?: string;
  background?: string;
  position?: "top" | "bottom" | "center" | "left" | "right";
  start: number;
  end: number;
  animation?: "fade_in" | "fade_out" | "slide_up" | "slide_down" | "slide_left" | "slide_right" | "zoom_in" | "zoom_out" | "typewriter" | "bounce" | "shake";
}

/**
 * Интерфейс для видео-оверлеев
 */
export interface VideoOverlay {
  type: "effect";
  file: string;
  blendMode?: "overlay" | "screen" | "multiply" | "softlight" | "hardlight" | "lighten" | "darken" | "add" | "subtract";
  start: number;
  end: number;
  opacity?: number;
  position?: "top" | "bottom" | "center" | "left" | "right";
  scale?: number;
  rotation?: number;
}

/**
 * Рендерер оверлеев для видео
 * Поддерживает текстовые и видео-оверлеи
 */
export class OverlayRenderer {
  private workDir: string;

  constructor(workDir: string) {
    this.workDir = workDir;
  }

  /**
   * Применяет все оверлеи к видео
   */
  async applyOverlays(
    inputPath: string, 
    outputPath: string, 
    textOverlays: TextOverlay[] = [], 
    videoOverlays: VideoOverlay[] = []
  ): Promise<string> {
    
    // Если оверлеев нет, просто копируем файл
    if (textOverlays.length === 0 && videoOverlays.length === 0) {
      const args = ["-y", "-i", inputPath, "-c", "copy", outputPath];
      await runFFmpeg(args, this.workDir);
      return outputPath;
    }

    console.log(`🎨 Применяем оверлеи: ${textOverlays.length} текстовых, ${videoOverlays.length} видео`);

    // Строим FFmpeg команду
    const args = ["-y"];
    args.push("-i", inputPath);
    const inputIndex = 0; // Первый input всегда индекс 0

    // Добавляем видео-оверлеи как дополнительные входы
    let videoInputIndex = inputIndex + 1;
    for (const overlay of videoOverlays) {
      args.push("-i", overlay.file);
      videoInputIndex++;
    }

    // Строим фильтры
    const filters: string[] = [];
    let currentLabel = `[${inputIndex}:v]`;

    // ПРАВИЛЬНЫЙ ПОРЯДОК: видео-оверлеи (blend) ПЕРЕД текстом
    // Применяем видео-оверлеи через blend
    for (let i = 0; i < videoOverlays.length; i++) {
      const overlay = videoOverlays[i];
      const overlayPrep = this.buildVideoFilter(overlay, i, inputIndex + 1 + i);
      if (overlayPrep) {
        filters.push(overlayPrep);
        
        // Применяем blend
        const blendMode = overlay.blendMode || "overlay";
        const blendModeMap: Record<string, string> = {
          "overlay": "overlay",
          "screen": "screen",
          "multiply": "multiply",
          "softlight": "softlight",
          "hardlight": "hardlight",
          "lighten": "lighten",
          "darken": "darken",
          "add": "addition",
          "subtract": "subtract"
        };
        const ffmpegBlendMode = blendModeMap[blendMode] || "overlay";
        
        const newLabel = `[v${i}]`;
        filters.push(`${currentLabel}[ov${i}]blend=all_mode=${ffmpegBlendMode}:shortest=1${newLabel}`);
        currentLabel = newLabel;
      }
    }

    // Применяем текстовые оверлеи поверх видео-оверлеев
    for (let i = 0; i < textOverlays.length; i++) {
      const overlay = textOverlays[i];
      const textFilter = this.buildTextFilter(overlay, i);
      if (textFilter) {
        const newLabel = `[text${i}]`;
        filters.push(`${currentLabel}${textFilter}${newLabel}`);
        currentLabel = newLabel;
      }
    }

    // Добавляем фильтры
    if (filters.length > 0) {
      args.push("-filter_complex", filters.join(","));
      args.push("-map", currentLabel);
    } else {
      args.push("-map", `${inputIndex}:v`);
    }

    // Добавляем аудио
    args.push("-map", `${inputIndex}:a?`);
    args.push("-c:a", "copy");
    args.push("-c:v", "libx264");
    args.push("-pix_fmt", "yuv420p");
    args.push(outputPath);

    console.log(`🔴 FFMPEG OVERLAYS CMD: ${args.join(" ")}`);
    
    await runFFmpeg(args, this.workDir);
    return outputPath;
  }

  /**
   * Строит FFmpeg фильтр для текстового оверлея
   */
  private buildTextFilter(overlay: TextOverlay, index: number): string | null {
    const { text, font = "Arial", size = 24, color = "#FFFFFF", background, position = "center", start, end, animation } = overlay;

    // Экранируем текст
    const escapedText = text.replace(/:/g, "\\:").replace(/'/g, "\\'");

    // Позиционирование
    let x = "(w-text_w)/2";
    let y = "(h-text_h)/2";
    
    switch (position) {
      case "top":
        y = "50";
        break;
      case "bottom":
        y = "h-text_h-50";
        break;
      case "left":
        x = "50";
        break;
      case "right":
        x = "w-text_w-50";
        break;
    }

    // Анимация
    let animationFilter = "";
    if (animation) {
      animationFilter = this.buildAnimationFilter(animation, start, end);
    }

    // Фон
    let backgroundFilter = "";
    if (background && background !== "transparent") {
      backgroundFilter = `:box=1:boxcolor=${background}@0.8:boxborderw=10`;
    }

    // Временные рамки - убрал из-за проблем с индексами
    // Применяем drawtext всегда, временной контроль через enable в filter_complex
    const timeFilter = start > 0 || end < 999999 ? `:enable='between(t,${start},${end})'` : '';

    const filter = `drawtext=text='${escapedText}':fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:fontsize=${size}:fontcolor=${color}:x=${x}:y=${y}${backgroundFilter}${animationFilter}${timeFilter}`;
    
    console.log(`📝 Текстовый оверлей: "${text}", ${position}, ${start}s-${end}s`);
    return filter;
  }

  /**
   * Строит фильтр анимации для текста
   */
  private buildAnimationFilter(animation: string, start: number, end: number): string {
    const duration = end - start;
    
    switch (animation) {
      case "fade_in":
        return `:alpha='if(between(t,${start},${start + 1}),(t-${start}),1)'`;
      case "fade_out":
        return `:alpha='if(between(t,${end - 1},${end}),1-(t-${end + 1}),1)'`;
      case "slide_up":
        return `:y='if(between(t,${start},${end}),h-(h-50)*((t-${start})/${duration}),${end})'`;
      case "slide_down":
        return `:y='if(between(t,${start},${end}),50+(h-50)*((t-${start})/${duration}),50)'`;
      case "zoom_in":
        return `:fontsize='if(between(t,${start},${end}),12+12*((t-${start})/${duration}),24)'`;
      case "zoom_out":
        return `:fontsize='if(between(t,${start},${end}),24-12*((t-${start})/${duration}),12)'`;
      default:
        return "";
    }
  }

  /**
   * Строит FFmpeg фильтр для видео-оверлея (blend mode)
   */
  private buildVideoFilter(overlay: VideoOverlay, index: number, inputIndex: number): string | null {
    const { blendMode = "overlay", start, end } = overlay;
    
    // Для blend нужно построить правильную цепочку:
    // [base][overlay]blend=all_mode=X:shortest=1
    // Временной контроль через trim на оверлее
    
    // Подготавливаем оверлей: обрезаем по времени
    const overlayPrep = `[${inputIndex}:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS[ov${index}]`;
    
    console.log(`🎥 Видео-оверлей (blend): ${blendMode}, ${start}s-${end}s, input=${inputIndex}`);
    return overlayPrep;
  }

  /**
   * Создает ASS файл для сложных текстовых анимаций
   */
  async createASSOverlay(overlays: TextOverlay[], outputPath: string): Promise<string> {
    const assContent = this.buildASSContent(overlays);
    await fs.writeFile(outputPath, assContent, "utf8");
    console.log(`📄 Создан ASS файл: ${outputPath}`);
    return outputPath;
  }

  /**
   * Строит содержимое ASS файла
   */
  private buildASSContent(overlays: TextOverlay[]): string {
    let content = `[Script Info]
Title: Generated Subtitles
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,24,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,2,2,10,10,10,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

    for (const overlay of overlays) {
      const startTime = this.formatASSTime(overlay.start);
      const endTime = this.formatASSTime(overlay.end);
      
      let text = overlay.text;
      
      // Добавляем анимацию
      if (overlay.animation) {
        text = this.addASSAnimation(text, overlay.animation);
      }
      
      content += `Dialogue: 0,${startTime},${endTime},Default,,0,0,0,,${text}\n`;
    }

    return content;
  }

  /**
   * Форматирует время для ASS
   */
  private formatASSTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toFixed(2).padStart(5, '0')}`;
  }

  /**
   * Добавляет ASS анимацию к тексту
   */
  private addASSAnimation(text: string, animation: string): string {
    switch (animation) {
      case "fade_in":
        return `{\\fad(1000,0)}${text}`;
      case "fade_out":
        return `{\\fad(0,1000)}${text}`;
      case "slide_up":
        return `{\\move(0,100,0,0)}${text}`;
      case "slide_down":
        return `{\\move(0,0,0,100)}${text}`;
      case "zoom_in":
        return `{\\fscx100\\fscy100\\fscx200\\fscy200}${text}`;
      case "zoom_out":
        return `{\\fscx200\\fscy200\\fscx100\\fscy100}${text}`;
      case "typewriter":
        return `{\\k100}${text}`;
      case "bounce":
        return `{\\bounce}${text}`;
      case "shake":
        return `{\\shake(5)}${text}`;
      default:
        return text;
    }
  }
}

/**
 * Утилиты для работы с оверлеями
 */
export class OverlayUtils {
  /**
   * Валидирует оверлеи и исправляет ошибки
   */
  static validateOverlays(textOverlays: TextOverlay[], videoOverlays: VideoOverlay[]): { textOverlays: TextOverlay[], videoOverlays: VideoOverlay[] } {
    const validTextOverlays = textOverlays.map(overlay => ({
      ...overlay,
      start: Math.max(0, overlay.start),
      end: Math.max(overlay.start + 0.1, overlay.end),
      size: Math.max(12, Math.min(72, overlay.size || 24))
    }));

    const validVideoOverlays = videoOverlays.map(overlay => ({
      ...overlay,
      start: Math.max(0, overlay.start),
      end: Math.max(overlay.start + 0.1, overlay.end),
      opacity: Math.max(0, Math.min(1, overlay.opacity || 1)),
      scale: Math.max(0.1, Math.min(3, overlay.scale || 1))
    }));

    return { textOverlays: validTextOverlays, videoOverlays: validVideoOverlays };
  }

  /**
   * Оптимизирует оверлеи для лучшей производительности
   */
  static optimizeOverlays(textOverlays: TextOverlay[], videoOverlays: VideoOverlay[]): { textOverlays: TextOverlay[], videoOverlays: VideoOverlay[] } {
    // Сортируем по времени начала
    const sortedTextOverlays = textOverlays.sort((a, b) => a.start - b.start);
    const sortedVideoOverlays = videoOverlays.sort((a, b) => a.start - b.start);

    return { textOverlays: sortedTextOverlays, videoOverlays: sortedVideoOverlays };
  }
}

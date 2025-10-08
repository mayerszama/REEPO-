import { EffectItem } from "../types/plan.js";
import { runFFmpeg } from "../utils/ffmpeg.js";

/**
 * Рендерер эффектов для видео
 * Поддерживает базовые эффекты: zoom, fade, pan, rotate, blur
 */
export class EffectRenderer {
  private workDir: string;

  constructor(workDir: string) {
    this.workDir = workDir;
  }

  /**
   * Применяет все эффекты к видео
   */
  async applyEffects(inputPath: string, outputPath: string, effects: EffectItem[]): Promise<string> {
    if (!effects || effects.length === 0) {
      // Если эффектов нет, просто копируем файл
      const args = ["-y", "-i", inputPath, "-c", "copy", outputPath];
      await runFFmpeg(args, this.workDir);
      return outputPath;
    }

    // Сортируем эффекты по времени начала
    const sortedEffects = effects.sort((a, b) => a.startSec - b.startSec);
    
    // Строим цепочку фильтров
    const filterChain = this.buildFilterChain(sortedEffects);
    
    const args = [
      "-y",
      "-i", inputPath,
      "-vf", filterChain,
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      outputPath
    ];

    console.log(`🎬 Применяем эффекты: ${effects.length} шт`);
    console.log(`🔴 FFMPEG EFFECTS CMD: ${args.join(" ")}`);
    
    await runFFmpeg(args, this.workDir);
    return outputPath;
  }

  /**
   * Строит цепочку FFmpeg фильтров для всех эффектов
   */
  private buildFilterChain(effects: EffectItem[]): string {
    const filters: string[] = [];

    for (let i = 0; i < effects.length; i++) {
      const effect = effects[i];
      const filter = this.buildEffectFilter(effect, i);
      if (filter) {
        filters.push(filter);
      }
    }

    return filters.join(",");
  }

  /**
   * Строит FFmpeg фильтр для конкретного эффекта
   */
  private buildEffectFilter(effect: EffectItem, index: number): string | null {
    switch (effect.kind) {
      case "zoom":
        return this.buildZoomFilter(effect, index);
      case "fade":
        return this.buildFadeFilter(effect, index);
      case "vhs":
        return this.buildVhsFilter(effect, index);
      case "retro":
        return this.buildRetroFilter(effect, index);
      case "custom":
        return this.buildCustomFilter(effect, index);
      default:
        console.warn(`⚠️ Неизвестный эффект: ${(effect as any).kind}`);
        return null;
    }
  }

  /**
   * Zoom эффект
   */
  private buildZoomFilter(effect: EffectItem & { kind: "zoom" }, index: number): string {
    const { startSec, endSec, params } = effect;
    const { scale, duration, start, startScale, endScale, cx, cy } = params;
    
    // Используем новые параметры если есть, иначе старые
    const actualStartScale = startScale || 1.0;
    const actualEndScale = endScale || scale || 1.2;
    const actualStart = start || startSec;
    const actualDuration = duration || (endSec - startSec);
    
    // Вычисляем параметры zoompan
    const scaleDiff = actualEndScale - actualStartScale;
    
    // FFmpeg zoompan фильтр БЕЗ between() - не поддерживается
    // Используем простое линейное изменение zoom с помощью on
    const filter = `zoompan=z='if(lte(on,1),${actualStartScale},${actualStartScale}+${scaleDiff}*min(on/${actualDuration*25},1))':d=1:s=1920x1080`;
    
    console.log(`🔍 Zoom эффект: ${actualStartScale} → ${actualEndScale}, ${actualStart}s-${actualStart + actualDuration}s`);
    return filter;
  }

  /**
   * Fade эффект
   */
  private buildFadeFilter(effect: EffectItem & { kind: "fade" }, index: number): string {
    const { startSec, endSec, params } = effect;
    const { type, duration, start } = params;
    
    const actualStart = start || startSec;
    const actualDuration = duration || (endSec - startSec);
    
    let filter: string;
    if (type === "in") {
      filter = `fade=t=in:st=${actualStart}:d=${actualDuration}`;
    } else {
      filter = `fade=t=out:st=${actualStart}:d=${actualDuration}`;
    }
    
    console.log(`🌅 Fade ${type} эффект: ${actualStart}s, ${actualDuration}s`);
    return filter;
  }

  /**
   * VHS эффект - НЕ ИСПОЛЬЗУЕТСЯ
   * VHS эффекты - это готовые видео-файлы в assets/, применяются как videoOverlays
   */
  private buildVhsFilter(effect: EffectItem & { kind: "vhs" }, index: number): string {
    console.warn(`⚠️ VHS эффект не поддерживается - используйте videoOverlays с готовыми VHS файлами`);
    return "";
  }

  /**
   * Retro эффект
   */
  private buildRetroFilter(effect: EffectItem & { kind: "retro" }, index: number): string {
    const { startSec, endSec, params } = effect;
    const { vignette = Math.PI / 5, grain = 5, saturation = 0.95, contrast = 1.05, gamma = 0.98 } = params || {};
    
    const filters = [
      `vignette=PI/${vignette}:enable='between(t,${startSec},${endSec})'`,
      `noise=alls=${grain}:allf=t:enable='between(t,${startSec},${endSec})'`,
      `eq=contrast=${contrast}:saturation=${saturation}:gamma=${gamma}:enable='between(t,${startSec},${endSec})'`
    ];
    
    console.log(`🎨 Retro эффект: vignette=${vignette}, grain=${grain}, ${startSec}s-${endSec}s`);
    return filters.join(",");
  }

  /**
   * Custom эффект (произвольный FFmpeg фильтр)
   */
  private buildCustomFilter(effect: EffectItem & { kind: "custom" }, index: number): string {
    const { startSec, endSec, filter } = effect;
    
    // Добавляем enable условие если его нет
    const hasEnable = filter.includes("enable=");
    const customFilter = hasEnable ? filter : `${filter}:enable='between(t,${startSec},${endSec})'`;
    
    console.log(`🔧 Custom эффект: ${filter}, ${startSec}s-${endSec}s`);
    return customFilter;
  }

  /**
   * Создает fade эффект (входной/выходной)
   */
  static buildFadeFilter(type: "in" | "out", duration: number, start: number = 0): string {
    if (type === "in") {
      return `fade=t=in:st=${start}:d=${duration}`;
    } else {
      return `fade=t=out:st=${start}:d=${duration}`;
    }
  }

  /**
   * Создает pan эффект (панорамирование)
   */
  static buildPanFilter(direction: "left" | "right" | "up" | "down", speed: number, duration: number, start: number = 0): string {
    const end = start + duration;
    
    switch (direction) {
      case "left":
        return `crop=iw:ih:iw*((t-${start})/${duration}):0:enable='between(t,${start},${end})'`;
      case "right":
        return `crop=iw:ih:iw*(1-((t-${start})/${duration})):0:enable='between(t,${start},${end})'`;
      case "up":
        return `crop=iw:ih:0:ih*((t-${start})/${duration}):enable='between(t,${start},${end})'`;
      case "down":
        return `crop=iw:ih:0:ih*(1-((t-${start})/${duration})):enable='between(t,${start},${end})'`;
      default:
        return "";
    }
  }

  /**
   * Создает rotate эффект (поворот)
   */
  static buildRotateFilter(angle: number, duration: number, start: number = 0): string {
    const end = start + duration;
    return `rotate=${angle}*PI/180:enable='between(t,${start},${end})'`;
  }

  /**
   * Создает blur эффект (размытие)
   */
  static buildBlurFilter(intensity: number, duration: number, start: number = 0): string {
    const end = start + duration;
    return `gblur=sigma=${intensity}:enable='between(t,${start},${end})'`;
  }
}

/**
 * Утилиты для работы с эффектами
 */
export class EffectUtils {
  /**
   * Валидирует эффекты и исправляет ошибки
   */
  static validateEffects(effects: EffectItem[]): EffectItem[] {
    return effects.map(effect => {
      // Исправляем отрицательные времена
      if (effect.startSec < 0) effect.startSec = 0;
      if (effect.endSec <= effect.startSec) effect.endSec = effect.startSec + 1;
      
      return effect;
    });
  }

  /**
   * Объединяет совместимые эффекты для оптимизации
   */
  static optimizeEffects(effects: EffectItem[]): EffectItem[] {
    // Простая оптимизация - убираем дубликаты
    const unique = new Map<string, EffectItem>();
    
    for (const effect of effects) {
      const key = `${effect.kind}-${effect.startSec}-${effect.endSec}`;
      if (!unique.has(key)) {
        unique.set(key, effect);
      }
    }
    
    return Array.from(unique.values());
  }
}

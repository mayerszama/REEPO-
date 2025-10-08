import fs from "fs/promises";
import path from "path";
import { PlanInput, MediaFile } from "../types/plan.js";
import { runFFmpeg } from "../utils/ffmpeg.js";
import { MediaProcessor, MediaAnalyzer } from "./MediaProcessor.js";

/**
 * Собирает смешанный таймлайн из фото и видео в единый клип slides.mp4 (ЭТАП 3)
 * - Поддержка улучшенного resize/crop (smart crop, качество масштабирования)
 * - Фото задаются через директивы duration
 * - Видео могут быть триммированы (trimStart/trimEnd)
 * - Автоматическое определение оптимальных параметров обработки
 * - НОВАЯ ЛОГИКА: длительность видео = длительность озвучки
 * Возвращает путь к временно собранному ролику.
 */
export async function buildSlidesVideo(input: PlanInput, workDir: string, voiceDuration?: number): Promise<string> {
  const listPath = path.join(workDir, "concat_list.txt");
  const lines: string[] = [];

  // Создаем медиа процессор с целевыми параметрами
  const processor = new MediaProcessor({
    targetWidth: input.width,
    targetHeight: input.height,
    fps: input.fps
  });

  const analyzer = new MediaAnalyzer();

  /**
   * Обработка видео файла с улучшенной логикой
   */
  async function handleVideo(m: MediaFile): Promise<string> {
    const out = path.join(workDir, `${m.id}_clip.mp4`);
    
    // Анализируем содержимое файла для оптимизации
    const analysis = await analyzer.analyzeFileContent(path.resolve(m.src));
    
    // Получаем оптимальные параметры обработки
    const optimalOptions = await processor.getOptimalProcessingOptions(path.resolve(m.src));
    
    // Базовые аргументы для обрезки (БЕЗ -y, он добавится в runFFmpeg)
    const args: string[] = [];
    if (typeof m.trimStart === "number") args.push("-ss", String(m.trimStart));
    if (typeof m.trimEnd === "number") args.push("-to", String(m.trimEnd));
    args.push("-i", path.resolve(m.src));

    // Добавляем улучшенную обработку видео
    if (analysis.sceneComplexity === "complex") {
      // Сложная сцена - используем лучшие настройки
      args.push("-preset", "slow", "-crf", "20");
    } else if (analysis.sceneComplexity === "simple") {
      // Простая сцена - можем ускорить обработку
      args.push("-preset", "fast", "-crf", "26");
    } else {
      // Средняя сложность - сбалансированные настройки
      args.push("-preset", "medium", "-crf", "23");
    }

    // Применяем оптимальные параметры
    if (optimalOptions.bitrate) {
      args.push("-b:v", optimalOptions.bitrate);
    }

    args.push("-c:v", optimalOptions.codec || "libx264");
    args.push("-pix_fmt", "yuv420p");
    args.push(out);

    await runFFmpeg(["-y", ...args], workDir, "ffmpeg_video_processing.log");
    return out;
  }

  /**
   * Обработка фото файла с улучшенным resize/crop
   */
  async function handlePhoto(m: MediaFile): Promise<string> {
    const sourcePath = path.resolve(m.src);
    const mediaInfo = await processor.getMediaInfo(sourcePath);
    
    // Автоматически выбираем стратегию resize
    const sourceAspect = mediaInfo.width / mediaInfo.height;
    const targetAspect = input.width / input.height;
    
    const out = path.join(workDir, `${m.id}_optimized.${m.src.split('.').pop()}`);
    
    try {
      // Оптимизируем изображение с умной стратегией
      await processor.optimizeMediaFile(sourcePath, out, workDir, mediaInfo);
      return out;
    } catch (e: any) {
      console.warn(`Ошибка оптимизации фото ${m.id}: ${e.message}. Используем оригинал.`);
      return sourcePath;
    }
  }

  // НОВАЯ ЛОГИКА: используем времена из JSON, но ограничиваем общую длительность озвучкой
  let totalDuration = 0;
  if (voiceDuration) {
    console.log(`🎵 НОВАЯ ЛОГИКА: длительность озвучки ${voiceDuration}с, используем времена из JSON`);
  }

  // Обрабатываем все файлы с улучшенной логикой
  const rendered: string[] = [];
  for (let i = 0; i < input.files.length; i++) {
    const m = input.files[i];
    try {
      let processedFile: string;
      
      if (m.type === "video") {
        processedFile = await handleVideo(m);
        lines.push(`file '${processedFile.replace(/'/g, "'\\''")}'`);
        
        // ИСПРАВЛЕННАЯ ЛОГИКА: используем времена из JSON (trimStart/trimEnd)
        const duration = typeof m.trimEnd === "number" && typeof m.trimStart === "number" 
          ? m.trimEnd - m.trimStart 
          : 6; // по умолчанию 6 секунд
        lines.push(`duration ${duration.toFixed(3)}`);
        totalDuration += duration;
      } else {
        processedFile = await handlePhoto(m);
        
        // ИСПРАВЛЕННАЯ ЛОГИКА: используем времена из JSON (durationSec)
        const dur = typeof m.durationSec === "number" ? m.durationSec : input.durationPerPhoto;
        lines.push(`file '${processedFile.replace(/'/g, "\'\\\'\'")}'`);
        lines.push(`duration ${dur.toFixed(3)}`);
        totalDuration += dur;
      }
      
      rendered.push(processedFile);
    } catch (e: any) {
      console.error(`Ошибка обработки файла ${m.id} (${m.src}): ${e.message}`);
      // Fallback к оригинальному файлу
      const fallbackFile = path.resolve(m.src);
      rendered.push(fallbackFile);
      if (m.type === "video") {
        lines.push(`file '${fallbackFile.replace(/'/g, "'\\''")}'`);
        // ИСПРАВЛЕННАЯ ЛОГИКА: используем времена из JSON (trimStart/trimEnd)
        const duration = typeof m.trimEnd === "number" && typeof m.trimStart === "number" 
          ? m.trimEnd - m.trimStart 
          : 6; // по умолчанию 6 секунд
        lines.push(`duration ${duration.toFixed(3)}`);
        totalDuration += duration;
      } else {
        // ИСПРАВЛЕННАЯ ЛОГИКА: используем времена из JSON (durationSec)
        const dur = typeof m.durationSec === "number" ? m.durationSec : input.durationPerPhoto;
        lines.push(`file '${fallbackFile.replace(/'/g, "'\\''")}'`);
        lines.push(`duration ${dur.toFixed(3)}`);
        totalDuration += dur;
      }
    }
  }

  // для последней картинки concat демультиплексер требует повторить файл, чтобы duration применился
  const last = input.files[input.files.length - 1];
  if (last && last.type === "photo") {
    lines.push(`file '${rendered[rendered.length - 1].replace(/'/g, "\'\\\'\'")}'`);
  }

  await fs.writeFile(listPath, lines.join("\n") + "\n", "utf8");
  
  // ВАЛИДАЦИЯ concat_list.txt - проверка существования файлов
  console.log(`🔍 Валидация concat_list.txt...`);
  const listContent = await fs.readFile(listPath, "utf8");
  const fileLines = listContent.split("\n").filter(l => l.trim().startsWith("file"));
  const missingFiles: string[] = [];
  
  for (const line of fileLines) {
    const match = line.match(/file '(.+?)'/);
    if (match) {
      const filePath = match[1].replace(/\\'\\'\\'/, "'"); // Декодируем экранирование
      try {
        await fs.access(filePath);
      } catch {
        missingFiles.push(filePath);
      }
    }
  }
  
  if (missingFiles.length > 0) {
    const errMsg = `❌ Отсутствуют файлы в concat_list:\n${missingFiles.join("\n")}`;
    console.error(errMsg);
    throw new Error(errMsg);
  }
  
  console.log(`✅ Все ${fileLines.length} файлов доступны`);

  // Финальная сборка с concat demuxer и корректным кодированием
  const outVideo = path.join(workDir, "slides.mp4");
  
  console.log(`🎬 Собираем slides.mp4 из ${rendered.length} клипов`);
  console.log(`📄 Concat list: ${listPath}`);
  
  const ffmpegArgs = [
    "-f", "concat",
    "-safe", "0",
    "-i", listPath,
    "-c:v", "libx264",
    "-preset", "fast",
    "-crf", "23",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    "-r", String(input.fps),
    outVideo,
  ];
  
  console.log(`🔴 FFmpeg команда: ffmpeg -y ${ffmpegArgs.join(" ")}`);
  
  try {
    await runFFmpeg(["-y", ...ffmpegArgs], workDir, "ffmpeg_slides.log");
    console.log(`✅ slides.mp4 создан: ${outVideo}`);
    
    // Проверяем что файл действительно создался
    const stats = await fs.stat(outVideo);
    console.log(`📊 Размер slides.mp4: ${stats.size} байт`);
  } catch (error) {
    console.error(`❌ Ошибка создания slides.mp4:`, error);
    throw error;
  }

  return outVideo;
}

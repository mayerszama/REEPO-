import fs from "fs/promises";
import path from "path";
import fse from "fs-extra";
import * as uuid from "uuid";
import { runFFmpeg } from "../utils/ffmpeg.js";
import { PlanInput, PlanInputSchema, JobStatus } from "../types/plan.js";
import { buildSlidesVideo } from "./ConcatPlanBuilder.js";
import { resolveVoiceTrack } from "../audio/TTSService.js";
import { transcribeWithWhisper } from "../transcribe/Whisper.js";
import { convertSRTtoASS } from "../subtitles/SRTtoASS.js";
import { buildAudioFilter } from "../audio/AudioMixer.js";
import { EffectRenderer } from "./EffectRenderer.js";
import { OverlayRenderer } from "./OverlayRenderer.js";

const uuidv4 = uuid.v4;

type QueueItem = { id: string; input: PlanInput };

export default class MediaCreator {
  private queue: QueueItem[] = [];
  private running = false;
  private statuses = new Map<string, JobStatus>();
  private completed = new Map<string, JobStatus>();
  private cancelled = new Set<string>();

  /** колбэк для SSE */
  public onStatus?: (status: JobStatus) => void;

  enqueueJob(input: PlanInput) { return this.enqueue(input); }
  getJobStatus(id: string) { return this.statuses.get(id) || this.completed.get(id); }
  
  // Новые методы для API
  getAllJobs(limit = 20, offset = 0) {
    const all = Array.from(this.statuses.values()).concat(Array.from(this.completed.values()));
    const sorted = all.sort((a, b) => (b as any).createdAt || 0 - (a as any).createdAt || 0);
    const total = sorted.length;
    return {
      jobs: sorted.slice(offset, offset + limit),
      pagination: { limit, offset, total, hasMore: offset + limit < total }
    };
  }

  cancelJob(id: string) {
    if (!this.statuses.has(id)) {
      return false;
    }
    this.cancelled.add(id);
    return true;
  }

  enqueue(input: PlanInput) {
    const parsed = PlanInputSchema.parse(input);
    const id = uuidv4();
    const status: JobStatus & { createdAt: number } = { 
      id, 
      state: "queued", 
      progress: 0,
      createdAt: Date.now()
    };
    this.statuses.set(id, status);
    this.onStatus?.(status);
    this.queue.push({ id, input: parsed });
    this.pump();
    return id;
  }

  private async pump() {
    if (this.running) return;
    const item = this.queue.shift();
    if (!item) return;
    
    // Проверяем отмену перед началом обработки
    if (this.cancelled.has(item.id)) {
      this.cancelled.delete(item.id);
      this.statuses.delete(item.id);
      this.running = false;
      this.pump();
      return;
    }
    
    this.running = true;
    try {
      let status: JobStatus & { createdAt: number } = { 
        id: item.id, 
        state: "running", 
        progress: 0, 
        message: "init",
        createdAt: Date.now()
      };
      this.statuses.set(item.id, status);
      this.onStatus?.(status);

      // Проверяем отмену во время обработки
      if (this.cancelled.has(item.id)) {
        this.cancelled.delete(item.id);
        status = { id: item.id, state: "error", error: "Job cancelled by user", createdAt: Date.now() };
        this.statuses.set(item.id, status);
        this.onStatus?.(status);
        return;
      }

      const out = await this.process(item.id, item.input);

      // Финальная проверка отмены
      if (this.cancelled.has(item.id)) {
        this.cancelled.delete(item.id);
        status = { id: item.id, state: "error", error: "Job cancelled during finalization", createdAt: Date.now() };
      } else {
        status = { id: item.id, state: "done", output: out.output, srt: out.srt, vtt: out.vtt, createdAt: Date.now() };
        // Перемещаем в архив выполненных
        this.completed.set(item.id, status);
      }
      
      this.statuses.set(item.id, status);
      this.onStatus?.(status);
      this.statuses.delete(item.id); // Удаляем из активных после завершения
    } catch (e: any) {
      const status: JobStatus & { createdAt: number } = { 
        id: item.id, 
        state: "error", 
        error: e?.message || String(e),
        createdAt: Date.now()
      };
      this.statuses.set(item.id, status);
      this.onStatus?.(status);
      this.statuses.delete(item.id);
    } finally {
      this.running = false;
      this.pump();
    }
  }

  private async process(id: string, input: PlanInput): Promise<{ output: string; srt?: string; vtt?: string }> {
    const workRoot = "/app/output";
    const workDir = path.join(workRoot, `job_${id}`);
    await fse.ensureDir(workDir);

    // 1) Озвучка (сначала, чтобы получить длительность)
    let voicePath: string | null = null;
    let voiceDuration: number | undefined = undefined;
    try {
      voicePath = await resolveVoiceTrack(input, workDir);
      if (voicePath) {
        // Получаем длительность озвучки
        const { ffprobeJson } = await import("../utils/ffmpeg.js");
        const probe = await ffprobeJson(voicePath);
        const dur = Number(probe?.format?.duration);
        if (!Number.isNaN(dur) && dur > 0) {
          voiceDuration = dur;
          console.log(`🎵 Длительность озвучки: ${voiceDuration.toFixed(2)} секунд`);
        }
      } else {
        console.log(`⚠️ TTS не применен: voiceFile не задан, или tts.provider="none", или ttsText отсутствует`);
      }
    } catch (e: any) {
      console.error(`❌ Ошибка создания озвучки: ${e?.message || e}`);
      voicePath = null;
    }

    // 2) Сборка слайдов (с длительностью озвучки)
    const slidesPath = await buildSlidesVideo(input, workDir, voiceDuration);

    // 2.5) Применение эффектов к слайдам
    let effectsPath = slidesPath;
    if (input.effects && input.effects.length > 0) {
      const effectRenderer = new EffectRenderer(workDir);
      effectsPath = path.join(workDir, "slides_with_effects.mp4");
      await effectRenderer.applyEffects(slidesPath, effectsPath, input.effects);
      console.log(`🎬 Применены эффекты: ${input.effects.length} шт`);
    }

    // 2.6) Применение оверлеев к слайдам
    let overlaysPath = effectsPath;
    if ((input.textOverlays && input.textOverlays.length > 0) || (input.videoOverlays && input.videoOverlays.length > 0)) {
      const overlayRenderer = new OverlayRenderer(workDir);
      overlaysPath = path.join(workDir, "slides_with_overlays.mp4");
      await overlayRenderer.applyOverlays(
        effectsPath, 
        overlaysPath, 
        input.textOverlays || [], 
        input.videoOverlays || []
      );
      console.log(`🎨 Применены оверлеи: ${(input.textOverlays?.length || 0)} текстовых, ${(input.videoOverlays?.length || 0)} видео`);
    }

    // 3) Субтитры
    let srtPath: string | undefined;
    let assPath: string | undefined;
    console.log(`🔵 MediaCreator: input.transcribeAudio=${input.transcribeAudio}, voicePath=${voicePath}`);
    if (input.transcribeAudio && voicePath) {
      try {
        srtPath = await transcribeWithWhisper(voicePath, workDir, "base");
        console.log(`🎤 Whisper: создан ${srtPath}`);
        
        // Конвертируем SRT в ASS с анимацией
        assPath = await convertSRTtoASS(srtPath, workDir);
        console.log(`🎬 ASS: создан ${assPath}`);
      } catch (e: any) {
        throw new Error(`Whisper failed: ${e?.message || e}`);
      }
    } else {
      console.log(`🔵 MediaCreator: пропускаем субтитры - transcribeAudio=${input.transcribeAudio}, voicePath=${voicePath}`);
    }

    // 4) Сборка финального ролика
    const outPath = path.join(workRoot, `video_${id}.${input.outputFormat}`);
    const args: string[] = ["-y", "-i", overlaysPath];

    const hasMusic = !!input.music;
    const hasVoice = !!voicePath;
    if (hasMusic) args.push("-i", path.resolve(input.music!));
    if (hasVoice) args.push("-i", voicePath!);

    console.log("🔴 MediaCreator: hasMusic=", hasMusic, "hasVoice=", hasVoice);
    
    // Строим filter_complex для аудио и субтитров
    let filterComplex = "";
    let videoOutput = "[0:v]";
    
    // Применяем субтитры в filter_complex (ДО -map)
    if (input.burnSubtitles && assPath) {
      const escapedPath = assPath.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
      filterComplex += `[0:v]ass='${escapedPath}'[vsub];`;
      videoOutput = "[vsub]";
      console.log("🔴 MediaCreator: добавлены субтитры в filter_complex");
    }
    
    // Добавляем аудио микширование
    const { chain, finalLabel } = buildAudioFilter({
      hasMusic,
      hasVoice,
      musicVolumeDb: input.musicVolumeDb ?? -6,
      ducking: input.ducking,
      musicInLabel: hasMusic ? "[1:a]" : "",
      voiceInLabel: hasVoice ? (hasMusic ? "[2:a]" : "[1:a]") : "",
    });
    
    if (chain) {
      filterComplex += chain;
    }
    
    // Применяем filter_complex если есть
    if (filterComplex) {
      args.push("-filter_complex", filterComplex);
    }
    
    console.log("🔴 MediaCreator: filterComplex=", filterComplex);
    console.log("🔴 MediaCreator: videoOutput=", videoOutput, "finalLabel=", finalLabel);

    // Маппинг видео и аудио
    args.push("-map", videoOutput);
    
    if (finalLabel) {
      if (finalLabel.includes(":")) {
        args.push("-map", finalLabel);
      } else {
        args.push("-map", `${finalLabel}`);
      }
      args.push("-c:a", "aac", "-b:a", "192k");
    } else if (hasVoice) {
      args.push("-map", hasMusic ? "2:a" : "1:a", "-c:a", "aac", "-b:a", "192k");
    } else if (hasMusic) {
      args.push("-map", "1:a", "-c:a", "aac", "-b:a", "192k");
    }

    args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", String(input.fps));
    
    // Обрезаем видео по длительности озвучки
    if (voiceDuration) {
      console.log(`🎵 Обрезаем видео по длительности озвучки: ${voiceDuration.toFixed(2)}с`);
      args.push("-t", String(voiceDuration));
    }
    
    args.push("-avoid_negative_ts", "make_zero");
    args.push(outPath);

    console.log("🔴 FFMPEG CMD:", args.join(" "));
    await runFFmpeg(args, workDir);
    
    // 5) Копируем финальное видео в проектную папку
    const projectOutputDir = "/root/media-video-maker-test/output";
    await fse.ensureDir(projectOutputDir);
    const projectOutPath = path.join(projectOutputDir, `final_${id}.${input.outputFormat}`);
    await fse.copy(outPath, projectOutPath);
    console.log(`📁 Скопировано в проект: ${projectOutPath}`);

    return { output: outPath, srt: srtPath, vtt: undefined };
  }

}

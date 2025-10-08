
import express from "express";
import { v4 as uuidv4 } from "uuid";
import path from "path";
import fse from "fs-extra";
import fs from "fs/promises";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Определяем output папку согласно требованиям Docker монтирования
const OUTPUT_DIR = process.env.OUTPUT_DIR || "/app/output";
import { resolveVoiceTrack } from "../audio/TTSService.js";
import { transcribeWithWhisper } from "../transcribe/Whisper.js";
import { ffprobeJson } from "../utils/ffmpeg.js";
import { PlanInput, PlanInputSchema } from "../types/plan.js";
import { KokoroService } from "../services/KokoroService.js";
import { WhisperService } from "../services/WhisperService.js";
import { FileDownloader } from "../services/FileDownloader.js";
import { SlideshowBuilder } from "../pipeline/SlideshowBuilder.js";
import { EffectRenderer } from "../pipeline/EffectRenderer.js";
import { OverlayRenderer } from "../pipeline/OverlayRenderer.js";
import { VideoAssembler } from "../pipeline/VideoAssembler.js";
import { AudioMixerModule } from "../pipeline/AudioMixerModule.js";
import { convertSRTtoASS } from "../subtitles/SRTtoASS.js";
import { PostRenderValidator } from "../qa/PostRenderValidator.js";

const app = express();
const jobStatuses = new Map<string, any>();

type SseClient = {
  id: number;
  res: express.Response;
  heartbeat: NodeJS.Timeout;
};
const clients: SseClient[] = [];

// Мониторинг сервисов
interface ServiceStatus {
  name: string;
  url: string;
  healthy: boolean;
  lastCheck: string;
  error?: string;
}

const serviceStatuses = new Map<string, ServiceStatus>();

async function checkServiceHealth(name: string, url: string): Promise<ServiceStatus> {
  try {
    const response = await fetch(`${url}/health`, { 
      signal: AbortSignal.timeout(5000) 
    });
    return {
      name,
      url,
      healthy: response.ok,
      lastCheck: new Date().toISOString()
    };
  } catch (error: any) {
    return {
      name,
      url,
      healthy: false,
      lastCheck: new Date().toISOString(),
      error: error.message
    };
  }
}

async function checkAllServices(): Promise<void> {
  const kokoroUrl = process.env.KOKORO_URL || "http://178.156.142.35:8081";
  
  const kokoroStatus = await checkServiceHealth("Kokoro TTS", kokoroUrl);
  serviceStatuses.set("kokoro", kokoroStatus);
  
  console.log(`🔍 Kokoro TTS: ${kokoroStatus.healthy ? "✅" : "❌"} ${kokoroUrl}`);
  if (!kokoroStatus.healthy && kokoroStatus.error) {
    console.log(`   Error: ${kokoroStatus.error}`);
  }
}

// Функция автоочистки временных файлов
async function cleanupJob(workDir: string, isError: boolean = false): Promise<void> {
  // Условная очистка: если MCP_KEEP_ON_ERROR=1 и это ошибка - НЕ удаляем
  if (isError && process.env.MCP_KEEP_ON_ERROR === "1") {
    console.log(`🔒 MCP_KEEP_ON_ERROR=1: сохраняем артефакты в ${workDir}`);
    return;
  }
  
  try {
    const entries = await fs.readdir(workDir, { withFileTypes: true });
    
    // Белый список - что НЕ удаляем
    const keepPatterns = ['final_', 'post_validation.json', 'subs.srt', 'subs.ass', 'ffmpeg_', 'concat_list'];
    
    for (const entry of entries) {
      const fullPath = path.join(workDir, entry.name);
      
      // Сохраняем файлы из белого списка
      if (keepPatterns.some(pattern => entry.name.includes(pattern))) {
        continue;
      }
      
      // Удаляем временные файлы
      if (entry.isDirectory()) {
        await fse.remove(fullPath);
      } else if (entry.name.includes('_clip.mp4') || 
                 entry.name.includes('_optimized') || 
                 entry.name.includes('slides') ||
                 entry.name.includes('mixed_audio') ||
                 entry.name.includes('audio_for_whisper')) {
        await fs.unlink(fullPath);
      }
    }
    
    console.log(`🧹 Очистка временных файлов завершена: ${workDir}`);
  } catch (e: any) {
    console.error(`Ошибка очистки ${workDir}: ${e.message}`);
  }
}

function sendEvent(type: string, payload: unknown) {
  const data = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const c of clients) {
    c.res.write(data);
  }
}

// SSE endpoint с корректными заголовками и heartbeat
const HEARTBEAT_INTERVAL = 15000; // 15 секунд
const RETRY_TIMEOUT = 10000; // 10 секунд для reconnect

app.get("/mcp/sse", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.setHeader("Access-Control-Allow-Origin", "*");
  
  // Установка retry timeout для клиента
  res.write(`retry: ${RETRY_TIMEOUT}\n\n`);
  
  // Отправка initial ping для проверки соединения
  res.write(`: ${Date.now()}\n\n`);
  
  res.flushHeaders?.();

  const id = Date.now();
  console.log("MCP SSE: client", id, "connected");

  const heartbeat = setInterval(() => {
    if (!res.writableEnded)
      res.write(`: ping ${Date.now()}\n\n`);
  }, HEARTBEAT_INTERVAL);

  clients.push({ id, res, heartbeat });

  // при подключении — сразу список инструментов
  sendEvent("ready", {
    ok: true,
    stage: "v0.3",
    tools: ["defaults", "plan", "stt", "tts", "probe", "media-video"],
  });

  req.on("close", () => {
    clearInterval(heartbeat);
    const i = clients.findIndex((c) => c.id === id);
    if (i >= 0) clients.splice(i, 1);
    res.end(); // Корректно закрываем соединение
    console.log("MCP SSE: client", id, "disconnected");
  });

  // Обработка ошибок соединения
  req.on("error", (err) => {
    console.error("MCP SSE: client", id, "error:", err);
    clearInterval(heartbeat);
    const i = clients.findIndex((c) => c.id === id);
    if (i >= 0) clients.splice(i, 1);
    res.end();
  });
});

// инструмент media-video - ДИСПЕТЧЕР с параллельной обработкой
app.post("/mcp/tools/media-video", express.json({ limit: "20mb" }), async (req, res) => {
  const jobId = uuidv4();
  
  // Валидация JSON схемы
  let input: PlanInput;
  try {
    input = PlanInputSchema.parse(req.body);
  } catch (e: any) {
    console.error(`❌ ${jobId}: JSON валидация не прошла`, e.errors || e.message);
    return res.status(400).json({ 
      ok: false, 
      error: "Неверная структура JSON плана", 
      details: e.errors || e.message 
    });
  }
  
  try {
    const webhookUrl = input.webhook?.url;
    
    console.log(`🎯 MCP Диспетчер: ${jobId}`);
    
    jobStatuses.set(jobId, { id: jobId, state: "queued" });
    sendEvent("job", { id: jobId, state: "queued" });
    
    res.json({ 
      ok: true, 
      id: jobId,
      mode: "dispatcher",
      statusUrl: `http://178.156.142.35:5123/mcp/status/${jobId}`
    });
    
    (async () => {
      try {
        const workDir = path.join(OUTPUT_DIR, `job_${jobId}`);
        await fse.ensureDir(workDir);
        
        jobStatuses.set(jobId, { id: jobId, state: "running", progress: 10 });
        sendEvent("job", { id: jobId, state: "running", progress: 10 });
        
        const [filesResult, voiceResult] = await Promise.all([
          new FileDownloader(workDir).downloadFiles(input.files),
          (async () => {
            if (input.ttsText && input.tts) {
              return await new KokoroService().generate(input.ttsText, workDir, input.tts);
            }
            return input.voiceFile || null;
          })()
        ]);
        
        jobStatuses.set(jobId, { id: jobId, state: "running", progress: 30 });
        sendEvent("job", { id: jobId, state: "running", progress: 30 });
        
        let voiceDuration: number | undefined;
        if (voiceResult) {
          try {
            const info = await ffprobeJson(voiceResult);
            const dur = Number(info?.format?.duration);
            if (!Number.isNaN(dur) && dur > 0) {
              voiceDuration = dur;
            }
          } catch {}
        }
        
        const updatedInput = { ...input, files: filesResult } as PlanInput;
        
        jobStatuses.set(jobId, { id: jobId, state: "running", progress: 40 });
        sendEvent("job", { id: jobId, state: "running", progress: 40 });
        const slidesPath = await new SlideshowBuilder(workDir).build(updatedInput, voiceDuration);
        
        let effectsPath = slidesPath;
        if (input.effects && input.effects.length > 0) {
          jobStatuses.set(jobId, { id: jobId, state: "running", progress: 50 });
          sendEvent("job", { id: jobId, state: "running", progress: 50 });
          effectsPath = path.join(workDir, "slides_with_effects.mp4");
          await new EffectRenderer(workDir).applyEffects(slidesPath, effectsPath, input.effects);
        }
        
        let overlaysPath = effectsPath;
        if ((input.textOverlays?.length || 0) > 0 || (input.videoOverlays?.length || 0) > 0) {
          jobStatuses.set(jobId, { id: jobId, state: "running", progress: 60 });
          sendEvent("job", { id: jobId, state: "running", progress: 60 });
          overlaysPath = path.join(workDir, "slides_with_overlays.mp4");
          await new OverlayRenderer(workDir).applyOverlays(effectsPath, overlaysPath, input.textOverlays || [], input.videoOverlays || []);
        }
        
        let srtPath: string | undefined;
        let assPath: string | undefined;
        if (input.transcribeAudio && voiceResult) {
          jobStatuses.set(jobId, { id: jobId, state: "running", progress: 70 });
          sendEvent("job", { id: jobId, state: "running", progress: 70 });
          srtPath = await new WhisperService().transcribe(voiceResult, workDir);
          assPath = await convertSRTtoASS(srtPath, workDir, input.width, input.height);
        }
        
        jobStatuses.set(jobId, { id: jobId, state: "running", progress: 75 });
        sendEvent("job", { id: jobId, state: "running", progress: 75 });
        const mixedAudioPath = await new AudioMixerModule(workDir).mix(
          voiceResult,
          input.music,
          input.musicVolumeDb ?? -6,
          input.ducking,
          voiceDuration
        );
        
        jobStatuses.set(jobId, { id: jobId, state: "running", progress: 80 });
        sendEvent("job", { id: jobId, state: "running", progress: 80 });
        const finalPath = await new VideoAssembler(workDir).assemble(
          overlaysPath,
          mixedAudioPath,
          assPath,
          input,
          voiceDuration
        );
        
        jobStatuses.set(jobId, { id: jobId, state: "running", progress: 90, message: "Валидация..." });
        sendEvent("job", { id: jobId, state: "running", progress: 90, message: "Валидация..." });
        
        console.log(`🔍 Начало валидации: finalPath=${finalPath}, workDir=${workDir}`);
        
        const validator = new PostRenderValidator();
        const VALIDATION_TIMEOUT = 60000; // 60 секунд
        
        let validationReport;
        try {
          validationReport = await Promise.race([
            validator.validate(finalPath, workDir, {
              expectTTS: !!(input.ttsText && input.tts),
              expectMusic: !!input.music,
              expectSubtitles: input.burnSubtitles || false,
              expectTextOverlays: (input.textOverlays?.length || 0) > 0,
              expectVideoOverlays: (input.videoOverlays?.length || 0) > 0
            }),
            new Promise<never>((_, reject) => 
              setTimeout(() => reject(new Error('PostRenderValidator timeout')), VALIDATION_TIMEOUT)
            )
          ]);
          
          const reportPath = path.join(workDir, "post_validation.json");
          await fs.writeFile(reportPath, JSON.stringify(validationReport, null, 2));
          
          console.log(`✅ Валидация завершена, размер отчёта: ${JSON.stringify(validationReport).length} байт`);
          console.log(`📊 Результат валидации:`, validationReport);
          
          jobStatuses.set(jobId, { id: jobId, state: "done", progress: 100, output: finalPath, validation: validationReport });
          sendEvent("job", { id: jobId, state: "done", progress: 100, output: finalPath, validation: validationReport });
          
        } catch (validationError: any) {
          console.error(`❌ Ошибка валидации: ${validationError.message}`);
          console.error(`📁 Рабочая папка: ${workDir}`);
          
          const failReport = { 
            success: false, 
            reason: validationError.message,
            timestamp: new Date().toISOString()
          };
          const reportPath = path.join(workDir, "post_validation.json");
          await fs.writeFile(reportPath, JSON.stringify(failReport, null, 2));
          
          jobStatuses.set(jobId, { 
            id: jobId, 
            state: "error", 
            progress: 90,
            error: `Validation failed: ${validationError.message}`,
            workDir: workDir,
            output: finalPath
          });
          sendEvent("job", { 
            id: jobId, 
            state: "error", 
            error: `Validation failed: ${validationError.message}`,
            workDir: workDir
          });
          
          await cleanupJob(workDir, true);
          
          if (input.webhook?.url) {
            await fetch(input.webhook.url, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: jobId, state: "error", error: validationError.message })
            }).catch(() => {});
          }
          return;
        }
        
        // Автоочистка временных файлов
        await cleanupJob(workDir);
        
        if (webhookUrl) {
          await fetch(webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: jobId, state: "done", output: finalPath })
          }).catch(() => {});
        }
        
      } catch (e: any) {
        const workDir = path.join(OUTPUT_DIR, `job_${jobId}`);
        console.error(`❌ ${jobId}: ${e.message}`);
        console.error(`📁 Рабочая папка: ${workDir}`);
        
        jobStatuses.set(jobId, { 
          id: jobId, 
          state: "error", 
          error: e.message,
          workDir: workDir 
        });
        sendEvent("job", { 
          id: jobId, 
          state: "error", 
          error: e.message,
          workDir: workDir 
        });
        
        // Условная автоочистка при ошибке
        await cleanupJob(workDir, true);
        
        if (webhookUrl) {
          await fetch(webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: jobId, state: "error", error: e.message })
          }).catch(() => {});
        }
      }
    })();
    
  } catch (e: any) {
    console.log(`❌ ${jobId}: ${e.message}`);
    res.status(400).json({ ok: false, error: e?.message || String(e) });
  }
});

// Endpoint мониторинга сервисов
app.get("/mcp/services/status", async (_req, res) => {
  await checkAllServices();
  
  const services = Array.from(serviceStatuses.values());
  const allHealthy = services.every(s => s.healthy);
  
  res.json({
    ok: true,
    allHealthy,
    services,
    timestamp: new Date().toISOString()
  });
});

// ping ручкой
app.get("/mcp/ping", (_req, res) => {
  res.json({
    ok: true,
    stage: "v0.4",
    service: "mcp-server",
    tools: ["defaults", "plan", "stt", "tts", "probe", "media-video"],
    deployed: new Date().toISOString(),
    endpoints: {
      sse: "/mcp/sse",
      n8nInfo: "/mcp/n8n/info",
      createJob: "POST /mcp/tools/media-video"
    }
  });
});

// дополнительные MCP endpoints (stt/tts/probe)
app.post("/mcp/subtitles/generate", express.json({ limit: "2mb" }), async (req, res) => {
  const audioPath: string | undefined = req.body?.audioPath;
  const model: string = req.body?.model || "base";
  if (!audioPath) return res.status(400).json({ error: "audioPath required" });
  try {
    const workDir = path.join(OUTPUT_DIR, `mcp_stt_${uuidv4()}`);
    await fse.ensureDir(workDir);
    const srt = await transcribeWithWhisper(path.resolve(audioPath), workDir, model);
    res.json({ ok: true, srt });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

app.post("/mcp/tts/synthesize", express.json({ limit: "2mb" }), async (req, res) => {
  const tts = req.body?.tts;
  const ttsText = req.body?.ttsText;
  if (!tts || !ttsText) return res.status(400).json({ error: "tts and ttsText required" });
  try {
    const workDir = path.join(OUTPUT_DIR, `mcp_tts_${uuidv4()}`);
    await fse.ensureDir(workDir);
    const plan: PlanInput = {
      files: [{ id: "x", src: "/dev/null", type: "photo", durationSec: 1 }],
      width: 1080,
      height: 1920,
      fps: 30,
      durationPerPhoto: 1,
      outputFormat: "mp4",
      musicVolumeDb: -8,
      ducking: { enabled: true, musicDuckDb: 8, threshold: 0.05, ratio: 8, attack: 5, release: 250 },
      overlays: [],
      transcribeAudio: false,
      burnSubtitles: false,
      tts,
      ttsText,
    } as any;
    const out = await resolveVoiceTrack(plan, workDir);
    res.json({ ok: true, audio: out });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

app.post("/mcp/assets/probe", express.json({ limit: "1mb" }), async (req, res) => {
  const srcPath: string | undefined = req.body?.srcPath;
  if (!srcPath) return res.status(400).json({ error: "srcPath required" });
  try {
    const info = await ffprobeJson(path.resolve(srcPath));
    res.json({ ok: true, info });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

app.get("/mcp/status/:id", (req, res) => {
  const status = jobStatuses.get(req.params.id);
  if (!status) return res.status(404).json({ error: "not found" });
  res.json(status);
});

app.get("/api/jobs", (_req, res) => {
  const jobs = Array.from(jobStatuses.values());
  res.json({ ok: true, jobs, count: jobs.length });
});

app.get("/api/status/:id", (req, res) => {
  const status = jobStatuses.get(req.params.id);
  if (!status) return res.status(404).json({ error: "Task not found" });
  res.json({ ok: true, ...status });
});

app.get("/api/capabilities", (_req, res) => {
  res.json({
    ok: true,
    features: {
      tts: ["kokoro", "openai"],
      stt: ["whisper"],
      effects: ["zoom", "pan", "vhs"],
      overlays: ["text", "video"],
      formats: ["mp4", "webm"],
      maxResolution: { width: 1920, height: 1080 },
      maxDuration: 300
    },
    limits: {
      maxFileSize: 500 * 1024 * 1024,
      maxFiles: 50,
      maxConcurrentJobs: 5
    }
  });
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    status: "healthy",
    uptime: process.uptime(),
    timestamp: Date.now(),
    activeJobs: Array.from(jobStatuses.values()).filter(j => j.state === "running").length,
    totalJobs: jobStatuses.size
  });
});

// тестовый endpoint для проверки деплоя
app.get("/mcp/test", (req, res) => {
  res.json({
    ok: true,
    message: "MCP тест деплоя работает!",
    timestamp: Date.now(),
    version: "v0.4-test",
  });
});

// endpoint для n8n интеграции
app.get("/mcp/n8n/info", (req, res) => {
  res.json({
    name: "Media Video Maker MCP",
    version: "0.4",
    description: "Server-Sent Events for real-time job monitoring",
    endpoints: {
      sse: "/mcp/sse",
      webhook: "/mcp/n8n/webhook/:jobId",
      createJob: "POST /mcp/tools/media-video",
      getStatus: "GET /mcp/status/:id",
      ping: "GET /mcp/ping"
    },
    sseEvents: {
      "ready": "Sent when client connects",
      "job": "Sent when job status changes (queued, running, done, error)",
      "ping": "Sent every 15 seconds to keep connection alive"
    },
    webhookUsage: {
      description: "Webhook endpoint for n8n webhook nodes",
      url: "http://178.156.142.35:5123/mcp/n8n/webhook/WEBHOOK_ID",
      n8nSetup: "1. Create Webhook node\n2. Set webhook path to WEBHOOK_ID\n3. Select 'POST' method\n4. URL will be auto-generated\n5. Use '/mcp/tools/media-video' to create job with webhook"
    },
    exampleUsage: {
      description: "Connect to SSE for real-time updates",
      url: "wss://your-server:5123/mcp/sse",
      javascript: `
const eventSource = new EventSource('http://localhost:5123/mcp/sse');
eventSource.onopen = () => console.log('Connected');
eventSource.onmessage = (event) => console.log('Update:', event.data);
eventSource.addEventListener('job', (event) => {
  const jobData = JSON.parse(event.data);
  console.log('Job update:', jobData);
});`
    }
  });
});

// Webhook endpoint для n8n - получает статус задачи
app.post("/mcp/n8n/webhook/:webhookId", express.json({ limit: "5mb" }), async (req, res) => {
  const webhookId = req.params.webhookId;
  const jobData = req.body;
  
  console.log(`📡 N8N Webhook received for ID: "${webhookId}"`, jobData);
  
  // Логируем запрос от n8n
  try {
    await fs.writeFile(path.join(OUTPUT_DIR, `webhook_${webhookId}_${Date.now()}.json`), 
      JSON.stringify({ webhookId, jobData, timestamp: new Date().toISOString() }, null, 2)
    );
  } catch (e: any) {
    console.log("Could not save webhook data:", e?.message || e);
  }
  
  // Отвечаем обратно в n8n
  res.json({
    ok: true,
    webhookId,
    received: true,
    timestamp: new Date().toISOString(),
    data: jobData
  });
});

const PORT = Number(process.env.MCP_PORT) || 5123;
const HOST = process.env.MCP_HOST || "0.0.0.0";

const server = app.listen(PORT, HOST)
  .on("error", (err) => {
    console.error(`Ошибка запуска MCP сервера: ${err}`);
    process.exit(1);
  })
  .on("listening", async () => {
    const addr = server.address();
    if (addr && typeof addr === "object") {
      console.log(`🔧 MCP Server запущен на http://${addr.address}:${addr.port}`);
      console.log("Доступные URL:");
      console.log(`- http://localhost:${addr.port}`);
      console.log(`- http://127.0.0.1:${addr.port}`);
      console.log(`- SSE: http://${addr.address}:${addr.port}/mcp/sse`);
      console.log(`- Services Status: http://${addr.address}:${addr.port}/mcp/services/status`);
      
      console.log("\n🔍 Сервисы будут проверены по запросу /mcp/services/status");
    }
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("Получен сигнал завершения SIGTERM");
  server.close(() => {
    console.log("MCP сервер остановлен");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  console.log("Получен сигнал завершения SIGINT");
  server.close(() => {
    console.log("MCP сервер остановлен");
    process.exit(0);
  });
});

export default app;

import fs from "fs/promises";
import path from "path";
import { PlanInput, TTSOptions } from "../types/plan.js";

/**
 * Возвращает путь к аудио озвучки:
 * - если задан voiceFile — используем его (скачиваем если URL)
 * - если есть tts+ttsText — генерируем через Kokoro или OpenAI
 * - иначе возвращает null
 */
export async function resolveVoiceTrack(input: PlanInput, workDir: string): Promise<string | null> {
  if (input.voiceFile) {
    // Если URL - скачиваем
    if (input.voiceFile.startsWith("http://") || input.voiceFile.startsWith("https://")) {
      const ext = path.extname(new URL(input.voiceFile).pathname) || ".mp3";
      const localPath = path.join(workDir, `voice${ext}`);
      console.log(`📥 Скачивание voiceFile: ${input.voiceFile}`);
      
      const response = await fetch(input.voiceFile);
      if (!response.ok) {
        throw new Error(`Failed to download voiceFile: ${response.status} ${response.statusText}`);
      }
      
      const buffer = await response.arrayBuffer();
      await fs.writeFile(localPath, Buffer.from(buffer));
      console.log(`✅ VoiceFile сохранен: ${localPath}`);
      return localPath;
    }
    // Локальный файл
    return path.resolve(input.voiceFile);
  }

  if (!input.tts || input.tts.provider === "none" || !input.ttsText) {
    return null;
  }

  const ext = input.tts.format === "wav" ? "wav" : "mp3";
  const outPath = path.join(workDir, `voice.${ext}`);

  if (input.tts.provider === "kokoro") {
    const baseUrl = (input.tts.endpoint || process.env.KOKORO_URL || "http://178.156.142.35:8081").replace(/\/+$/, "");
    const synthUrl = `${baseUrl}/tts/synthesize`;
    const body = {
      text: input.ttsText,
      voice: input.tts.voice || "am_onyx",
      speed: input.tts.speed ?? 1.0,
      format: ext,
    };
    const resp = await fetch(synthUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) throw new Error(`Kokoro TTS failed: ${resp.status} ${await resp.text()}`);
    const buf = new Uint8Array(await resp.arrayBuffer());
    await fs.writeFile(outPath, buf);
    console.log(`🎤 TTS: создан файл озвучки ${outPath}`);
    return outPath;
  }

  // OpenAI TTS
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
  const payload = {
    model: input.tts.model || "gpt-4o-mini-tts",
    voice: input.tts.voice || "alloy",
    input: input.ttsText,
    format: ext,
  };
  const resp = await fetch(`${baseUrl}/audio/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(`OpenAI TTS failed: ${resp.status} ${await resp.text()}`);
  const buf = new Uint8Array(await resp.arrayBuffer());
  await fs.writeFile(outPath, buf);
  return outPath;
}

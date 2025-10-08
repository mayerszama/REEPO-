import path from "path";
import fs from "fs/promises";
import { runFFmpeg, runFFprobe } from "../utils/ffmpeg.js";
import { TTSOptions } from "../types/plan.js";

export interface TTSResult {
  path: string;
  durationSec: number;
  format: string;
  sampleRate: number;
  channels: number;
}

export class KokoroService {
  async generate(text: string, workDir: string, options?: TTSOptions): Promise<string> {
    if (!text || text.trim() === "") {
      throw new Error("TTS text is empty");
    }
    
    const provider = options?.provider || "kokoro";
    const outputPath = path.join(workDir, "voice.wav");

    if (provider === "kokoro") {
      return await this.generateKokoro(text, outputPath, options);
    } else if (provider === "openai") {
      return await this.generateOpenAI(text, outputPath, options);
    }

    throw new Error(`Unknown TTS provider: ${provider}`);
  }

  async generateWithMetadata(text: string, workDir: string, options?: TTSOptions): Promise<TTSResult> {
    const voicePath = await this.generate(text, workDir, options);
    
    // Получаем метаданные через ffprobe
    const probeOutput = await runFFprobe(voicePath);
    const durationMatch = probeOutput.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
    const durationSec = durationMatch 
      ? parseInt(durationMatch[1]) * 3600 + parseInt(durationMatch[2]) * 60 + parseFloat(durationMatch[3])
      : 0;
    
    return {
      path: voicePath,
      durationSec,
      format: "wav",
      sampleRate: 48000,
      channels: 2
    };
  }

  private async generateKokoro(text: string, outputPath: string, options?: TTSOptions): Promise<string> {
    const kokoroUrl = process.env.KOKORO_URL || "http://localhost:8001";
    
    // Обработка пауз <break ms=300>
    const processedText = text.replace(/<break\s+ms=["']?(\d+)["']?\s*\/?>/gi, (_, ms) => {
      return ` ... `; // Kokoro интерпретирует многоточие как паузу
    });
    
    const voice = options?.voice || "am_onyx";
    
    const response = await fetch(`${kokoroUrl}/tts/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        text: processedText, 
        voice: voice
      }),
    });

    if (!response.ok) {
      throw new Error(`Kokoro TTS failed: ${response.status}`);
    }

    const buffer = await response.arrayBuffer();
    const tempPath = outputPath.replace(".wav", "_temp.wav");
    await fs.writeFile(tempPath, Buffer.from(buffer));
    
    // Постобработка: конвертация в 48k stereo
    const ffmpegArgs = ["-i", tempPath];
    const filters = ["aresample=48000"];
    
    if (options?.cleanAudio) {
      filters.push("afftdn=nf=-25");
    }

    ffmpegArgs.push("-af", filters.join(","));
    ffmpegArgs.push("-ar", "48000", "-ac", "2", "-sample_fmt", "s16", outputPath);
    
    await runFFmpeg(ffmpegArgs);
    await fs.unlink(tempPath);
    
    return outputPath;
  }

  private async generateOpenAI(text: string, outputPath: string, options?: TTSOptions): Promise<string> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY not set");

    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: options?.model || "tts-1",
        voice: options?.voice || "alloy",
        input: text,
        speed: options?.speed || 1.0,
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI TTS failed: ${response.status}`);
    }

    const buffer = await response.arrayBuffer();
    const tempPath = outputPath.replace(".wav", ".mp3");
    await fs.writeFile(tempPath, Buffer.from(buffer));

    // Конвертируем в стабильный WAV: 48k stereo
    await runFFmpeg(["-i", tempPath, "-ar", "48000", "-ac", "2", outputPath]);
    await fs.unlink(tempPath);

    return outputPath;
  }
}

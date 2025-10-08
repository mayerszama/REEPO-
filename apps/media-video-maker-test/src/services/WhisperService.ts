import path from "path";
import { runFFmpeg } from "../utils/ffmpeg.js";
import fs from "fs/promises";

export class WhisperService {
  async transcribe(audioPath: string, workDir: string, model: string = "base"): Promise<string> {
    const srtPath = path.join(workDir, "subs.srt");
    
    // Конвертируем аудио в формат для Whisper
    const tempAudio = path.join(workDir, "audio_for_whisper.wav");
    await runFFmpeg([
      "-i", audioPath,
      "-ar", "16000",
      "-ac", "1",
      "-c:a", "pcm_s16le",
      tempAudio
    ]);

    // Вызываем Whisper API
    const whisperUrl = process.env.WHISPER_URL || "http://whisper:9000/asr";
    
    const audioBuffer = await fs.readFile(tempAudio);
    const formData = new FormData();
    formData.append("audio_file", new Blob([new Uint8Array(audioBuffer)]), "audio.wav");
    formData.append("task", "transcribe");
    formData.append("language", "en");
    formData.append("output", "srt");

    const response = await fetch(whisperUrl, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`Whisper failed: ${response.status}`);
    }

    const srtContent = await response.text();
    await fs.writeFile(srtPath, srtContent);
    await fs.unlink(tempAudio);

    return srtPath;
  }
}

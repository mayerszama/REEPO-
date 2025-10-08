import { execa } from "execa";
import { log } from "../logger.js";
import fs from "fs/promises";
import path from "path";

export async function runFFmpeg(args: string[], cwd?: string, logFile?: string) {
  log.debug("ffmpeg", args.join(" "));
  
  // Добавляем FFmpeg флаги для диагностики (БЕЗ -y, он должен быть в args)
  const fullArgs = ["-v", "error", "-hide_banner", "-nostdin", ...args];
  const cmdStr = `ffmpeg ${fullArgs.join(" ")}`;
  console.log(`🔴 FFmpeg: ${cmdStr}`);
  
  try {
    const result = await execa("ffmpeg", fullArgs, { 
      cwd,
      timeout: 120000,
      all: true // Захватываем stdout+stderr
    });
    
    // Логируем stderr если есть
    if (logFile && cwd && result.stderr) {
      const logPath = path.join(cwd, logFile);
      await fs.writeFile(logPath, `Command: ${cmdStr}\n\nStderr:\n${result.stderr}\n`, "utf8");
    }
    
    console.log(`✅ FFmpeg успешно: код ${result.exitCode}`);
    return result;
  } catch (error: any) {
    console.error(`❌ FFmpeg ошибка: ${error.message}`);
    
    // Сохраняем stderr в лог-файл
    if (logFile && cwd) {
      const logPath = path.join(cwd, logFile);
      const logContent = `Command: ${cmdStr}\n\nError: ${error.message}\n\nStderr:\n${error.stderr || "N/A"}\n`;
      await fs.writeFile(logPath, logContent, "utf8").catch(() => {});
    }
    
    throw error;
  }
}

export async function runFFprobe(file: string) {
  const { stdout } = await execa("ffprobe", [
    "-v", "error",
    "-print_format", "json",
    "-show_format",
    "-show_streams",
    file,
  ]);
  return JSON.parse(stdout);
}

/** alias для совместимости с mcp.ts */
export async function ffprobeJson(file: string) {
  return runFFprobe(file);
}

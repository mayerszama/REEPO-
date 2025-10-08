import { promises as fs } from "fs";
import path from "path";

/**
 * Конвертирует SRT файл в ASS формат с анимацией
 * SRT → ASS (Advanced SubStation Alpha) для поддержки анимации
 */
export async function convertSRTtoASS(srtPath: string, outDir: string, width: number = 1080, height: number = 1920): Promise<string> {
  console.log(`🔵 convertSRTtoASS: входные данные - srtPath=${srtPath}, outDir=${outDir}, width=${width}, height=${height}`);
  
  // Читаем SRT файл
  const srtContent = await fs.readFile(srtPath, "utf-8");
  console.log(`🔵 convertSRTtoASS: прочитан SRT файл, длина=${srtContent.length}`);
  
  // Парсим SRT
  const subtitles = parseSRT(srtContent);
  console.log(`🔵 convertSRTtoASS: распарсено ${subtitles.length} субтитров`);
  
  // Создаем ASS файл
  const base = path.basename(srtPath, ".srt");
  const assPath = path.join(outDir, `${base}.ass`);
  console.log(`🔵 convertSRTtoASS: assPath=${assPath}`);
  
  const assContent = generateASS(subtitles, width, height);
  console.log(`🔵 convertSRTtoASS: сгенерирован ASS контент, длина=${assContent.length}`);
  
  // Записываем ASS файл
  await fs.writeFile(assPath, assContent, "utf-8");
  console.log(`🔵 convertSRTtoASS: ASS файл записан в ${assPath}`);
  
  return assPath;
}

interface SubtitleEntry {
  start: number;
  end: number;
  text: string;
}

function parseSRT(content: string): SubtitleEntry[] {
  const entries: SubtitleEntry[] = [];
  const blocks = content.split(/\n\s*\n/);
  
  for (const block of blocks) {
    if (!block.trim()) continue;
    
    const lines = block.trim().split('\n');
    if (lines.length < 3) continue;
    
    // Парсим время: 00:00:00,000 --> 00:00:05,760
    const timeMatch = lines[1].match(/(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/);
    if (!timeMatch) continue;
    
    const start = parseTime(timeMatch[1], timeMatch[2], timeMatch[3], timeMatch[4]);
    const end = parseTime(timeMatch[5], timeMatch[6], timeMatch[7], timeMatch[8]);
    
    // Текст (убираем HTML теги)
    const text = lines.slice(2).join(' ').replace(/<[^>]*>/g, '');
    
    entries.push({ start, end, text });
  }
  
  return entries;
}

function parseTime(hours: string, minutes: string, seconds: string, milliseconds: string): number {
  return parseInt(hours) * 3600 + parseInt(minutes) * 60 + parseInt(seconds) + parseInt(milliseconds) / 1000;
}

function generateASS(subtitles: SubtitleEntry[], width: number, height: number): string {
  const centerX = Math.floor(width / 2);
  const posY = Math.floor(height * 0.85);
  const fontSize = Math.floor(height / 25);
  
  const header = `[Script Info]
Title: Generated ASS Subtitles
ScriptType: v4.00+
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.601
PlayResX: ${width}
PlayResY: ${height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,${fontSize},&H00FFFFFF,&H000000FF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,2,2,2,10,10,10,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events = subtitles.map(sub => {
    const startTime = formatASSTime(sub.start);
    const endTime = formatASSTime(sub.end);
    
    // Анимация появления текста (как в CapCut)
    const animatedText = `{\\fad(200,200)\\fscx100\\fscy100\\frz0\\pos(${centerX},${posY})\\an2}${sub.text}`;
    
    return `Dialogue: 0,${startTime},${endTime},Default,,0,0,0,,${animatedText}`;
  }).join('\n');
  
  return header + events;
}

function formatASSTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const centisecs = Math.floor((seconds % 1) * 100);
  
  return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${centisecs.toString().padStart(2, '0')}`;
}

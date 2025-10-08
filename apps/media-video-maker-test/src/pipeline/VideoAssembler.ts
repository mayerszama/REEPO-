import path from "path";
import { runFFmpeg } from "../utils/ffmpeg.js";
import { PlanInput } from "../types/plan.js";

export class VideoAssembler {
  private workDir: string;

  constructor(workDir: string) {
    this.workDir = workDir;
  }

  async assemble(
    videoPath: string,
    mixedAudioPath: string | null,
    assPath: string | undefined,
    input: PlanInput,
    voiceDuration?: number
  ): Promise<string> {
    const outputPath = path.join("/app/output", `final_${Date.now()}.${input.outputFormat}`);

    const args: string[] = ["-y", "-i", videoPath];
    
    if (mixedAudioPath) args.push("-i", mixedAudioPath);
    
    // Применяем субтитры если burnSubtitles=true И есть ass файл
    if (input.burnSubtitles && assPath) {
      const escapedPath = assPath.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
      args.push("-vf", `ass='${escapedPath}'`);
    }

    args.push("-map", "0:v:0");
    if (mixedAudioPath) {
      args.push("-map", "1:a:0", "-c:a", "copy");
    }

    args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", String(input.fps));
    if (voiceDuration) args.push("-t", String(voiceDuration));
    args.push("-avoid_negative_ts", "make_zero", outputPath);

    console.log(`🎬 FFmpeg: ${args.join(" ")}`);
    await runFFmpeg(args, this.workDir);
    return outputPath;
  }

  private buildAudioFilter(opts: {
    hasMusic: boolean;
    hasVoice: boolean;
    musicVolumeDb: number;
    ducking: any;
    musicInLabel: string;
    voiceInLabel: string;
  }): { chain: string; finalLabel: string } {
    const { hasMusic, hasVoice, musicVolumeDb, ducking, musicInLabel, voiceInLabel } = opts;

    if (!hasMusic && !hasVoice) return { chain: "", finalLabel: "" };
    if (!hasMusic && hasVoice) return { chain: "", finalLabel: voiceInLabel };
    if (hasMusic && !hasVoice) {
      return {
        chain: `${musicInLabel}volume=${musicVolumeDb}dB[aout]`,
        finalLabel: "[aout]",
      };
    }

    let chain = "";
    if (ducking.enabled) {
      chain = `${musicInLabel}volume=${musicVolumeDb}dB[music];`;
      chain += `[music]${voiceInLabel}sidechaincompress=`;
      chain += `threshold=${ducking.threshold}:ratio=${ducking.ratio}:`;
      chain += `attack=${ducking.attack}:release=${ducking.release}:`;
      chain += `level_sc=${ducking.musicDuckDb}[aout]`;
    } else {
      chain = `${musicInLabel}volume=${musicVolumeDb}dB[music];`;
      chain += `${voiceInLabel}[music]amix=inputs=2:duration=longest[aout]`;
    }

    return { chain, finalLabel: "[aout]" };
  }
}

import path from "path";
import { runFFmpeg } from "../utils/ffmpeg.js";
import { Ducking } from "../types/plan.js";

export class AudioMixerModule {
  private workDir: string;

  constructor(workDir: string) {
    this.workDir = workDir;
  }

  async mix(
    voicePath: string | null,
    musicPath: string | undefined,
    musicVolumeDb: number,
    ducking: Ducking,
    voiceDuration?: number
  ): Promise<string | null> {
    const hasMusic = !!musicPath;
    const hasVoice = !!voicePath;
    
    if (!hasMusic && !hasVoice) return null;
    
    const outputPath = path.join(this.workDir, "mixed_audio.aac");
    const args: string[] = ["-y"];

    if (hasMusic) args.push("-i", path.resolve(musicPath!));
    if (hasVoice) args.push("-i", voicePath!);

    const { chain, finalLabel } = this.buildAudioFilter({
      hasMusic,
      hasVoice,
      musicVolumeDb,
      ducking,
      musicInLabel: hasMusic ? "[0:a]" : "",
      voiceInLabel: hasVoice ? (hasMusic ? "[1:a]" : "[0:a]") : "",
      voiceDuration,
    });

    if (chain) args.push("-filter_complex", chain);

    if (finalLabel) {
      args.push("-map", finalLabel);
    } else if (hasVoice) {
      args.push("-map", "0:a");
    } else if (hasMusic) {
      args.push("-map", "0:a");
    }

    args.push("-c:a", "aac", "-b:a", "192k");
    if (voiceDuration) args.push("-t", String(voiceDuration));
    args.push("-shortest", outputPath);

    await runFFmpeg(args, this.workDir);
    return outputPath;
  }

  private buildAudioFilter(opts: {
    hasMusic: boolean;
    hasVoice: boolean;
    musicVolumeDb: number;
    ducking: Ducking;
    musicInLabel: string;
    voiceInLabel: string;
    voiceDuration?: number;
  }): { chain: string; finalLabel: string } {
    const { hasMusic, hasVoice, musicVolumeDb, ducking, musicInLabel, voiceInLabel, voiceDuration } = opts;

    if (!hasMusic && !hasVoice) return { chain: "", finalLabel: "" };
    if (!hasMusic && hasVoice) return { chain: "", finalLabel: voiceInLabel };
    if (hasMusic && !hasVoice) {
      let chain = `${musicInLabel}volume=${musicVolumeDb}dB`;
      if (voiceDuration) chain += `,aloop=loop=-1:size=2e+09,atrim=0:${voiceDuration}`;
      chain += "[aout]";
      return { chain, finalLabel: "[aout]" };
    }

    let chain = "";
    if (ducking.enabled) {
      chain = `${musicInLabel}aloop=loop=-1:size=2e+09,volume=${musicVolumeDb}dB[music];`;
      chain += `[music]${voiceInLabel}sidechaincompress=`;
      chain += `threshold=${ducking.threshold}:ratio=${ducking.ratio}:`;
      chain += `attack=${ducking.attack}:release=${ducking.release}:`;
      chain += `level_sc=${ducking.musicDuckDb}[aout]`;
    } else {
      chain = `${musicInLabel}aloop=loop=-1:size=2e+09,volume=${musicVolumeDb}dB[music];`;
      chain += `${voiceInLabel}[music]amix=inputs=2:duration=shortest[aout]`;
    }

    return { chain, finalLabel: "[aout]" };
  }
}

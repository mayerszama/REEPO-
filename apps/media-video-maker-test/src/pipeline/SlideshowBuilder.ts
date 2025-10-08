import path from "path";
import { PlanInput } from "../types/plan.js";
import { buildSlidesVideo } from "./ConcatPlanBuilder.js";

export class SlideshowBuilder {
  private workDir: string;

  constructor(workDir: string) {
    this.workDir = workDir;
  }

  async build(input: PlanInput, voiceDuration?: number): Promise<string> {
    console.log(`🎬 Создание слайдшоу...`);
    const slidesPath = await buildSlidesVideo(input, this.workDir, voiceDuration);
    console.log(`✅ Слайдшоу создано: ${slidesPath}`);
    return slidesPath;
  }
}

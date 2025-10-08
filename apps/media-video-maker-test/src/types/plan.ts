import { z } from "zod";

/** Фото/видео-элемент таймлайна */
export const MediaFileSchema = z.object({
  id: z.string(),
  src: z.string(),
  type: z.enum(["photo", "video"]).default("photo"),
  durationSec: z.number().optional(),
  trimStart: z.number().optional(),
  trimEnd: z.number().optional(),
  group: z.string().optional(),
});
export type MediaFile = z.infer<typeof MediaFileSchema>;

/** Опции дукинга музыки под голос */
export const DuckingSchema = z.object({
  enabled: z.boolean().default(true),
  musicDuckDb: z.number().default(8),
  threshold: z.number().default(0.05),
  ratio: z.number().default(8),
  attack: z.number().default(5),
  release: z.number().default(250),
});
export type Ducking = z.infer<typeof DuckingSchema>;

/** Провайдер TTS или внешний файл озвучки */
export const TTSOptionsSchema = z.object({
  provider: z.enum(["kokoro", "openai", "none"]).default("none"),
  endpoint: z.string().optional(),
  voice: z.string().default("alloy"),
  model: z.string().default("gpt-4o-mini-tts"),
  format: z.enum(["mp3", "wav"]).default("mp3"),
  speed: z.number().default(1.0),
  pitch: z.number().min(-2).max(2).default(0).optional(),
  cleanAudio: z.boolean().default(false).optional(),
});
export type TTSOptions = z.infer<typeof TTSOptionsSchema>;

/** Стили субтитров (ASS/libass force_style) */
export const SubtitleStyleSchema = z.object({
  font: z.string().optional(),
  size: z.number().optional(),
  color: z.string().optional(),
  background: z.string().optional(),
  outline: z.object({
    enabled: z.boolean().default(true),
    width: z.number().default(2),
    color: z.string().default("#000000"),
  }).optional(),
  alignment: z.enum(["top", "bottom"]).optional(),
  marginV: z.number().optional(),
});
export type SubtitleStyle = z.infer<typeof SubtitleStyleSchema>;

/** Overlay элементы */
const PositionSchema = z.object({
  x: z.number(),
  y: z.number(),
  anchor: z
    .enum([
      "top-left",
      "top",
      "top-right",
      "left",
      "center",
      "right",
      "bottom-left",
      "bottom",
      "bottom-right",
    ])
    .optional(),
});

const TextOverlayStyleSchema = z.object({
  font: z.string().optional(),
  size: z.number().optional(),
  color: z.string().optional(),
  background: z.string().optional(),
  outlineWidth: z.number().optional(),
});

const RectShapeSchema = z.object({
  w: z.number().optional(),
  h: z.number().optional(),
  color: z.string().optional(),
  thickness: z.number().optional(),
  fillOpacity: z.number().min(0).max(1).optional(),
});

const CircleShapeSchema = z.object({
  radius: z.number().optional(),
  color: z.string().optional(),
  thickness: z.number().optional(),
  fillOpacity: z.number().min(0).max(1).optional(),
});

const ArrowShapeSchema = z.object({
  x1: z.number(),
  y1: z.number(),
  x2: z.number(),
  y2: z.number(),
  color: z.string().optional(),
  thickness: z.number().optional(),
  headSize: z.number().optional(),
});

export const OverlayItemSchema = z.object({
  target: z.enum(["top", "bottom", "custom", "rect", "circle", "arrow"]),
  text: z.string().optional(),
  startSec: z.number().default(0),
  endSec: z.number().default(0),
  position: PositionSchema.optional(),
  style: TextOverlayStyleSchema.optional(),
  shape: z.union([RectShapeSchema, CircleShapeSchema, ArrowShapeSchema]).optional(),
});
export type OverlayItem = z.infer<typeof OverlayItemSchema>;

/** Эффекты Этап 3 */
const ZoomEffectSchema = z.object({
  kind: z.literal("zoom"),
  startSec: z.number().default(0),
  endSec: z.number().default(0),
  params: z.object({
    scale: z.number().default(1.1),
    duration: z.number().default(2),
    start: z.number().default(0),
    startScale: z.number().default(1.0),
    endScale: z.number().default(1.2),
    cx: z.number().default(0.5), // 0..1 (нормированные координаты центра)
    cy: z.number().default(0.5),
  }),
});

const FadeEffectSchema = z.object({
  kind: z.literal("fade"),
  startSec: z.number().default(0),
  endSec: z.number().default(0),
  params: z.object({
    type: z.enum(["in", "out"]),
    duration: z.number().default(1),
    start: z.number().default(0)
  }),
});
const VhsEffectSchema = z.object({
  kind: z.literal("vhs"),
  startSec: z.number().default(0),
  endSec: z.number().default(0),
  params: z.object({
    noise: z.number().default(20), // 5..40
    chroma: z.number().default(2), // 0..5
    contrast: z.number().default(1.05),
    saturation: z.number().default(1.15),
  }).optional(),
});
const RetroEffectSchema = z.object({
  kind: z.literal("retro"),
  startSec: z.number().default(0),
  endSec: z.number().default(0),
  params: z.object({
    vignette: z.number().default(Math.PI / 5),
    grain: z.number().default(5),
    saturation: z.number().default(0.95),
    contrast: z.number().default(1.05),
    gamma: z.number().default(0.98),
  }).optional(),
});
const CustomEffectSchema = z.object({
  kind: z.literal("custom"),
  startSec: z.number().default(0),
  endSec: z.number().default(0),
  filter: z.string(), // произвольная ffmpeg-цепочка с enable='between(t,...)'
});

export const EffectItemSchema = z.discriminatedUnion("kind", [
  ZoomEffectSchema,
  FadeEffectSchema,
  VhsEffectSchema,
  RetroEffectSchema,
  CustomEffectSchema,
]);
export type EffectItem = z.infer<typeof EffectItemSchema>;

export const PlanInputSchema = z.object({
  files: z.array(MediaFileSchema).nonempty(),
  music: z.string().optional(),

  width: z.number().default(1080),
  height: z.number().default(1920),
  fps: z.number().default(30),
  durationPerPhoto: z.number().default(2.0),
  outputFormat: z.enum(["mp4", "mov"]).default("mp4"),

  voiceFile: z.string().optional(),
  tts: TTSOptionsSchema.optional(),
  ttsText: z.string().optional(),

  transcribeAudio: z.boolean().default(false),
  burnSubtitles: z.boolean().default(false),

  musicVolumeDb: z.number().default(-6),
  ducking: DuckingSchema.default({
    enabled: true,
    musicDuckDb: 8,
    threshold: 0.05,
    ratio: 8,
    attack: 5,
    release: 250,
  }),

  overlays: z.array(OverlayItemSchema).optional(),
  subtitleStyle: SubtitleStyleSchema.optional(),

  groups: z.array(z.object({ group: z.string(), durationSec: z.number() })).optional(),
  effects: z.array(EffectItemSchema).optional(),
  
  // Новые поля для расширенных эффектов
  videoOverlays: z.array(z.object({
    type: z.literal("effect"),
    file: z.string(),
    blendMode: z.enum(["overlay", "screen", "multiply", "softlight", "hardlight", "lighten", "darken", "add", "subtract"]).default("overlay"),
    start: z.number(),
    end: z.number(),
    opacity: z.number().min(0).max(1).default(1.0),
    position: z.enum(["top", "bottom", "center", "left", "right"]).default("center"),
    scale: z.number().min(0.1).max(3).default(1.0),
    rotation: z.number().default(0)
  })).optional(),
  
  textOverlays: z.array(z.object({
    type: z.literal("text"),
    text: z.string(),
    font: z.string().default("Arial"),
    size: z.number().min(12).max(72).default(24),
    color: z.string().default("#FFFFFF"),
    background: z.string().default("transparent"),
    position: z.enum(["top", "bottom", "center", "left", "right"]).default("center"),
    start: z.number(),
    end: z.number(),
    animation: z.enum(["fade_in", "fade_out", "slide_up", "slide_down", "slide_left", "slide_right", "zoom_in", "zoom_out", "typewriter", "bounce", "shake"]).optional()
  })).optional(),
  
  lut: z.object({
    file: z.string(),
    intensity: z.number().min(0).max(1).default(0.7)
  }).optional(),
  
  webhook: z.object({
    url: z.string()
  }).optional()
});
export type PlanInput = z.infer<typeof PlanInputSchema>;

export type JobStatus =
  | { id: string; state: "queued"; progress: number }
  | { id: string; state: "running"; progress: number; message?: string }
  | { id: string; state: "done"; output: string; srt?: string; vtt?: string }
  | { id: string; state: "error"; error: string };

/** Совместимость со старым импортом `Overlay` */
export type Overlay = OverlayItem;

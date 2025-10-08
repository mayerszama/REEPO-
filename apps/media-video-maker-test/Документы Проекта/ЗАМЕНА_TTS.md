# ОТЧЕТ О СУЩЕСТВУЮЩИХ ПРОБЛЕМАХ МУЛЬТИМЕДИА ПАЙПЛАЙНА

**Версия**: v1.0
**Дата**: 2025-10-08
**Статус**: Активный

---

## 🎯 Цель (20 слов)
Документировать существующие проблемы в мультимедиа пайплайне без предложений по исправлению.

---

## ❌ Текущие проблемы (факты)
1. Текстовый оверлей: Invalid file index [1:v]drawtext.
2. Zoom эффект: Undefined constant or missing '(' in zoompan выражение.
3. TTS+субтитры: TTS не применен, субтитры не прожжены, hasVoice:false, hasSubtitlesBurned:false.
4. VoiceFile+субтитры: fetch failed.
5. VHS+текст+зум: ошибка zoompan и blend.
6. Комбо: ошибка zoompan.

---

## 📋 Важные элементы проекта (сохранить)
- **Архитектура**: MCP как центральный диспетчер, параллельная обработка компонентов.
- **Сервисы**: Kokoro TTS (порт 8081), MCP Server (порт 5123), Media API (порт 4123).
- **Модули**: MediaCreator, ConcatPlanBuilder, EffectRenderer, OverlayRenderer, VideoAssembler.
- **Конфигурация**: TypeScript, FFmpeg, n8n интеграция.
- **Файлы**: src/, dist/, assets/, output/, Документы Проекта/.
- **Логика**: Длительность видео = длительность озвучки.
- **Валидация**: PostRenderValidator, QA модули.
- **Безопасность**: Ограничения на размеры файлов, MIME типы.


---

## 🔗 Связи с другими документами
- **PROJECT_MANIFEST.md**: Основной манифест, логика работы
- **ARCHITECTURE.md**: Полная архитектура, модули, потоки данных
- **DESIGN_SPEC.md**: Спецификация дизайна, цвета, шрифты
- **PROJECT_STATE.md**: Карта сервисов, порты, API
- **АКТУАЛЬНОСТЬ.md**: Журнал работы ИИ, история исправлений

---

## 📁 Пути файлов для переписывания кода
- **TTS сервисы**: `media-video-maker-test/src/audio/TTSService.ts`, `media-video-maker-test/src/services/KokoroService.ts`
- **Субтитры**: `media-video-maker-test/src/subtitles/SRTtoASS.ts`, `media-video-maker-test/src/subtitles/SubtitlesStyler.ts`, `media-video-maker-test/src/pipeline/SubtitleRenderer.ts`
- **Модули пайплайна**: `media-video-maker-test/src/pipeline/MediaCreator.ts`, `media-video-maker-test/src/pipeline/ConcatPlanBuilder.ts`, `media-video-maker-test/src/pipeline/EffectRenderer.ts`, `media-video-maker-test/src/pipeline/OverlayRenderer.ts`, `media-video-maker-test/src/pipeline/VideoAssembler.ts`
- **Аудио миксер**: `media-video-maker-test/src/pipeline/AudioMixerModule.ts`
---

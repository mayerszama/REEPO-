# ТЕХНИЧЕСКОЕ ЗАДАНИЕ ДЛЯ SONNET 4.5 — ПОЛНЫЙ ФУНКЦИОНАЛ ВИДЕО (V3)

Версия: 1.0  
Дата: 2025-10-05  
Статус: ФУНКЦИИ НЕ ПРИМЕНЯЮТСЯ В ФИНАЛЕ (НУЖНА ПОЧИНКА)

---

## 🎯 Цель
Обеспечить РЕАЛЬНУЮ работу всех функций в финальном видео:
- Озвучка (Kokoro TTS) + музыка с ducking (единый аудио‑трек)
- Субтитры (Whisper SRT → ASS → burn)
- Текстовые оверлеи (позиции, стиль)
- Видео‑оверлеи/эффекты (VHS, и т.п.)
- Базовые анимации: zoom in/out, fade in/out

---

## 🔧 Файлы для правок (ТОЛЬКО эти)
- `/root/media-video-maker-test/src/pipeline/VideoAssembler.ts`
- `/root/media-video-maker-test/src/pipeline/AudioMixerModule.ts`
- `/root/media-video-maker-test/src/pipeline/SlideshowBuilder.ts`
- `/root/media-video-maker-test/src/pipeline/EffectRenderer.ts`
- `/root/media-video-maker-test/src/pipeline/OverlayRenderer.ts`
- `/root/media-video-maker-test/src/services/KokoroService.ts`
- `/root/media-video-maker-test/src/services/WhisperService.ts`
- `/root/media-video-maker-test/src/subtitles/SRTtoASS.ts`
- `/root/media-video-maker-test/src/server/mcp-server.ts`

Создавать новые файлы: ЗАПРЕЩЕНО (кроме правок уже созданного валидатора при необходимости).

---

## ✅ Задачи (что сделать)
1) TTS (KokoroService.ts)
- Возвращать `voice.wav` в `workDir`. При отсутствии текста — null.

2) Музыка + ducking (AudioMixerModule.ts)
- На вход: `voice.wav` (если есть), `music` (путь), настройки ducking.
- На выход: `mixed_audio.aac` (или корректный filter_complex). Обязательно если есть voice или music.

3) Субтитры (WhisperService.ts, SRTtoASS.ts)
- Из `voice.wav` → `subs.srt`, затем `subs.ass`. Вернуть пути.

4) Эффекты (EffectRenderer.ts)
- Реализовать zoom in/out, fade in/out применением filter_complex к `slides.mp4`.
- Возвращать `slides_with_effects.mp4`.

5) Текстовые/видео‑оверлеи (OverlayRenderer.ts)
- Наложить на входное видео (effects-выход). Вернуть `slides_with_overlays.mp4`.

6) Финальная сборка (VideoAssembler.ts)
- Вход видео: `slides_with_overlays.mp4` если есть, иначе `slides.mp4`/`slides_with_effects.mp4`.
- Субтитры: если есть `subs.ass` и `burnSubtitles=true` → добавить `-vf ass=...` (экранирование `:`).
- Аудио: если есть `mixed_audio.aac` → добавить `-i` и `-map 0:v:0 -map 1:a:0 -c:v libx264 -c:a aac -b:a 192k`.
- Вернуть путь к `final_*.mp4`.

7) Интеграция (mcp-server.ts)
- После сборки записать в статус пути к: `voice.wav`, `subs.srt`, `subs.ass`, `slides_with_effects.mp4`, `slides_with_overlays.mp4`, `mixed_audio.aac`, `final_*.mp4`.
- Если включено, но файла/шага нет — добавить в `status.missing[]` соответствующую метку: `tts`, `music`, `subtitles`, `textOverlays`, `videoOverlays`, `effects`.

---

## 🧪 Критерии готовности (проверяю я)
- Финал: h264+AAC, длительность соответствует плану.
- Озвучка/музыка слышны (единая аудио‑дорожка).
- Субтитры жжёные (видны в кадре).
- Текстовые оверлеи видны в заданные интервалы.
- Эффекты зум/фейд визуально присутствуют.
- Статус содержит `missing[]` только если что‑то действительно отсутствует.

---

## 📏 Жёсткие правила (Sonnet 4.5)
- НЕ анализировать код вне указанных файлов.
- НЕ искать пути — использовать только перечисленные.
- НЕ тестировать — тесты выполняю я.
- НЕ менять `dist/`, зависимости, окружение.
- НЕ создавать новые файлы (кроме правок валидатора при необходимости).
- Минимальные диффы, без форматирования несвязанного кода.
- Ответ ≤ 50 токенов, максимум 10 слов, только код/дифф.
- Если шаг невозможен — выставь `status.missing[]` и продолжай.

---

## 📎 Справка
- Манифест: `/root/media-video-maker-test/Документы Проекта/PROJECT_MANIFEST.md`
- Ассеты: `/root/media-video-maker-test/assets/CRIME_MATERIAL/`, музыка: `/root/media-video-maker-test/assets/crime_music.mp3`

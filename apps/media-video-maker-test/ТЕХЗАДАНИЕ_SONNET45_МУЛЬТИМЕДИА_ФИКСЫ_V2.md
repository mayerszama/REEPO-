# ТЕХНИЧЕСКОЕ ЗАДАНИЕ ДЛЯ SONNET 4.5 — МУЛЬТИМЕДИА ФИКСЫ V2

Версия: 1.0  
Дата: 2025-10-05  
Статус: ВИДЕО = ТОЛЬКО СЛАЙДШОУ (НЕТ TTS/МУЗЫКИ/САБОВ/ЖЖЁНЫХ САБОВ/ЛОГ-ОТЧЁТА)

---

## 🎯 Цель
Сделать так, чтобы финальный ролик СТАБИЛЬНО содержал:
- озвучку (TTS Kokoro) + фоновую музыку с ducking (один общий аудио‑трек)
- жжёные субтитры (Whisper SRT → ASS → -vf ass)
- текстовые и видео‑оверлеи в видео‑треке
- post_validation.json с отчётом и status.missing[] при отсутствии компонентов

---

## 🔍 Констатация (по последнему job `job_9fd4aa97-…`)
- Есть: `slides.mp4`, `slides_with_overlays.mp4` (только видео) — OK
- НЕТ: `voice.wav/mp3`, `*.srt`, `*.ass`, `post_validation.json` — отсутствуют
- Вывод: TTS/сабы/жжёные сабы/аудио‑микс не попадают в финал; валидатор не вызван; status.missing[] не заполнен

---

## 🔧 Файлы для правок (ТОЛЬКО эти пути)
- `/root/media-video-maker-test/src/pipeline/AudioMixerModule.ts`
- `/root/media-video-maker-test/src/pipeline/VideoAssembler.ts`
- `/root/media-video-maker-test/src/services/KokoroService.ts`
- `/root/media-video-maker-test/src/services/WhisperService.ts`
- `/root/media-video-maker-test/src/subtitles/SRTtoASS.ts`
- `/root/media-video-maker-test/src/server/mcp-server.ts`
- `/root/media-video-maker-test/src/qa/PostRenderValidator.ts`

---

## ✅ Задачи (сделать без отклонений)
1) TTS (KokoroService.ts)
- Гарантировать генерацию озвучки в `workDir` → вернуть путь к `voice.wav` или `voice.mp3`.
- В случае отсутствия `tts.text` — вернуть null, но пометить в статусе позже как missing.

2) Субтитры (WhisperService.ts, SRTtoASS.ts)
- Из `voice.*` получить `subs.srt` (Whisper) → затем `subs.ass` (convertSRTtoASS). Вернуть пути. Если нет `voice.*` — пропуск, далее missing.

3) Аудио‑микс (AudioMixerModule.ts)
- На вход: `music` (путь/URL уже загружен), `voice.*`, настройки ducking.
- На выход: один файл `mixed_audio.aac` или filter_complex + корректные labels.
- Если есть voice и/или music — результат обязателен; иначе null.

4) Финальная сборка (VideoAssembler.ts)
- База входа: `slides_with_overlays.mp4` если есть, иначе `slides.mp4`.
- Если есть `subs.ass` и `burnSubtitles=true` → добавить `-vf ass=...` (экранировать `:`).
- Подключить аудио: если есть `mixed_audio` → `-i mixed_audio` и `-map 0:v:0 -map 1:a:0 -c:v libx264 -c:a aac -b:a 192k`.
- Если аудио нет — финал без аудио, но позже missing.audio=true.
- Вернуть путь к `final_*.mp4`.

5) Валидатор (PostRenderValidator.ts, mcp-server.ts)
- После сборки вызвать валидатор на финальном видео, сформировать `/app/output/job_[ID]/post_validation.json` с полями: hasVoice, hasMusic, hasSubtitlesBurned, hasTextOverlaysApplied (по факту использования -vf ass записи и путей), hasVideoOverlaysApplied, streamsSummary.
- В `mcp-server.ts` обновить `jobStatuses`: добавить `postValidationPath`, и сформировать `missing[]` по итогам валидатора (например, нет voice → "tts", нет музыки → "music", нет жжёных сабов → "subtitles", нет текстовых/видео‑оверлеев в финале → соответствующие метки).

6) Статус (mcp-server.ts)
- В статусе хранить пути всех ключевых артефактов job: `voice.*`, `subs.srt`, `subs.ass`, `slides_with_overlays.mp4`, `mixed_audio.*`, `final_*.mp4`, `post_validation.json`.

---

## 🧪 Критерии готовности (проверяю я)
- Финал содержит видео h264 + аудио aac; длительность ≈60 сек.
- `post_validation.json` существует и отражает включённые опции: hasVoice, hasMusic, hasSubtitlesBurned, hasTextOverlaysApplied, hasVideoOverlaysApplied.
- `status.missing[]` пуст при полном составе; иначе содержит ровно отсутствующие компоненты.

---

## 📏 Строгие правила (для Sonnet 4.5)
- НЕ анализировать — сразу править указанные файлы.
- НЕ искать — использовать только пути выше.
- НЕ тестировать — тесты выполняю я.
- НЕ трогать `dist/`, окружение и зависимости.
- НЕ переименовывать/перемещать файлы; новые файлы — запрещены (кроме доработки указанного валидатора).
- Минимальные диффы; без форматирования несвязанного кода.
- Ответ ≤ 50 токенов, максимум 10 слов, только код/дифф.
- Если шаг невозможен — выставить `missing[]` и продолжить.

---

## 📎 Справка
- Манифест: `/root/media-video-maker-test/Документы Проекта/PROJECT_MANIFEST.md`
- Ассеты: `/root/media-video-maker-test/assets/CRIME_MATERIAL/`, музыка: `/root/media-video-maker-test/assets/background_music.mp3`

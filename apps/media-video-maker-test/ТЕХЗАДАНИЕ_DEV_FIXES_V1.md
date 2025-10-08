# ТЕХЗАДАНИЕ ДЛЯ РАЗРАБОТЧИКА — ПРИОРИТЕТНЫЕ ФИКСЫ ПРОЕКТА

Версия: 1.0  
Дата: 2025-10-06  
База: PROJECT_MANIFEST.md, ARCHITECTURE.md, PROJECT_STATE.md, АКТУАЛЬНОСТЬ.md, DESIGN_SPEC.md

Правило Sonnet 4.5: только перечисленные файлы, минимальные диффы, без «сканирования всего». Каждая задача содержит: проблема → как должно быть → файлы → минимальные шаги → команды проверки → критерии принятия.

## Жёсткие правила для разработчика (экономия токенов)
- Не анализировать проект целиком. Работать только с файлами из задач выше.
- Не проводить самостоятельные тесты и бенчмарки. Тесты выполняет заказчик.
- Любой ответ ≤ 800 символов. Только факты: что изменено и почему.
- Показывать только минимальные диффы без форматирования несвязанных строк.
- Не менять публичные API/форматы JSON, если задача не про это.
- Не добавлять зависимости и не менять конфигурации окружения.
- Не создавать новые файлы, кроме явно перечисленных в задачах.
- Если шаг невозможен — указать причину и продолжить следующие пункты (оставить метку missing).

## Обязательная отчётность в АКТУАЛЬНОСТЬ.md
- После каждого выполненного пункта добавить запись в `Документы Проекта/АКТУАЛЬНОСТЬ.md` (в конец).
- Формат записи:
```
### [YYYY-MM-DD HH:MM:SS UTC] Разработчик (Sonnet 4.5):
**✅ Что сделано:**
- Коротко (1–3 пункта)

**❌ Что не работает:**
- Если есть, кратко

**📝 Следующие шаги:**
- Что делать дальше
```
- Указывать точные пути изменённых файлов и где лежит результат (если есть артефакты).

## 0. Общие ограничения (важно)
- Редактировать только: `src/pipeline/VideoAssembler.ts`, `src/pipeline/AudioMixerModule.ts`, `src/pipeline/SlideshowBuilder.ts`, `src/pipeline/EffectRenderer.ts`, `src/pipeline/OverlayRenderer.ts`, `src/services/KokoroService.ts`, `src/services/WhisperService.ts`, `src/subtitles/SRTtoASS.ts`, `src/server/mcp-server.ts`, `src/utils/ffmpeg.ts`, `src/utils/ffprobe.ts`, `src/types/plan.ts`.
- Не трогать: `dist/`, публичные API без явной необходимости, зависимости.
- Выводить только минимальные правки с пояснением «почему».

---

## P1. Очередь задач и статусы (Media API) «Задача не найдена»
**Проблема**: после создания задач статус теряется; `/api/status/:id` 404; SSE пустой.  
**Как должно быть**: состояние хранится до завершения; GET статус/список стабилен; SSE шлет прогресс.  
**Файлы**: `src/server/mcp-server.ts`, `src/pipeline/MediaCreator.ts` (если есть), `src/types/plan.ts`, `src/utils/id.ts`.
**Мини-правки**:
1) В `mcp-server.ts` ввести единую `Map<string, JobStatus>` на модульном уровне, не в обработчиках.  
2) При старте задачи — `state=queued`; при каждом этапе — обновлять `progress` и `artifacts` (пути).  
3) Добавить/проверить эндпоинты: `GET /api/status/:id`, `GET /api/jobs`.  
4) SSE: убедиться, что `sendEvent('job', {...})` вызывается на каждом этапе.
**Команды**: 
```bash
curl -s http://127.0.0.1:5123/mcp/sse | head -n 5
curl -s http://127.0.0.1:4123/api/jobs | jq length
```
**Критерии**: статус не пропадает; SSE выдает события прогресса; список задач возвращается.

## P1. Длительность и обрезка (voiceDuration задает финал)
**Проблема**: аудио/видео не подгоняются под TTS; встречается 120s аудио при 8s видео.  
**Как должно быть**: финальное видео длится ровно `voiceDuration`; музыка ducking; обрезка/паддинг корректные.  
**Файлы**: `src/pipeline/AudioMixerModule.ts`, `src/pipeline/VideoAssembler.ts`, `src/utils/ffprobe.ts`.
**Мини-правки**:
1) Получать `voiceDuration` через ffprobe.  
2) В `AudioMixerModule` применять `atrim`/`aloop` и `sidechaincompress` с `-shortest`.  
3) В `VideoAssembler` финальный `-t voiceDuration` только если база длиннее; иначе — паддинг видео/музыки. 
**Команды**:
```bash
ffprobe -v error -show_entries format=duration out/final.mp4
```
**Критерии**: длительность финала == длительности TTS (±0.05s).

## P1. Субтитры SRT→ASS→burn
**Проблема**: ASS создается, но не применяется; ошибки экранирования фильтра.  
**Как должно быть**: SRT генерируется из `voice.wav`, конвертация в ASS, наложение через `-vf ass=...`.  
**Файлы**: `src/services/WhisperService.ts`, `src/subtitles/SRTtoASS.ts`, `src/pipeline/VideoAssembler.ts`.
**Мини-правки**:
1) Whisper: сохранять `subs.srt` в рабочем каталоге job.  
2) `SRTtoASS`: генерировать валидный `PlayResX/PlayResY`, стили из DESIGN_SPEC; экранировать `\, :` в путях.  
3) `VideoAssembler`: добавлять `-vf "ass=<escapedAssPath>"` в финал при `burnSubtitles=true`.
**Команды**:
```bash
ffmpeg -y -i slides.mp4 -vf "ass=subs.ass" -f null -
```
**Критерии**: субтитры видны, центрированы по стилю, без ошибок libass.

## P1. ConcatPlanBuilder: «moov atom not found»
**Проблема**: поврежденный `slides.mp4`.  
**Как должно быть**: корректный concat через `concat demuxer` или фильтр, с `-movflags +faststart`.  
**Файлы**: `src/pipeline/SlideshowBuilder.ts`, `src/utils/ffmpeg.ts`.
**Мини-правки**:
1) Перейти на concat demuxer: сгенерировать `concat_list.txt` (absolute paths).  
2) Рендерить `slides.mp4` с `-pix_fmt yuv420p -movflags +faststart`.
**Команды**: `ffmpeg -f concat -safe 0 -i concat_list.txt -c:v libx264 slides.mp4`  
**Критерии**: `ffprobe` не показывает ошибок; длительность = сумме клипов/фото таймингов.

## P2. Endpoints Media API отсутствуют/ломаются
**Проблема**: `GET /api/capabilities`, `/health`, `/api/jobs` отсутствуют или 404.  
**Как должно быть**: базовые эндпоинты доступны.  
**Файлы**: `src/media-server.ts` (или `src/server/rest.ts`).
**Мини-правки**: добавить хендлеры, возвращающие статусы/возможности (жестко закодированные значения ок).  
**Команды**: `curl http://127.0.0.1:4123/api/capabilities`  
**Критерии**: 200 OK, валидный JSON.

## P2. SSE/Webhooks стабильность
**Проблема**: SSE не отдает события.  
**Как должно быть**: при каждом этапе отправка event: job с прогрессом.  
**Файлы**: `src/server/mcp-server.ts`.  
**Мини-правки**: единый список подписчиков; heartbeat каждые 15s; try/catch при записи.  
**Критерии**: `curl -N /mcp/sse` показывает прогресс до 100.

## P2. Автоочистка временных файлов (2.1GB мусора)
**Проблема**: job_* не удаляются.  
**Как должно быть**: по `done|error` — удалять `processing/`, хранить `output/` и мини-логи.  
**Файлы**: `src/server/mcp-server.ts`, `src/utils/fs.ts`.  
**Мини-правки**: `cleanupJob(jobDir)` с белым списком.  
**Критерии**: после 10 задач прирост диска минимален.

## P2. FileDownloader: URL валидация/изоляция
**Проблема**: риск некорректных MIME и размеров.  
**Как должно быть**: только http/https, проверка Content-Type/Length, лимиты, загрузка в `assets/downloads/*`.  
**Файлы**: `src/services/FileDownloader.ts`.  
**Критерии**: ошибки на недопустимых URL, корректные пути загрузки.

## P3. Эффекты и оверлеи (порядок наложения)
**Проблема**: смешение слоев нарушает дизайн.  
**Как должно быть**: порядок: база → видео-оверлеи (blend) → текст → субтитры.  
**Файлы**: `src/pipeline/EffectRenderer.ts`, `src/pipeline/OverlayRenderer.ts`, `src/pipeline/VideoAssembler.ts`.  
**Критерии**: визуально соответствует DESIGN_SPEC.

## P3. KokoroService: возврат voice.wav и длительности
**Проблема**: непредсказуемые форматы.  
**Как должно быть**: всегда `voice.wav` 48k stereo + `durationSec`.  
**Файлы**: `src/services/KokoroService.ts`, `src/utils/ffprobe.ts`.  
**Критерии**: ffprobe duration > 0, формат WAV.

## P1. Kokoro TTS — «живой» голос (естественная речь)
**Проблема**: текущее TTS звучит «роботом» (монотонность, артефакты).  
**Как должно быть**: естественная интонация, паузы, стабильно 48k stereo, без кликов/шумов.  
**Файлы**: `src/services/KokoroService.ts`, `src/pipeline/AudioMixerModule.ts` (только параметры микса), `src/utils/ffprobe.ts`.  
**Мини-правки (минимальные диффы):**
1) `KokoroService.ts`: добавить опции просодии (скорость 0.95–1.05, pitch ±1 semitone, energy нормализация), поддержку пауз `<break ms=...>` → вставка тишины в WAV.  
2) Принудительная нормализация: `ffmpeg -ar 48000 -ac 2 -sample_fmt s16` (без изменения контента).  
3) Лёгкий де-эссер/шумопонижение через `afftdn` (мягкий порог), опционально `cleanAudio=true`.  
4) Возвращать `durationSec` (ffprobe) и метаданные (speed, pitch, style) в `artifacts`.  
5) `AudioMixerModule.ts`: ducking ratio 6–8, release 300–500ms для плавности.
**Команды проверки:**
```bash
ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 voice.wav
ffmpeg -y -i voice.wav -af "astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level" -f null -
```
**Критерии**:
- Формат: WAV 48k stereo; без клипов.
- Естественные паузы; без металлических артефактов.
- Ducking не «пампит», голос читаем.

## P3. WhisperService: стабильный SRT
**Проблема**: разночтения форматов.  
**Как должно быть**: `subs.srt` c корректной кодировкой UTF-8.  
**Файлы**: `src/services/WhisperService.ts`.  
**Критерии**: ffmpeg `subtitles=subs.srt` работает без ошибок.

---

## Пример отчета (для каждого MR)
1) Диагноз: две слова.  
2) Diff: минимальные изменения по файлам.  
3) Команды: запуск/проверка.  
4) Результат: точные пути артефактов.  
5) Критерии: список OK/Not OK.

## Порядок выполнения (этапы)
1) P1: Очередь/статусы/SSE.  
2) P1: Duration/trim + AudioMixer.  
3) P1: SRT→ASS→burn.  
4) P1: ConcatPlanBuilder.  
5) P2: Endpoints Health/Capabilities/Jobs.  
6) P2: Cleanup.  
7) P2: FileDownloader.  
8) P3: Эффекты/оверлеи порядок.  
9) P3: KokoroService/WhisperService стабильность.

---

## Быстрые команды проверки
```bash
curl -s http://127.0.0.1:4123/api/ping
curl -s http://127.0.0.1:5123/mcp/ping
timeout 3 curl -Ns http://127.0.0.1:5123/mcp/sse | head -n 5
ffprobe -v error -show_entries format=duration out/final.mp4
```

## Ожидаемый итог
- Финал: h264+AAC, длительность = TTS, субтитры burn-in, верный порядок слоев, стабильные статусы и SSE, автоочистка.



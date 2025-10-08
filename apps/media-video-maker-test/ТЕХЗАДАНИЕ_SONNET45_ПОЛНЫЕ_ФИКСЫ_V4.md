# ТЕХЗАДАНИЕ (Sonnet 4.5) — Полные фиксы по актуальному состоянию

Версия: 4.0  
Дата: 2025-10-06  
Источник фактов: АКТУАЛЬНОСТЬ.md (последние записи), PROJECT_MANIFEST.md, ARCHITECTURE.md, PROJECT_STATE.md

Жёсткие правила (экономия токенов):
- Только перечисленные файлы; без новых зависимостей; без тестов от разработчика.
- Ответ ≤ 800 символов: диагноз, минимальный diff, команды проверки, пути артефактов.
- Мини‑диффы: править ровно место бага, не форматировать остальное, публичные API не менять без надобности.
- После каждого пункта — запись в `Документы Проекта/АКТУАЛЬНОСТЬ.md` по шаблону.

Рабочие файлы (только эти):
`src/server/mcp-server.ts`, `src/media-server.ts` (или `src/server/rest.ts`), `src/pipeline/{MediaCreator.ts,VideoAssembler.ts,AudioMixerModule.ts,SlideshowBuilder.ts,EffectRenderer.ts,OverlayRenderer.ts}`, `src/services/{KokoroService.ts,WhisperService.ts,FileDownloader.ts}`, `src/subtitles/SRTtoASS.ts`, `src/utils/{ffmpeg.ts,ffprobe.ts,fs.ts,id.ts}`, `src/types/plan.ts`.

---

## P1 — Очередь/Статусы/SSE (критично)
Факты: /api/status пусто; /api/jobs 404; SSE без событий.  
Как должно быть: стабильные статусы, список задач, SSE прогресс.  
Файлы: `mcp-server.ts`, `MediaCreator.ts` (если есть), `types/plan.ts`.
Шаги (минимальные диффы):
1) Ввести модульную `Map<string, JobStatus>`; сохранять `state, progress, artifacts` на этапах.  
2) Добавить `GET /api/status/:id`, `GET /api/jobs`.  
3) SSE: общий пул подписчиков + heartbeat 15s.
Проверка: `curl -s /mcp/sse | head -n 5`, `curl -s /api/jobs`.
Критерии: статус доступен до завершения; SSE выдаёт прогресс → 100.

## P1 — Длительность/TTS и AudioMixer
Факты: рассинхрон (аудио длиннее видео), «пампит» ducking.  
Как должно быть: финал = `voiceDuration`; плавный ducking.  
Файлы: `AudioMixerModule.ts`, `VideoAssembler.ts`, `utils/ffprobe.ts`.
Шаги: получить `voiceDuration` (ffprobe); `atrim/aloop` + `-shortest`; `release=300–500ms`, `ratio=6–8`.  
Критерии: длительность финала = TTS (±0.05s), без «пампинга».

## P1 — Субтитры SRT→ASS→burn (финал)
Факты: ASS создаётся, burn не применяется/падает на экранировании.  
Как должно быть: ASS со стилем, валидный `PlayResX/Y`, `-vf ass=...` в финале.  
Файлы: `WhisperService.ts`, `SRTtoASS.ts`, `VideoAssembler.ts`.  
Шаги: генерировать `subs.srt` → `subs.ass` (экранировать `:,\`), добавить `-vf ass=<escaped>`.
Критерии: субтитры видны, стиль из DESIGN_SPEC, без ошибок libass.

## P1 — ConcatPlanBuilder (moov atom not found)
Факты: повреждённый `slides.mp4`.  
Как должно быть: concat demuxer + `-movflags +faststart`.  
Файлы: `SlideshowBuilder.ts`, `utils/ffmpeg.ts`.  
Шаги: `concat_list.txt` абсолютные пути; `-pix_fmt yuv420p -movflags +faststart`.  
Критерии: `ffprobe` ОК; длительность = сумме клипов.

## P2 — Endpoints Media API (capabilities/health/jobs)
Факты: /api/jobs 404.  
Как должно быть: базовые эндпоинты отвечают 200.  
Файлы: `media-server.ts` (или `server/rest.ts`).  
Шаги: добавить заглушки c валидным JSON.  
Критерии: 200 OK.

## P2 — Cleanup временных файлов
Факты: `/app/output` 2.1G, 283 job_* (мусор).  
Как должно быть: после `done|error` чистить `processing/`, хранить `output/` + минимальные логи.  
Файлы: `mcp-server.ts`, `utils/fs.ts`.  
Шаги: `cleanupJob(jobDir)` (белый список), вызывать в финализаторе.  
Критерии: после 10 задач прироста почти нет.

## P2 — FileDownloader: валидация/изоляция
Факты: риск некорректных URL/MIME/размеров.  
Как должно быть: http/https, MIME‑чек, лимиты, путь `assets/downloads/*`.  
Файлы: `FileDownloader.ts`.  
Критерии: некорректные URL отвергаются; файлы в изолированных папках.

## P1 — Kokoro TTS «живой» голос
Факты: речь «робот», неестественные паузы.  
Как должно быть: естественная просодия, стабильно 48k stereo.  
Файлы: `KokoroService.ts`, `AudioMixerModule.ts` (только параметры), `utils/ffprobe.ts`.  
Шаги: параметры просодии (speed 0.95–1.05, pitch ±1 semitone), поддержка `<break ms=...>`, нормализация `-ar 48000 -ac 2 -sample_fmt s16`, мягкий `afftdn` под флагом `cleanAudio`, вернуть `durationSec` и метаданные.  
Критерии: WAV 48k stereo; нет клипов; паузы слышны; голос читаем на фоне музыки.

---

Формат отчёта разработчика (Sonnet 4.5):
1) Диагноз (2 слова)
2) Diff (минимальный, только изменённые строки)
3) Команды проверки
4) Пути артефактов
5) Критерии «принято/не принято»



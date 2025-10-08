# Техническая задача: Fix FFmpeg concat + Диагностика ошибок

> Короткий промпт (экономия токенов): План ≤7 строк → Мини-правка → Дифф (≤50 строк кода/логов суммарно, блок ≤15 строк) → Короткая проверка → Результат. Работать только с файлами из белого списка. При необходимости других файлов — остановиться и спросить.

## Цель
- Починить этап сборки `slides.mp4` (concat демультиплексор FFmpeg) и обеспечить сохранение диагностических артефактов при падении.

## Симптомы
- `ffmpeg exited with code 254` при вызове concat на файле `concat_list.txt` в `workDir/job_<id>`.
- Рабочая папка очищается при ошибке → нет `concat_list.txt` и stderr.
- Пайплайн не доходит до PostRenderValidator.

## Требуемые изменения (минимальные, без смены логики)
1) Условная автоочистка при error
- Если `MCP_KEEP_ON_ERROR=1` — НЕ удалять `workDir` при ошибке.
- Добавить путь `workDir` в статус ошибки.

2) Логирование FFmpeg
- В `src/utils/ffmpeg.ts` добавить ключи `-v error -hide_banner -nostdin`, опционально `-report`.
- Писать stderr в `workDir/ffmpeg_slides.log` и логировать саму команду.

3) Генерация concat_list.txt
- Формат строк: `file '/abs/path/to/clip.mp4'` (одна запись на строку, корректное экранирование кавычек).
- Валидировать существование каждого файла; при отсутствии — падать с понятным сообщением и списком пропусков.

4) Нормализация путей источников
- Гарантировать, что входные `files[].src` преобразуются в абсолютные пути, доступные контейнеру, до генерации concat-листа.

## Белый список файлов для правок
- `/root/media-video-maker-test/src/server/mcp-server.ts`
- `/root/media-video-maker-test/src/utils/ffmpeg.ts`
- `/root/media-video-maker-test/src/services/SlideshowBuilder.ts` (или `/root/media-video-maker-test/src/pipeline/ConcatPlanBuilder.ts` — где формируется список)
- `/root/media-video-maker-test/src/services/FileDownloader.ts`

## Критерии приёмки
- Мини-план с одним клипом `/app/output/test_video_360p.mp4` завершает `state=done`.
- При любой ошибке доступны: `workDir`, `concat_list.txt`, `ffmpeg_slides.log`.
- После успешного финала в статусе присутствует `validation` из PostRenderValidator.

## Команды проверки
```bash
# 1) Запуск с сохранением артефактов
export MCP_KEEP_ON_ERROR=1 && npm run start

# 2) Создание тестового видео (если нужно)
ffmpeg -y -f lavfi -i color=c=blue:s=640x360:r=25 -t 2 -pix_fmt yuv420p /app/output/test_video_360p.mp4

# 3) Запуск джоба
curl -sS -X POST http://127.0.0.1:5123/mcp/tools/media-video \
 -H 'Content-Type: application/json' \
 -d '{"files":[{"id":"v1","src":"/app/output/test_video_360p.mp4","type":"video"}],"width":640,"height":360,"fps":25,"burnSubtitles":false,"transcribeAudio":false,"tts":{"provider":"none"}}'

# 4) Статус (заменить <id>)
curl -sS http://127.0.0.1:5123/mcp/status/<id>

# 5) Осмотр артефактов
echo /app/output/job_<id>/ && ls -la /app/output/job_<id>/ && \
cat /app/output/job_<id>/concat_list.txt && \
 tail -n 100 /app/output/job_<id>/ffmpeg_slides.log
```

## Правила экономии токенов (для дорогой модели)
- Ответ ≤ 400–600 слов; суммарно код/логи ≤ 50 строк; блок ≤ 15 строк.
- Только диффы изменённых `.ts` файлов; без больших цитат.
- Итерации: План → Мини-правка → Дифф → Короткая проверка → Результат.
- Работать только по белому списку; запросить разрешение на иные файлы.
- Длинные логи выводить с пометкой `…truncated…`.

## Отчётность
- Добавить запись в `Документы Проекта/АКТУАЛЬНОСТЬ.md` с результатом: «✅ Конкат починен | сохранение артефактов включено | достигнут PostRenderValidator».

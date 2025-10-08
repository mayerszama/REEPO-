# CHANGELOG — Media Video Maker

Все важные изменения проекта. Даты в UTC.

## 2025-10-08
- Добавлен QA гайд: `Документы Проекта/QA_TESTING_GUIDE.md` (полный сценарий тестирования: запуск сервисов, curl-примеры, матрица тестов, чек-листы, отчётность).
- Добавлены скрипты запуска в документацию: `scripts/start-kokoro.sh`, `npm run build`, запуск MCP `node dist/server/mcp-server.js &`.
- Зафиксированы эндпоинты мониторинга: `GET /mcp/services/status`, `GET /mcp/status/{id}`, `GET /mcp/sse`.
- Стандартизировано именование финальных видео и место хранения: `/root/media-video-maker-test/Видео тесты проекта/` c маской `HH:MM DD MON GPT-5_video_N.mp4`.

## 2025-10-07
- MCP: проверка сервисов переведена в on-demand `GET /mcp/services/status` вместо блокирующего старта.
- Kokoro URL обновлён: `http://178.156.142.35:8081`. Исправлен путь синтеза: `/tts/synthesize`.

## 2025-10-06
- Добавлены bash-скрипты автозапуска: `scripts/start-kokoro.sh`, `scripts/start-all-services.sh`.
- Package.json: скрипты `start:kokoro`, `start:all`.

## 2025-10-05
- MCP мониторинг задач: `jobStatuses`, `GET /mcp/status/:id`, SSE события на этапах пайплайна.
- Документирован принцип: «Длительность видео = длительность озвучки».



## Руководство по тестированию Media Video Maker (QA)

Цель: любой тестировщик с нуля запускает сервисы, гоняет тесты по всему пайплайну (озвучка → субтитры → сборка с эффектами), собирает результаты, фиксирует ошибки и сохраняет итоговые ролики.

### 1) Система и расположение проекта
- **Проект**: `/root/media-video-maker-test`
- **Основные директории**:
  - `assets/` — тестовые материалы (видео, фото, музыка, субтитры, эффекты)
  - `dist/server/` — собранные JS-сервисы (`mcp-server.js` и другие)
  - `scripts/` — скрипты запуска сервисов
  - `Видео тесты проекта/` — сюда копируются финальные видео для просмотра
  - `Документы Проекта/` — документация, манифесты

### 2) Роли и ограничения QA
- **QA не выполняет никаких фиксов**. Только запускает тесты, собирает результаты, фиксирует ошибки и формирует отчёты/тикеты для разработчиков.
- **Абсолютные пути** только. Не удалять файлы проекта. Не править `dist/` вручную. Не менять код и конфигурации.

### 3) Сервисы и как их запускать
- **Kokoro TTS** (порт `8081`):
  - Запуск: ```bash
bash /root/media-video-maker-test/scripts/start-kokoro.sh
```
  - Здоровье: ```bash
curl -s http://178.156.142.35:8081/health
```

- **MCP сервер** (порт `5123`):
  - Запуск в фоне: ```bash
cd /root/media-video-maker-test && node dist/server/mcp-server.js &
```
  - Проверка сервисов: ```bash
curl -s http://178.156.142.35:5123/mcp/services/status | jq .
```

- Если сборки нет или сервер не отвечает:
  - Сборка: ```bash
cd /root/media-video-maker-test && npm run build
```
  - Перезапуск MCP: ```bash
pkill -f "mcp-server.js" || true && cd /root/media-video-maker-test && node dist/server/mcp-server.js &
```

### 4) Набор тестовых материалов
- Базовые файлы (есть в `assets/`):
  - Видео: `assets/main.mp4`, `assets/test_main.mp4`, `assets/Test video Main.mp4`
  - Музыка: `assets/crime_music.mp3`
  - Эффекты VHS: `assets/VHS 01 Effect.mp4`, `assets/VHS 02 Effect.mp4`
  - Прочее: `assets/CRIME_MATERIAL/...`, `assets/overlay_arrow.mov`, `assets/images/...`
  - Примеры субтитров/голоса: `assets/*.srt`, `assets/*.wav`

### 5) Как отправлять задания на рендер
- Эндпоинт: `POST http://178.156.142.35:5123/mcp/tools/media-video`
- Статус задачи: `GET http://178.156.142.35:5123/mcp/status/{jobId}`

Пример 5.1 — Видео + музыка (без голоса):
```bash
curl -s -X POST http://178.156.142.35:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "v1",
      "src": "/root/media-video-maker-test/assets/main.mp4",
      "type": "video",
      "download": false,
      "start": 0,
      "end": 20
    }],
    "music": "/root/media-video-maker-test/assets/crime_music.mp3",
    "width": 1920,
    "height": 1080
  }'
```

Пример 5.2 — Озвучка TTS + субтитры + прожиг субтитров:
```bash
curl -s -X POST http://178.156.142.35:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "v1",
      "src": "/root/media-video-maker-test/assets/main.mp4",
      "type": "video",
      "download": false,
      "start": 0,
      "end": 20
    }],
    "tts": { "provider": "kokoro", "text": "Тест озвучки и субтитров." },
    "transcribeAudio": true,
    "burnSubtitles": true,
    "width": 1920,
    "height": 1080
  }'
```

Пример 5.3 — Текстовые оверлеи + VHS эффект + Zoom:
```bash
curl -s -X POST http://178.156.142.35:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "v1",
      "src": "/root/media-video-maker-test/assets/main.mp4",
      "type": "video",
      "download": false,
      "start": 0,
      "end": 20
    }],
    "videoOverlays": [{
      "type": "effect",
      "file": "/root/media-video-maker-test/assets/VHS 01 Effect.mp4",
      "blendMode": "overlay",
      "start": 2,
      "end": 10
    }],
    "textOverlays": [{
      "type": "text",
      "text": "REAL TEST",
      "position": "top",
      "start": 1,
      "end": 5,
      "style": {"fontSize": 36, "color": "#FF0000"}
    }],
    "effects": [{"kind": "zoom", "params": {"scale": 1.1, "duration": 10}}],
    "width": 1920,
    "height": 1080
  }'
```

Пример 5.4 — Комбинированный тест (TTS + субтитры + музыка + oверлеи):
```bash
curl -s -X POST http://178.156.142.35:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "v1",
      "src": "/root/media-video-maker-test/assets/main.mp4",
      "type": "video",
      "download": false,
      "start": 0,
      "end": 30
    }],
    "tts": { "provider": "kokoro", "text": "Комбинированный тест пайплайна." },
    "transcribeAudio": true,
    "burnSubtitles": true,
    "music": "/root/media-video-maker-test/assets/crime_music.mp3",
    "videoOverlays": [{
      "type": "effect",
      "file": "/root/media-video-maker-test/assets/VHS 02 Effect.mp4",
      "blendMode": "overlay",
      "start": 5,
      "end": 20
    }],
    "textOverlays": [{
      "type": "text",
      "text": "CRIME TEST",
      "position": "bottom",
      "start": 3,
      "end": 10,
      "style": {"fontSize": 42, "color": "#00FFAA"}
    }],
    "effects": [{"kind": "zoom", "params": {"scale": 1.08, "duration": 12}}],
    "width": 1920,
    "height": 1080
  }'
```

### 6) Мониторинг и сбор результатов
- После POST вы получите `jobId`. Проверяйте статус:
```bash
curl -s http://178.156.142.35:5123/mcp/status/{jobId} | jq .
```
- При `state=done` найдите `finalPath` (обычно внутри `/app/output/.../final.mp4`).
- Скопируйте итоговый файл в каталог итогов:
```bash
mkdir -p "/root/media-video-maker-test/Видео тесты проекта"
cp "/app/output/.../final.mp4" "/root/media-video-maker-test/Видео тесты проекта/HH:MM DD MON GPT-5_video_N.mp4"
```
- В имени желательно кратко отразить использованные функции (например: `... — [TTS+SUBS+VHS+ZOOM].mp4`).

### 7) Требования к JSON и валидация
- `files[].type` строго `photo` или `video`.
- `music` — строка (абсолютный путь).
- Для TTS: `tts: { "provider": "kokoro", "text": "..." }`.
- `transcribeAudio: true` включает генерацию субтитров (Whisper), `burnSubtitles: true` — прожиг в картинку.
- Не отправляйте пустые списки эффектов. Разрешения оверлеев должны совпадать с базовым видео.

### 8) Частые ошибки и как проверять
- `zoompan`: не использовать `enable` (в этом фильтре таймлайны не поддержаны). Подбирайте `fps`, `zoom`, `d`.
- `drawtext`: корректный индекс видеопотока, если один — используйте `[0:v]` в графе внутри сервиса.
- `blend` (VHS): размеры оверлея должны совпадать с базой (1920x1080, если база такая). Иначе будет ошибка mismatched size.
- Пустой `filter_complex`: убедитесь, что есть хотя бы один эффект/оверлей.
- Отсутствующие файлы: проверьте пути `assets/...` перед отправкой.

### 9) Отчётность (шаблон)
- Заголовок: дата и короткое имя теста
- Команда запуска (POST)
- Статус (скрин/JSON ответа)
- Путь финального файла и скопированное имя в `Видео тесты проекта`
- Результат: ✅/❌, наблюдения (3–5 пунктов)
- Ошибки для разработчика (если есть), без советов по реализации

### 10) Контрольный чек-лист перед завершением
- Kokoro `/health` отвечает
- `/mcp/services/status` — все нужные сервисы зеленые или допустимо желтые, но задачи принимаются
- Все финальные ролики скопированы в `Видео тесты проекта` и названы корректно
- Все ошибки задокументированы, крупные проблемы вынесены отдельно



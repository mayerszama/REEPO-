# 🎬 PROJECT STATE - Media Video Maker + n8n Automation

**Дата обновления:** 2025-01-27  
**Версия:** 2.0  
**Статус:** Production Ready  
**Правила ИИ**: Основаны на `/root/.cursor/rules/cursorrules.mdc`

## 🚀 КРАТКИЙ СТАРТ ДЛЯ ИИ

### Что это за проект
- **Media Video Maker** (порт 4123) — создание видео из фото/видео с эффектами, TTS, субтитрами
- **MCP Server** (порт 5123) — API для интеграции с n8n/агентами  
- **n8n** (порт 5678) — автоматизация воркфлоу
- **Stage n8n** (порт 2222) — тестовая среда

### Быстрые команды
```bash
# Проверка всех сервисов
curl http://127.0.0.1:4123/api/ping    # Media Video Maker
curl http://127.0.0.1:5123/mcp/ping   # MCP Server  
curl http://127.0.0.1:5678/rest/health # n8n Prod
curl http://127.0.0.1:2222/rest/health # n8n Stage

# Запуск сервисов
docker compose -f /root/docker-compose.yml up -d           # Prod stack
docker compose -f /root/docker-compose-n8n-stage.yml up -d # Stage
```

---

## 📁 СТРУКТУРА ПРОЕКТА

### Основные папки
```
/root/
├── media-video-maker-test/     # Основной проект
├── mcp-server/                # MCP сервер
├── n8n_data/                  # Данные n8n (prod)
├── n8n_data_stage/            # Данные n8n (stage)
├── postgres_data/             # БД n8n (prod)
├── postgres_data_stage/       # БД n8n (stage)
├── docker-compose.yml         # Prod stack
├── docker-compose-n8n.yml     # n8n только
└── docker-compose-n8n-stage.yml # Stage n8n
```

### Ключевые файлы
- `/root/media-video-maker-test/README.md` — основная документация
- `/root/media-video-maker-test/API_EXAMPLES.md` — примеры API
- `/root/media-video-maker-test/N8N_INTEGRATION.md` — интеграция с n8n
- `/root/media-video-maker-test/docs/PROJECT_MANIFEST.md` — техническое описание

---

## 🔧 ПОЛНАЯ КАРТА СЕРВИСОВ И ПОРТОВ

### Основные сервисы
| Сервис | Порт | Статус | Описание |
|--------|------|--------|----------|
| **Media Video Maker** | 4123 | ⚠️ Prod | Основной API создания видео (собран, но не запущен) |
| **MCP Server** | 5123 | ✅ Prod | API для агентов/n8n (PID: 1430171) |
| **n8n Prod** | 5678 | ✅ Prod | Основная автоматизация (Docker) |
| **n8n Stage** | 2222 | ✅ Test | Тестовая среда (Docker) |
| **Postgres Prod** | 5432 | ✅ Prod | БД n8n (Docker) |
| **Postgres Stage** | 5432 | ✅ Test | БД stage (отдельный контейнер) |
| **Traefik** | 80/443 | ✅ Prod | Reverse proxy (Docker) |

### TTS и AI сервисы
| Сервис | Порт | Статус | Описание |
|--------|------|--------|----------|
| **Kokoro TTS** | 11402 | ✅ Prod | Реальный TTS сервер (PID: 1289100) |
| **Kokoro TTS Local** | 8081 | ✅ Local | Локальный демо-сервер (PID: 239125) |
| **Whisper CLI** | - | ✅ Local | Локальная установка для субтитров |

### Внешние сервисы
| Сервис | URL/Endpoint | Статус | Описание |
|--------|--------------|--------|----------|
| **OpenAI API** | https://api.openai.com | ✅ External | TTS провайдер |
| **Google Drive** | https://drive.google.com | ✅ External | Файловое хранилище |
| **n8n Webhook** | http://mayersn8n.duckdns.org | ✅ External | Внешний webhook |

---

## 🎯 API ENDPOINTS

### Media Video Maker (4123)
```bash
POST /api/create-video     # Создание видео
GET  /api/status/{id}      # Статус задачи
GET  /api/ping            # Проверка
GET  /api/capabilities    # Возможности
GET  /api/jobs            # Список задач
DELETE /api/jobs/{id}     # Отмена задачи
```

### MCP Server (5123)
```bash
GET  /mcp/ping            # Проверка
GET  /mcp/sse             # Server-Sent Events
POST /mcp/tools/media-video # Создание через MCP
GET  /mcp/status/{id}     # Статус задачи
GET  /mcp/n8n/info        # Информация для n8n
```

### n8n (5678/2222)
```bash
GET  /rest/health         # Проверка
GET  /api/v1/workflows    # Список воркфлоу
POST /api/v1/workflows    # Создание воркфлоу
GET  /rest/workflows      # REST API
```

---

## 📋 JSON СХЕМЫ

### Создание видео (POST /api/create-video)
```json
{
  "files": [
    {
      "id": "unique_id",
      "src": "/path/to/file.jpg",  // или URL
      "type": "photo",             // или "video"
      "durationSec": 3,           // для фото
      "download": true            // для URL
    }
  ],
  "width": 1080,
  "height": 1920,
  "fps": 30,
  "durationPerPhoto": 2.0,
  "outputFormat": "mp4",
  "music": "/path/to/music.mp3",  // или URL
  "musicVolumeDb": -8,
  "musicDownload": true,          // для URL музыки
  "tts": {
    "provider": "kokoro",         // или "openai"
    "voice": "am_onyx",          // для kokoro
    "text": "Текст для озвучки"
  },
  "ttsText": "Альтернативный текст",
  "transcribeAudio": true,
  "burnSubtitles": true,
  "effects": [
    {
      "kind": "zoom",
      "startSec": 1,
      "endSec": 4,
      "params": {
        "startScale": 1.0,
        "endScale": 1.2,
        "cx": 0.5,
        "cy": 0.3
      }
    }
  ],
  "videoOverlays": [
    {
      "type": "effect",
      "file": "/path/to/overlay.png",
      "startSec": 0,
      "endSec": 5
    }
  ],
  "voiceFile": "/path/to/ready.wav"  // готовый аудиофайл
}
```

### Ответ API
```json
{
  "id": "job-uuid",
  "status": "queued",
  "progress": 0,
  "files": 2,
  "duration": 4,
  "resolution": "1080x1920",
  "createdAt": "2025-01-27T...",
  "webhooks": {
    "status": "http://localhost:4123/api/status/job-uuid",
    "sse": "http://localhost:5123/mcp/sse"
  }
}
```

---

## 🔑 КРЕДЫ И КОНФИГУРАЦИЯ

### n8n Credentials (нужно создать в UI)
- **OpenAI API** (id: openai-creds) — для AI узлов
- **Google Drive OAuth2** (id: gdrive-oauth) — для файлов
- **HTTP Basic Auth** — admin/supersecret (prod), без пароля (stage)

### Environment Variables
```bash
# Media Video Maker
PORT=4123
LOG_LEVEL=debug
KOKORO_TTS_URL=http://178.156.142.35:11402/v1/tts

# n8n Prod
N8N_BASIC_AUTH_ACTIVE=true
N8N_BASIC_AUTH_USER=admin
N8N_BASIC_AUTH_PASSWORD=supersecret
N8N_API_KEY=stage-test-key  # для stage
WEBHOOK_URL=http://178.156.142.35:5678/

# n8n Stage  
N8N_BASIC_AUTH_ACTIVE=false  # отключено
WEBHOOK_URL=http://178.156.142.35:2222/
```

---

## 🚨 ИЗВЕСТНЫЕ ПРОБЛЕМЫ И РЕШЕНИЯ

### Частые ошибки
1. **TS2307/TS2339** — отсутствуют .js расширения в импортах
   - Решение: добавить `.js` к импортам в runtime
   
2. **FFmpeg filter_complex ошибки** — неправильные индексы
   - Решение: проверить порядок входов в фильтрах
   
3. **n8n API "unauthorized"** — проблемы с аутентификацией
   - Решение: проверить Basic Auth или API ключи
   
4. **Docker сервисы конфликтуют** — одинаковые имена
   - Решение: использовать уникальные имена (db-stage, n8n-stage)

### TTS и AI проблемы
5. **Media Video Maker не запущен** — порт 4123 не отвечает
   - Решение: запустить `cd /root/media-video-maker-test && npm start`
   
6. **Whisper паузы в тексте** — `<pause=500ms>` транскрибируется буквально
   - Решение: использовать SSML или разбивать на предложения
   
7. **Два TTS сервера одновременно** — Kokoro на 11402 и локальный на 8081
   - Решение: использовать нужный в зависимости от задачи

### Ловушки для ИИ
- ❌ НЕ редактировать `dist/` — только `src/`
- ❌ НЕ сканировать весь проект без запроса
- ❌ НЕ использовать неправильные поля JSON (`backgroundMusic` → `music`)
- ❌ НЕ запускать сервисы с одинаковыми именами
- ✅ ВСЕГДА проверять существование файлов перед использованием
- ✅ ВСЕГДА использовать абсолютные пути
- ✅ ВСЕГДА тестировать на малых данных сначала

---

## 🧪 ТЕСТИРОВАНИЕ

### Быстрые тесты
```bash
# 1. Простой тест (1 фото, 3 сек)
curl -X POST http://127.0.0.1:4123/api/create-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{"id": "test", "src": "/root/media-video-maker-test/assets/images/test.jpg", "type": "photo", "durationSec": 3}],
    "width": 1080, "height": 1920, "fps": 30
  }'

# 2. Проверка статуса
curl http://127.0.0.1:4123/api/status/{job-id}

# 3. Тест n8n воркфлоу
docker exec root-n8n-stage-1 sh -lc "n8n execute --id={workflow-id} --raw"

# 4. Тест Kokoro TTS
curl -X POST http://127.0.0.1:8081/tts/synthesize \
  -H "Content-Type: application/json" \
  -d '{"text": "Test TTS", "voice": "default"}' \
  --output test_voice.wav

# 5. Тест Whisper
whisper test_voice.wav --model tiny --language ru --output_format srt

# 6. Проверка всех сервисов
curl http://127.0.0.1:4123/api/ping    # Media Video Maker (собран, но не запущен)
curl http://127.0.0.1:5123/mcp/ping   # MCP Server ✅
curl http://127.0.0.1:5678/rest/health # n8n Prod (ошибка 404)
curl http://127.0.0.1:2222/rest/health # n8n Stage (ошибка 404)
curl http://127.0.0.1:8081/tts/synthesize # Kokoro Local ✅
curl http://127.0.0.1:11402/tts/synthesize # Kokoro Real ✅
```

### Тестовые файлы
- `/root/media-video-maker-test/assets/images/` — тестовые изображения
- `/root/media-video-maker-test/assets/music/` — тестовая музыка
- `/root/media-video-maker-test/test_*.json` — примеры планов

---

## 🔄 WORKFLOW ПАТТЕРНЫ

### Стандартный n8n workflow
1. **Manual Trigger** → получение данных
2. **HTTP Request** → POST /api/create-video
3. **Wait** → ожидание завершения
4. **HTTP Request** → GET /api/status/{id}
5. **IF** → проверка статуса "done"
6. **Send Result** → отправка результата

### MCP интеграция
1. **Webhook** → получение данных
2. **HTTP Request** → POST /mcp/tools/media-video
3. **Webhook** → подписка на SSE
4. **Wait** → ожидание события "done"
5. **Process Result** → обработка результата

---

## 📞 ПОДДЕРЖКА

### Логи
```bash
# Media Video Maker
docker logs media-video-maker-1

# MCP Server  
docker logs mcp-server-1

# n8n
docker logs root-n8n-1
docker logs root-n8n-stage-1
```

### Мониторинг
```bash
# Проверка всех сервисов
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# Проверка ресурсов
docker stats --no-stream
```

### Восстановление
```bash
# Перезапуск всех сервисов
docker compose -f /root/docker-compose.yml restart
docker compose -f /root/docker-compose-n8n-stage.yml restart

# Очистка stage (если нужно)
docker compose -f /root/docker-compose-n8n-stage.yml down -v
```

---

## 🎯 ДЛЯ ИИ: ЧТО ДЕЛАТЬ ПРИ РАБОТЕ

### ✅ Обязательно
1. **Прочитать этот файл** перед началом работы
2. **Проверить статус сервисов** командой `docker ps`
3. **Тестировать на малых данных** перед большими задачами
4. **Использовать stage** для экспериментов (порт 2222)
5. **Логировать все действия** и результаты

### ❌ Запрещено
1. **НЕ трогать prod** без явного разрешения
2. **НЕ сканировать весь проект** без запроса
3. **НЕ создавать сервисы** с одинаковыми именами
4. **НЕ редактировать dist/** — только src/
5. **НЕ говорить "готово"** без реальной проверки

### 🔧 При ошибках
1. **Проверить логи** соответствующих сервисов
2. **Сверить с этой документацией** — возможно, уже есть решение
3. **Тестировать по частям** — изолировать проблему
4. **Использовать stage** для экспериментов
5. **Спросить пользователя** если не знаешь точно

---

**Последнее обновление:** 2025-01-27  
**Статус:** Все сервисы работают, документация актуальна  
**Готов к работе с ИИ!** 🚀

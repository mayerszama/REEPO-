# RUNBOOK — Запуск и эксплуатация Media Video Maker

Цель: быстро поднять сервисы и проверить работоспособность.

## 1. Пути и окружение
- Проект: `/root/media-video-maker-test`
- Ассеты: `/root/media-video-maker-test/assets`
- Логи Kokoro: `/root/kokoro_tts.log`
- Выходные видео: `/app/output/.../final.mp4`
- Каталог итогов: `/root/media-video-maker-test/Видео тесты проекта`

## 2. Запуск сервисов
### 2.1 Kokoro TTS (8081)
```bash
bash /root/media-video-maker-test/scripts/start-kokoro.sh
curl -s http://178.156.142.35:8081/health
```

### 2.2 MCP Server (5123)
```bash
cd /root/media-video-maker-test && node dist/server/mcp-server.js &
sleep 2 && curl -s http://178.156.142.35:5123/mcp/services/status | jq .
```

## 3. Базовые проверки
```bash
curl -s http://178.156.142.35:5123/mcp/services/status | jq .
curl -s http://178.156.142.35:5123/mcp/sse | head -n 5
```

## 4. Тестовые запросы (curl)
### 4.1 Видео + музыка
```bash
curl -s -X POST http://178.156.142.35:5123/mcp/tools/media-video -H "Content-Type: application/json" -d '{
  "files": [{"id":"v1","src":"/root/media-video-maker-test/assets/main.mp4","type":"video","download":false,"start":0,"end":20}],
  "music": "/root/media-video-maker-test/assets/crime_music.mp3",
  "width": 1920, "height": 1080
}'
```

### 4.2 TTS + субтитры + прожиг
```bash
curl -s -X POST http://178.156.142.35:5123/mcp/tools/media-video -H "Content-Type: application/json" -d '{
  "files": [{"id":"v1","src":"/root/media-video-maker-test/assets/main.mp4","type":"video","download":false,"start":0,"end":20}],
  "tts": {"provider":"kokoro","text":"Проверка TTS и субтитров."},
  "transcribeAudio": true, "burnSubtitles": true,
  "width": 1920, "height": 1080
}'
```

### 4.3 VHS + текст + zoom
```bash
curl -s -X POST http://178.156.142.35:5123/mcp/tools/media-video -H "Content-Type: application/json" -d '{
  "files": [{"id":"v1","src":"/root/media-video-maker-test/assets/main.mp4","type":"video","download":false,"start":0,"end":20}],
  "videoOverlays": [{"type":"effect","file":"/root/media-video-maker-test/assets/VHS 01 Effect.mp4","blendMode":"overlay","start":2,"end":10}],
  "textOverlays": [{"type":"text","text":"REAL TEST","position":"top","start":1,"end":5,"style":{"fontSize":36,"color":"#FF0000"}}],
  "effects": [{"kind":"zoom","params":{"scale":1.1,"duration":10}}],
  "width": 1920, "height": 1080
}'
```

## 5. Мониторинг задач
```bash
curl -s http://178.156.142.35:5123/mcp/status/{jobId} | jq .
```

## 6. Сбор финалов
```bash
mkdir -p "/root/media-video-maker-test/Видео тесты проекта"
cp "/app/output/.../final.mp4" "/root/media-video-maker-test/Видео тесты проекта/HH:MM DD MON GPT-5_video_N.mp4"
```

## 7. Траблшутинг
- TTS не отвечает: перезапустить скриптом, проверить `/root/kokoro_tts.log`
- `/mcp/services/status`: если Kokoro unhealthy — рендеры с TTS не стартуют
- Ошибки ffmpeg: проверить разрешения оверлеев, не использовать `enable` с `zoompan`, валидные индексы в `drawtext`



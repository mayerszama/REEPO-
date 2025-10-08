# media-video-maker

Сервис собирает видео из фото и/или видео. Без Pexels. Есть REST и MCP.

## Запуск
```bash
docker build -t media-video-maker .
docker run -it --rm   -e LOG_LEVEL=debug -e PORT=4123   -p 4123:4123   -v /root/video_factory/assets:/app/data:ro   -v /root/video_factory/videos:/app/output   media-video-maker
```

### Kokoro TTS (реальный endpoint)

По умолчанию TTS провайдер Kokoro использует голос `am_onyx` (криминальный стиль). Укажите endpoint через env:

```bash
export KOKORO_TTS_URL="http://178.156.142.35:11402/v1/tts"
```

Либо в JSON-плане:

```json
{
  "tts": {
    "provider": "kokoro",
    "voice": "am_onyx",
    "endpoint": "http://178.156.142.35:11402/v1/tts",
    "format": "wav",
    "speed": 1.0
  },
  "ttsText": "Your narration text here..."
}
```

При отсутствии `tts.voice` по умолчанию используется `am_onyx`.

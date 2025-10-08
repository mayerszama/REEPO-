#!/bin/bash
set -e

KOKORO_PORT=${KOKORO_PORT:-8081}
LOG_FILE="/root/kokoro_tts.log"

echo "Starting Kokoro TTS server on port $KOKORO_PORT"

cd /root/media-video-maker-test

# Проверка зависимостей
if ! command -v espeak &> /dev/null; then
    echo "Installing espeak..."
    apt-get update -qq && apt-get install -y -qq espeak > /dev/null
fi

if ! python3 -c "import flask" 2>/dev/null; then
    echo "Installing Python dependencies..."
    pip3 install flask > /dev/null
fi

# Запуск сервиса
PORT=$KOKORO_PORT python3 kokoro_tts_server.py > "$LOG_FILE" 2>&1 &
PID=$!

echo "Kokoro TTS started (PID: $PID)"
echo "Logs: $LOG_FILE"
echo $PID > /tmp/kokoro_tts.pid

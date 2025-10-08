#!/bin/bash
set -e

echo "=== Starting all services ==="

# Запуск Kokoro TTS
if [ -f "/root/media-video-maker-test/scripts/start-kokoro.sh" ]; then
    echo "Starting Kokoro TTS..."
    chmod +x /root/media-video-maker-test/scripts/start-kokoro.sh
    /root/media-video-maker-test/scripts/start-kokoro.sh
    sleep 2
fi

# Запуск MCP сервера
echo "Starting MCP server..."
cd /root/media-video-maker-test
npm run build > /dev/null 2>&1 || true
npm run start:mcp > /root/mcp_server.log 2>&1 &
echo $! > /tmp/mcp_server.pid
echo "MCP server started (PID: $(cat /tmp/mcp_server.pid))"

# Проверка статуса
sleep 3
echo ""
echo "=== Service status ==="

if pgrep -f "kokoro_tts_server.py" > /dev/null; then
    echo "✅ Kokoro TTS: Running"
else
    echo "❌ Kokoro TTS: Not running"
fi

if pgrep -f "mcp-server" > /dev/null; then
    echo "✅ MCP Server: Running"
else
    echo "❌ MCP Server: Not running"
fi

echo ""
echo "Logs:"
echo "  Kokoro TTS: /root/kokoro_tts.log"
echo "  MCP Server: /root/mcp_server.log"

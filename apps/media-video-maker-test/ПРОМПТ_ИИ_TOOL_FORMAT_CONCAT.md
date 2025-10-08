<ask_followup_question>
  <task_progress>0%</task_progress>
  <question>Подтвердите окружение: работаем в Docker? Смонтировано ./output → /app/output (OUTPUT_DIR=/app/output)?</question>
</ask_followup_question>

<todo_list>
  <task_progress>5%</task_progress>
  <items>
    <item>Уточнить окружение Docker/OUTPUT_DIR</item>
    <item>Проверить двойной -y в FFmpeg</item>
    <item>Сгенерировать concat_list.txt до запуска</item>
    <item>Нормализовать пути на /app/output (OUTPUT_DIR)</item>
    <item>Включить -v error и лог stderr</item>
    <item>Сохранить workDir при ошибке (MCP_KEEP_ON_ERROR=1)</item>
    <item>Прогнать минимальный тест (state=done)</item>
    <item>Записать итог в АКТУАЛЬНОСТЬ.md</item>
  </items>
</todo_list>

<attempt_completion>
  <result>
Цель: починить FFmpeg concat (exit 254), убрать двойной -y, создать concat_list.txt, пути через OUTPUT_DIR=/app/output, сохранять логи и артефакты.
Белый список: src/utils/ffmpeg.ts; src/pipeline/ConcatPlanBuilder.ts; src/server/mcp-server.ts; start-with-keep.sh.
Критерии: план с /app/output/test_video_360p.mp4 → state=done; при error есть workDir/concat_list.txt/ffmpeg_slides.log; успешный статус содержит validation.
Команды: export MCP_KEEP_ON_ERROR=1; npm run start; ffmpeg -y -f lavfi -i color=c=blue:s=640x360:r=25 -t 2 -pix_fmt yuv420p /app/output/test_video_360p.mp4; curl -sS -X POST http://127.0.0.1:5123/mcp/tools/media-video -H 'Content-Type: application/json' -d '{"files":[{"id":"v1","src":"/app/output/test_video_360p.mp4","type":"video"}],"width":640,"height":360,"fps":25,"burnSubtitles":false,"transcribeAudio":false,"tts":{"provider":"none"}}'.
Правила экономии: 400–600 слов; код/логи ≤50 строк; только диффы; длинные логи «…truncated…».
Журнал: в конце дописать запись в Документы Проекта/АКТУАЛЬНОСТЬ.md по шаблону.
  </result>
</attempt_completion>

# ТЕХНИЧЕСКОЕ ЗАДАНИЕ ДЛЯ РАЗРАБОТЧИКА — МУЛЬТИМЕДИА ФИКСЫ (V3)

Версия: 3.0  
Дата: 2025-10-08  
Статус: КРИТИЧЕСКИЕ ФИКСЫ ПАЙПЛАЙНА (MCP → Media Video)

---

## 🎯 Цель (≤15 слов)
Исправить эффекты/оверлеи/субтитры/озвучку в пайплайне MCP, соблюдая манифест и JSON-валидацию.

## 🔎 Кратко о проблемах (последние 10 тестов)
- Текстовые оверлеи: FFmpeg ошибка «Invalid file index 1 … drawtext …» — фильтр привязан к несуществующему входу [1:v].
- Zoom эффект: «Timeline ('enable') not supported with filter 'zoompan'» — используется неподдерживаемая опция enable.
- VHS/эффекты: «No filters specified in the graph description» — пустой filter_complex при отсутствии собранной цепочки.
- TTS интеграция: hasVoice=false, audioStreams=0 — озвучка не попадает в микс/финал.
- Субтитры: hasSubtitlesBurned=false — не создаются/не прожигаются (SRT→ASS→ass фильтр).
- Пути вывода: финальные файлы не видны в проектной `output/` (лежат в `/app/output`).
- Фото+музыка: работает стабильно (video=1, audio=1).
- Фото-соло: ок (video=1, audio=0).

## 📐 Обязательные требования (согласно PROJECT_MANIFEST.md)
1) Длительность видео = длительность озвучки (voiceover).  
2) Последовательность наложения: база → видео-эффекты (VHS/ретро) → текстовые оверлеи → субтитры (последними).  
3) Whisper: SRT → ASS, затем `-vf "ass=subs.ass"`.  
4) Ducking: речь + музыка, речь читаема.  
5) JSON-валидация: типы, поля, пути существуют.  

## 🔧 Задачи (исправить в порядке приоритета)

### 1. Текстовые оверлеи (drawtext)
__Проблема__: FFmpeg ошибка «Invalid file index 1 … drawtext …» — фильтр привязан к несуществующему входу [1:v].  
__Логика проекта__: Применять `drawtext` к `[0:v]` (единственный источник). Позиционирование `top|bottom|center|left|right` маппить в координаты x/y.  
__Критерий__: тест «только оверлей» проходит; валидатор: hasTextOverlaysApplied=true.

### 2. Zoom эффект
__Проблема__: «Timeline ('enable') not supported with filter 'zoompan'» — используется неподдерживаемая опция enable.  
__Логика проекта__: Убрать `enable=` из `zoompan`. Реализовать анимацию через выражения `zoom`/`x`/`y` без `enable`.  
__Критерий__: тест «только зум» проходит, без ошибок FFmpeg.

### 3. VHS/ретро эффекты (videoOverlays через blend)
__Проблема__: «No filters specified in the graph description» — пустой filter_complex при отсутствии собранной цепочки.  
__Логика проекта__: Формировать цепочку: `[base][eff1]blend=all_mode=<mode>:shortest=1[tmp1]; [tmp1][eff2]blend=all_mode=<mode>:shortest=1[v]`. Не оставлять пустой filter_complex.  
__Критерий__: тест с 1–2 эффектами проходит; валидатор: hasVideoOverlaysApplied=true.

### 4. Озвучка (TTS) и длительность
__Проблема__: hasVoice=false, audioStreams=0 — озвучка не попадает в микс/финал.  
__Логика проекта__: Озвучка (voiceover.wav/mp3) должна создаваться и путь передаваться в сборку. Микширование: голос + музыка (ducking), при отсутствии музыки — голос как единственная аудиодорожка. Длительность финала ограничить длительностью озвучки.  
__Критерий__: hasVoice=true, audioStreams>=1; длительность видео ≈ длительности озвучки.

### 5. Субтитры (Whisper → SRT → ASS → burn)
__Проблема__: hasSubtitlesBurned=false — не создаются/не прожигаются (SRT→ASS→ass фильтр).  
__Логика проекта__: Генерировать SRT по voiceover. Конвертировать SRT→ASS (анимации/стили из манифеста). Финальная сборка: добавить `-vf "ass=subtitles.ass"` на последний видеопоток.  
__Критерий__: hasSubtitlesBurned=true; читаемость субтитров.

### 6. Пути вывода и копирование результатов
__Проблема__: Финальные файлы не видны в проектной `output/` (лежат в `/app/output`).  
__Логика проекта__: Финальные `final_*.mp4` дублировать/копировать в проектную папку `/root/media-video-maker-test/output/` после рендера. Job-папки сохранять в `/app/output/job_*`, но финал — виден в проекте.  
__Критерий__: `ls /root/media-video-maker-test/output/ | grep final_` показывает свежие файлы.

## 🧪 Набор контрольных тестов (curl)

1) Только фото (ожидание: video=1, audio=0)
```bash
curl -X POST http://localhost:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "crime_img1",
      "src": "/root/media-video-maker-test/assets/CRIME_MATERIAL/image_5656pit_202508160044 (10).jpeg",
      "type": "photo", "download": false, "start": 0, "end": 3
    }]
  }'
```

2) Фото + музыка (ожидание: hasMusic=true)
```bash
curl -X POST http://localhost:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "crime_img1",
      "src": "/root/media-video-maker-test/assets/CRIME_MATERIAL/image_5656pit_202508160044 (10).jpeg",
      "type": "photo", "download": false, "start": 0, "end": 3
    }],
    "music": "/root/media-video-maker-test/assets/crime_music.mp3"
  }'
```

3) Только TTS (ожидание: hasVoice=true, audioStreams>=1, длительность=длительность TTS)
```bash
curl -X POST http://localhost:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "crime_img1",
      "src": "/root/media-video-maker-test/assets/CRIME_MATERIAL/image_5656pit_202508160044 (10).jpeg",
      "type": "photo", "download": false, "start": 0, "end": 3
    }],
    "tts": {"provider": "kokoro", "text": "Short narration for TTS duration test."},
    "transcribeAudio": true,
    "burnSubtitles": true
  }'
```

4) Текстовый оверлей (ожидание: hasTextOverlaysApplied=true)
```bash
curl -X POST http://localhost:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "crime_img1",
      "src": "/root/media-video-maker-test/assets/CRIME_MATERIAL/image_5656pit_202508160044 (10).jpeg",
      "type": "photo", "download": false, "start": 0, "end": 3
    }],
    "textOverlays": [{
      "type": "text", "text": "CONFIDENTIAL", "position": "top", "start": 0, "end": 3,
      "style": {"fontSize": 36, "color": "#FFFFFF"}
    }]
  }'
```

5) Zoom эффект (ожидание: без ошибок FFmpeg)
```bash
curl -X POST http://localhost:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "crime_img1",
      "src": "/root/media-video-maker-test/assets/CRIME_MATERIAL/image_5656pit_202508160044 (10).jpeg",
      "type": "photo", "download": false, "start": 0, "end": 3
    }],
    "effects": [{"kind": "zoom", "params": {"scale": 1.2, "duration": 3}}]
  }'
```

6) VHS+ретро overlay chain (ожидание: hasVideoOverlaysApplied=true)
```bash
curl -X POST http://localhost:5123/mcp/tools/media-video \
  -H "Content-Type: application/json" \
  -d '{
    "files": [{
      "id": "crime_img1",
      "src": "/root/media-video-maker-test/assets/CRIME_MATERIAL/image_5656pit_202508160044 (10).jpeg",
      "type": "photo", "download": false, "start": 0, "end": 6
    }],
    "videoOverlays": [
      {"type": "effect", "file": "/root/media-video-maker-test/assets/VHS_01.mp4", "blendMode": "overlay", "start": 1, "end": 3},
      {"type": "effect", "file": "/root/media-video-maker-test/assets/Retro_01.mp4", "blendMode": "screen", "start": 3, "end": 5}
    ]
  }'
```

## ✅ Критерии готовности (я тестирую)
- Все 6 тестов завершаются `state=done` без FFmpeg ошибок.  
- Валидация возвращает: 
  - hasVoice=true (для TTS-теста),
  - hasMusic=true (для теста с музыкой),
  - hasSubtitlesBurned=true (для TTS-теста с субтитрами),
  - hasTextOverlaysApplied=true (для оверлей-теста),
  - hasVideoOverlaysApplied=true (для overlay chain),
  - streamsSummary корректен.  
- Финальные файлы видны в `/root/media-video-maker-test/output/`.

---

## 📏 Строгие правила (экономия токенов)

- НЕ анализировать весь проект — только мультимедиа компоненты
- НЕ искать — использовать указанные пути и логику проекта
- НЕ тестировать разработчиком — тесты выполняю я
- НЕ троттлить — максимум 10 слов ответа
- Ответ ≤ 50 токенов: только код/диффы без объяснений
- Лимит ответа ≤ 50 токенов, без "готово"/"начинаю"
- НЕ добавлять новые зависимости без согласования
- НЕ трогать публичные API и форматы JSON
- НЕ править dist/ — только src/
- Вносить минимальные правки в src/, строго по задачам выше

---

## 📌 Отчётность
- Приложить diff изменённых файлов (только затронутые места).  
- Приложить команды, логи FFmpeg ошибок (до) и успешных запусков (после).  
- Обновить `Документы Проекта/АКТУАЛЬНОСТЬ.md`: краткий отчёт «что исправлено/что проверено/где финалы» важно не переписовать существую записи, а идти в самый конец там добавить свою записать

---

## 📎 Справка

- Мультимедиа пайплайн: `src/server/mcp-server.ts`, `src/services/KokoroService.ts`
- FFmpeg фильтры: `drawtext`, `zoompan`, `blend`, `ass`
- Пути проекта: `/root/media-video-maker-test/assets/`, `/root/media-video-maker-test/output/`
- Требования: соблюдение PROJECT_MANIFEST.md, JSON-валидация, экономия токенов



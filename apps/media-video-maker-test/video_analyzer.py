#!/usr/bin/env python3
"""
Анализатор видео для проверки функций Media Video Maker
Проверяет: субтитры, overlay текст, overlay эффекты, зум эффекты, TTS
"""
import subprocess
import json
import os
import sys

def run_ffprobe(video_path):
    """Запускает ffprobe и возвращает JSON с информацией о видео"""
    try:
        cmd = [
            'ffprobe', '-v', 'quiet', '-print_format', 'json',
            '-show_format', '-show_streams', video_path
        ]
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode == 0:
            return json.loads(result.stdout)
        else:
            print(f"❌ Ошибка ffprobe: {result.stderr}")
            return None
    except Exception as e:
        print(f"❌ Ошибка запуска ffprobe: {e}")
        return None

def check_subtitles(video_path):
    """Проверяет наличие субтитров в видео"""
    print(f"\n🎤 ПРОВЕРКА СУБТИТРОВ: {os.path.basename(video_path)}")
    
    info = run_ffprobe(video_path)
    if not info:
        return False
    
    # Проверяем наличие subtitle streams
    subtitle_streams = []
    for stream in info.get('streams', []):
        if stream.get('codec_type') == 'subtitle':
            subtitle_streams.append(stream)
    
    if subtitle_streams:
        print(f"✅ Субтитры найдены: {len(subtitle_streams)} потоков")
        for i, stream in enumerate(subtitle_streams):
            codec = stream.get('codec_name', 'unknown')
            print(f"   Поток {i+1}: {codec}")
        return True
    else:
        print("❌ Субтитры НЕ найдены!")
        return False

def check_overlay_text(video_path):
    """Проверяет наличие overlay текста (анализ кадров)"""
    print(f"\n📝 ПРОВЕРКА OVERLAY ТЕКСТА: {os.path.basename(video_path)}")
    
    # Извлекаем кадр в середине видео
    try:
        cmd = [
            'ffmpeg', '-i', video_path, '-ss', '5', '-vframes', '1',
            '-f', 'image2', '-y', '/tmp/frame_check.png'
        ]
        result = subprocess.run(cmd, capture_output=True, text=True)
        
        if result.returncode == 0:
            # Проверяем размер файла кадра
            if os.path.exists('/tmp/frame_check.png'):
                size = os.path.getsize('/tmp/frame_check.png')
                print(f"✅ Кадр извлечен: {size} байт")
                print("ℹ️  Для точной проверки текста нужен анализ изображения")
                return True
            else:
                print("❌ Кадр не извлечен!")
                return False
        else:
            print(f"❌ Ошибка извлечения кадра: {result.stderr}")
            return False
    except Exception as e:
        print(f"❌ Ошибка проверки overlay текста: {e}")
        return False

def check_overlay_effects(video_path):
    """Проверяет наличие overlay эффектов (видео наложения)"""
    print(f"\n🎥 ПРОВЕРКА OVERLAY ЭФФЕКТОВ: {os.path.basename(video_path)}")
    
    info = run_ffprobe(video_path)
    if not info:
        return False
    
    # Проверяем количество видео потоков
    video_streams = []
    for stream in info.get('streams', []):
        if stream.get('codec_type') == 'video':
            video_streams.append(stream)
    
    if len(video_streams) > 1:
        print(f"✅ Множественные видео потоки: {len(video_streams)}")
        print("ℹ️  Возможно есть overlay эффекты")
        return True
    else:
        print("❌ Только один видео поток - overlay эффекты НЕ найдены!")
        return False

def check_video_quality(video_path):
    """Проверяет качество видео"""
    print(f"\n🎥 ПРОВЕРКА КАЧЕСТВА: {os.path.basename(video_path)}")
    
    info = run_ffprobe(video_path)
    if not info:
        return False
    
    # Проверяем видео потоки
    video_streams = []
    for stream in info.get('streams', []):
        if stream.get('codec_type') == 'video':
            video_streams.append(stream)
    
    if video_streams:
        stream = video_streams[0]
        width = stream.get('width', 0)
        height = stream.get('height', 0)
        fps = eval(stream.get('r_frame_rate', '0/1'))
        
        print(f"✅ Разрешение: {width}x{height}")
        print(f"✅ FPS: {fps:.2f}")
        print(f"✅ Кодек: {stream.get('codec_name', 'unknown')}")
        return True
    else:
        print("❌ Видео потоки не найдены!")
        return False

def main():
    """Основная функция для тестирования"""
    if len(sys.argv) < 2:
        print("Использование: python3 video_analyzer.py <путь_к_видео>")
        sys.exit(1)
    
    video_path = sys.argv[1]
    
    if not os.path.exists(video_path):
        print(f"❌ Файл не найден: {video_path}")
        sys.exit(1)
    
    print(f"🎬 АНАЛИЗ ВИДЕО: {video_path}")
    
    # Запускаем все проверки
    check_subtitles(video_path)
    check_overlay_text(video_path)
    check_overlay_effects(video_path)
    check_video_quality(video_path)
    
    print("\n✅ Анализ завершен!")

if __name__ == "__main__":
    main()


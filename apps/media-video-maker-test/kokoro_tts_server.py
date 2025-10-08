#!/usr/bin/env python3
from flask import Flask, request, jsonify, send_file
import os
import tempfile
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)

# Простая имитация Kokoro TTS для демонстрации
class KokoroTTS:
    def __init__(self):
        self.voices = {
            'en_male_1': {'pitch': 1.0, 'speed': 1.0, 'gender': 'male'},
            'en_male_2': {'pitch': 0.8, 'speed': 0.9, 'gender': 'male'},
            'en_female_1': {'pitch': 1.3, 'speed': 1.1, 'gender': 'female'},
            'en_female_2': {'pitch': 1.5, 'speed': 1.0, 'gender': 'female'},
        }
    
    def synthesize(self, text, voice='en_male_1', speed=1.0, pitch=0, volume=1.0):
        try:
            voice_params = self.voices.get(voice, self.voices['en_male_1'])
            espeak_voice = 'en+m3' if voice_params['gender'] == 'male' else 'en+f3'
            espeak_speed = int(150 * speed * voice_params['speed'])
            espeak_pitch = int(50 + pitch + (voice_params['pitch'] - 1.0) * 20)
            
            with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp_file:
                text_escaped = text.replace("'", "'\\''")
                cmd = f"echo '{text_escaped}' | espeak -s {espeak_speed} -p {espeak_pitch} -v {espeak_voice} -w {tmp_file.name}"
                logger.info(f"Running: {cmd}")
                result = os.system(cmd)
                if result != 0:
                    raise Exception(f"espeak failed with code {result}")
                return tmp_file.name
        except Exception as e:
            logger.error(f"Synthesis error: {e}")
            raise

kokoro = KokoroTTS()

@app.route('/tts/voices', methods=['GET'])
def get_voices():
    return jsonify({
        'voices': list(kokoro.voices.keys()),
        'details': kokoro.voices
    })

@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'service': 'kokoro-tts'})

@app.route('/tts/synthesize', methods=['POST'])
def synthesize():
    data = request.json
    text = data.get('text', '')
    voice = data.get('voice', 'en_male_1')
    speed = data.get('speed', 1.0)
    pitch = data.get('pitch', 0)
    volume = data.get('volume', 1.0)
    
    if not text:
        return jsonify({'error': 'No text provided'}), 400
    
    try:
        logger.info(f"Synthesizing: {text[:50]}...")
        audio_file = kokoro.synthesize(text, voice, speed, pitch, volume)
        return send_file(audio_file, as_attachment=True, download_name='kokoro_output.wav')
    except Exception as e:
        logger.error(f"Synthesis failed: {e}")
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8081))
    logger.info(f"Starting Kokoro TTS server on port {port}")
    app.run(host='0.0.0.0', port=port, debug=False)

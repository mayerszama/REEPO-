import { resolveVoiceTrack } from './src/audio/TTSService.js';
import { PlanInput } from './src/types/plan.js';

const testInput: PlanInput = {
  files: [{
    id: "test",
    src: "/root/media-video-maker-test/assets/CRIME_MATERIAL/20250807_0037_No Prompt Available_loop_01k20hmw2zfzqrgr5zfzqrgr5xm3sftb72.mp4",
    type: "video",
    trimStart: 0,
    trimEnd: 6
  }],
  tts: {
    provider: "kokoro",
    endpoint: "http://localhost:8081/tts/synthesize"
  },
  ttsText: "The shadows whispered secrets in the abandoned hospital.",
  transcribeAudio: true,
  burnSubtitles: true,
  width: 1080,
  height: 1920,
  fps: 30,
  durationPerPhoto: 2.0,
  outputFormat: "mp4"
};

async function testTTS() {
  try {
    console.log("Testing TTS...");
    const voicePath = await resolveVoiceTrack(testInput, "/tmp/test");
    console.log("Voice path:", voicePath);
  } catch (e) {
    console.error("TTS Error:", e);
  }
}

testTTS();

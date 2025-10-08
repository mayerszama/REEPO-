from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
import uvicorn
import tempfile
import os
import soundfile as sf

try:
    from kokoro import KPipeline  # pip install kokoro>=0.9.2
except Exception:  # fallback to local repo if available
    import sys
    sys.path.append("/app")
    from kokoro import KPipeline  # type: ignore


app = FastAPI(title="Kokoro TTS FastAPI Wrapper", version="1.0")


class SynthesizeRequest(BaseModel):
    text: str
    voice: str | None = None
    speed: float | None = 1.0
    format: str | None = "wav"  # wav | mp3


PIPELINE = None


def get_pipeline():
    global PIPELINE
    if PIPELINE is None:
        PIPELINE = KPipeline(lang_code="a")
    return PIPELINE


def list_voices():
    voices_dir = "/app/voices"
    items = []
    try:
        for name in os.listdir(voices_dir):
            if name.endswith(".pt"):
                vid = name[:-3]
                items.append({"id": vid})
    except Exception:
        items = [{"id": "af_heart"}]
    return items


@app.get("/health")
def health():
    return {"ok": True, "service": "kokoro-tts", "voices": len(list_voices())}


@app.get("/voices")
def voices():
    return {"ok": True, "voices": list_voices()}


@app.post("/synthesize")
def synthesize(req: SynthesizeRequest):
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="text is required")

    voice = req.voice or "af_heart"
    fmt = (req.format or "wav").lower()

    pipeline = get_pipeline()
    generator = pipeline(text, voice=voice)
    audio = None
    for i, (_gs, _ps, audio_chunk) in enumerate(generator):
        audio = audio_chunk
        break
    if audio is None:
        raise HTTPException(status_code=500, detail="tts generation failed")

    with tempfile.TemporaryDirectory() as td:
        out_path = os.path.join(td, f"voice.{fmt}")
        wav_path = os.path.join(td, "voice.wav")
        sf.write(wav_path, audio, 24000)
        if fmt == "wav":
            final_path = wav_path
        else:
            # convert to mp3 via ffmpeg if needed
            os.system(f"ffmpeg -y -i {wav_path} -c:a libmp3lame -q:a 2 {out_path} >/dev/null 2>&1")
            final_path = out_path
        with open(final_path, "rb") as f:
            data = f.read()
        media_type = "audio/wav" if fmt == "wav" else "audio/mpeg"
        headers = {"X-Voice": voice}
        return Response(content=data, media_type=media_type, headers=headers)


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)



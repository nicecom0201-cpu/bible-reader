"""시편 23편 음성 샘플 생성 (Supertonic 3, 모든 기본 목소리)."""
import json, os, subprocess, sys, pathlib
import numpy as np
from supertonic import TTS

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
books = json.load(open("bible.json", encoding="utf-8"))
psa = next(b for b in books if b["id"] == "PSA")
verses = [t for _, t in psa["chapters"]["23"]]

tts = TTS(model="supertonic-3", auto_download=True)
vdir = None
for p in pathlib.Path.home().joinpath(".cache").rglob("voice_styles"):
    vdir = p; break
names = sorted(x.stem for x in vdir.glob("*.json")) if vdir else ["M1", "F1"]
print("voices:", names)
for name in names:
    style = tts.get_voice_style(voice_name=name)
    parts = []
    for v in verses:
        wav, _ = tts.synthesize(v, voice_style=style, lang="ko", total_steps=16, speed=0.92)
        w = np.asarray(wav).reshape(-1)
        parts += [w, np.zeros(int(tts.sample_rate * 0.7) if hasattr(tts, "sample_rate") else 31500, dtype=w.dtype)]
    full = np.concatenate(parts)
    wavp = out / f"{name}.wav"
    tts.save_audio(full, str(wavp))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wavp), "-ac", "1", "-b:a", "64k", str(out / f"시편23_{name}.mp3")], check=True)
    wavp.unlink()
    print("done", name)

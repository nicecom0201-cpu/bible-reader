"""성경 전체 음성 생성 (개역한글판) (Supertonic 3). 사용법: python tts/gen_full.py SHARD TOTAL OUTDIR"""
import json, re, subprocess, sys, pathlib
import numpy as np
from supertonic import TTS

VOICE = "M5"; SPEED = 0.92; STEPS = 16; GAP = 0.7
shard, total, out = int(sys.argv[1]), int(sys.argv[2]), pathlib.Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
books = json.load(open("bible.json", encoding="utf-8"))

chapters = [(b["id"], int(c), [t for _, t in vs]) for b in books for c, vs in b["chapters"].items()]
# 글자 수 기준으로 균등 분배 (긴 장부터 가장 가벼운 묶음에 배정)
loads = [0] * total; mine = []
for item in sorted(chapters, key=lambda x: -sum(map(len, x[2]))):
    k = loads.index(min(loads)); loads[k] += sum(map(len, item[2]))
    if k == shard: mine.append(item)

def clean(t):
    t = re.sub(r"\([^)]*[\u4e00-\u9fff][^)]*\)", "", t)      # (神) 같은 한자 괄호 제거
    t = t.replace("`", "").replace("'", "").replace('"', "")
    t = re.sub(r"\s+([!?.,])", r"\1", t)
    t = re.sub(r"[()\[\]<>]", " ", t)
    return re.sub(r"\s+", " ", t).strip() or "."

tts = TTS(model="supertonic-3", auto_download=True)
style = tts.get_voice_style(voice_name=VOICE)
sr = getattr(tts, "sample_rate", 44100)
timings = {}
for n, (bid, ch, verses) in enumerate(mine, 1):
    parts, starts, pos = [], [], 0.0
    for v in verses:
        wav, _ = tts.synthesize(clean(v), voice_style=style, lang="ko", total_steps=STEPS, speed=SPEED)
        w = np.asarray(wav, dtype=np.float32).reshape(-1)
        starts.append(round(pos, 3)); parts.append(w); pos += len(w) / sr
        parts.append(np.zeros(int(sr * GAP), np.float32)); pos += GAP
    name = f"{bid}_{ch:03d}"
    wavp = out / f"{name}.wav"
    tts.save_audio(np.concatenate(parts), str(wavp))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wavp), "-ac", "1", "-ar", "24000",
                    "-b:a", "40k", str(out / f"{name}.mp3")], check=True)
    wavp.unlink()
    timings[f"{bid}:{ch}"] = starts + [round(pos, 3)]
    print(f"[{shard}] {n}/{len(mine)} {name} {pos:.1f}s", flush=True)
json.dump(timings, open(out / f"timings_{shard:02d}.json", "w"), separators=(",", ":"))

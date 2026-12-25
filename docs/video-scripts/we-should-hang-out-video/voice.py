"""Record the narration in vo.json with the local Kokoro voices. Usage: python voice.py <output folder>"""
import json, os, subprocess, sys
import kokoro_onnx, numpy as np, soundfile as sf
P = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
H = os.path.expanduser('~/.cache/hyperframes/tts/')
MODEL, VOICES = H + 'models/kokoro-v1.0.onnx', H + 'voices/voices-v1.0.bin'
if not (os.path.exists(MODEL) and os.path.exists(VOICES)):
    # HyperFrames downloads the Kokoro model on its first text-to-speech run.
    subprocess.run(['npx', 'hyperframes', 'tts', 'Hello.', '--output', OUT + '/_first-run.wav'], cwd=P, check=True)
k = kokoro_onnx.Kokoro(MODEL, VOICES)
for v in json.load(open(P + '/vo.json')):
    a, sr = k.create(v['say'], voice=v['voice'], speed=v['speed'], lang='en-us')
    i = np.where(abs(a) > .01)[0]; a = a[max(0, i[0] - 600):i[-1] + 2400]
    sf.write(f"{OUT}/{v['f']}.wav", a / abs(a).max() * .85, sr); print(v['f'], round(len(a) / sr, 2), 's')

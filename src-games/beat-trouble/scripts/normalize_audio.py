"""
נרמול הצלילים מ-ElevenLabs למשחק:
    python scripts/normalize_audio.py art-src/audio src/assets/audio

ElevenLabs מחזיר עוצמות שונות מאוד (נמדד -12 עד -40 LUFS). כאן: חיתוך שקט
בהתחלה ובסוף, מונו, הבאה ל-‎-20 LUFS (UI ונצנוץ קצת מתחת), limiter, fade-out
של 40ms, mp3 ‎96k. הרכות באה מהגוון בפרומפט (art-src/sounds.txt), לא מהעוצמה.

ייצור מחדש של צליל:
    node ../../scripts/generate-sound.mjs --file src-games/beat-trouble/art-src/sounds.txt \
         --out src-games/beat-trouble/art-src/audio --only boom_wrong     (מהשורש של הריפו)
"""
import re, subprocess, sys
from pathlib import Path
src = Path(sys.argv[1]); dst = Path(sys.argv[2]); dst.mkdir(parents=True, exist_ok=True)
# יעד עוצמה: הכול -20 LUFS (רך בגוון, לא בעוצמה). UI ונצנוץ קצת מתחת, כי הם תכופים.
TARGET = {'ui_tap': -24, 'star_pop': -22, 'hop': -26}
def lufs(path, af=''):
    out = subprocess.run(['ffmpeg','-hide_banner','-i',str(path),'-af',(af+',' if af else '')+'ebur128=peak=true','-f','null','-'],capture_output=True,text=True,encoding='utf-8',errors='replace').stderr
    i = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', out)[-1]); pk = float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', out)[-1])
    return i, pk
TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.01,aformat=channel_layouts=mono'
for f in sorted(src.glob('*.mp3')):
    name = f.stem; tgt = TARGET.get(name, -20)
    i, pk = lufs(f, TRIM)
    gain = tgt - i
    af = f"{TRIM},volume={gain:.2f}dB,alimiter=limit=0.84:attack=2:release=40:level=false,areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse"
    out = dst / f'{name}.mp3'
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(f),'-af',af,'-ar','44100','-ac','1','-c:a','libmp3lame','-b:a','96k',str(out)],check=True)
    # fade-out של 40ms בסוף (אחרי שהזנב השקט נחתך)
    d = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(out)],capture_output=True,text=True).stdout)
    tmp = out.with_suffix('.tmp.mp3')
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(out),'-af',f'afade=t=out:st={max(0,d-0.04):.3f}:d=0.04','-c:a','libmp3lame','-b:a','96k',str(tmp)],check=True)
    tmp.replace(out)
    i2, pk2 = lufs(out)
    print(f'{name:14s} {i:6.1f} -> {i2:6.1f} LUFS  peak {pk2:5.1f}  dur {d:.2f}s  {out.stat().st_size//1024}KB')

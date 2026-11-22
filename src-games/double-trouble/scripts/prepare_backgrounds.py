"""
רקעים חדשים + מסכות לשכבות האנימציה. נפרד מ-prepare_assets.py (שמייצר מחדש את כל הספרייטים).

    python scripts/prepare_backgrounds.py

קלט (מחוץ לגיט): Design.info/art-originals/*.jpg (1536x2752, Gemini)
פלט:
  src/assets/bg/{harbor,volcano,village,skull}.webp   1024 רוחב, כמו החמישה הקודמים
  src/assets/bg/volcano-glow.webp   רק הסדקים הזוהרים (צבע על שחור) - שכבה אדיטיבית שפועמת
  src/assets/bg/lagoon-water.webp   מסכת מים (אפור): איפה מותר לנצנוץ (לא על החול והצמחייה)
  src/render/ambientMeta.ts         נקודות פליטה לגיצים/עשן בהר הגעש (u,v בתמונה)
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Design.info" / "art-originals"
OUT = ROOT / "src" / "assets" / "bg"
W = 1024

NEW = {"harbor": "harbor docks.jpg", "volcano": "volcanic island.jpg",
       "village": "tropical village.jpg", "skull": "skull island.jpg"}


def load(name: str) -> Image.Image:
    im = Image.open(SRC / name).convert("RGB")
    return im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)


def backgrounds():
    for key, file in NEW.items():
        path = OUT / f"{key}.webp"
        load(file).save(path, "WEBP", quality=80, method=6)
        print(f"{path.name:18s} {path.stat().st_size // 1024}KB")


def hsv(a: np.ndarray):
    im = Image.fromarray(a.astype(np.uint8)).convert("HSV")
    h, s, v = [np.asarray(c).astype(np.float32) for c in im.split()]
    return h * 360 / 255, s / 255, v / 255


def volcano_glow():
    im = load(NEW["volcano"])
    a = np.asarray(im).astype(np.float32)
    h, s, v = hsv(a)
    # לבה: כתום-צהוב רווי ובהיר. הרקע אפור (רוויה נמוכה), הסלעים כהים.
    k = np.clip((s - 0.55) / 0.25, 0, 1) * np.clip((v - 0.6) / 0.25, 0, 1) * ((h > 8) & (h < 55))
    glow = Image.fromarray((a * k[..., None]).astype(np.uint8))
    # הילה רכה סביב הסדק - זה מה שפועם
    halo = glow.filter(ImageFilter.GaussianBlur(6))
    out = np.clip(np.asarray(glow).astype(np.float32) + np.asarray(halo).astype(np.float32) * 1.6, 0, 255)
    small = Image.fromarray(out.astype(np.uint8)).resize((512, round(im.height * 512 / W)), Image.LANCZOS)
    path = OUT / "volcano-glow.webp"
    small.save(path, "WEBP", quality=80, method=6)
    print(f"{path.name:18s} {path.stat().st_size // 1024}KB")

    # נקודות פליטה: מרכזי סדקים, דילול לרשת של 40px
    ys, xs = np.where(k > 0.6)
    seen, pts = set(), []
    for y, x in zip(ys, xs):
        cell = (y // 40, x // 40)
        if cell in seen:
            continue
        seen.add(cell)
        pts.append((round(x / im.width, 4), round(y / im.height, 4)))
    return pts


def lagoon_water():
    im = load("lagoon.jpg")
    a = np.asarray(im).astype(np.float32)
    h, s, v = hsv(a)
    # מים: טורקיז (גוון 165-200), רוויה בינונית ומעלה. דגים וכוכבי ים יוצאים מהמסכה.
    # המים הרדודים ליד החוף בהירים ופחות רוויים; קווי האור הלבנים יוצרים חורים -
    # סוגרים אותם (Max ואז Min גדול יותר, כך שהשוליים נסוגים קצת מהחול)
    m = ((h > 150) & (h < 210) & (s > 0.16) & (v > 0.5)).astype(np.float32)
    mask = (Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
            .filter(ImageFilter.MinFilter(17)).filter(ImageFilter.GaussianBlur(8)))
    mask = mask.resize((256, round(im.height * 256 / W)), Image.LANCZOS)
    path = OUT / "lagoon-water.webp"
    mask.save(path, "WEBP", quality=80, method=6)
    print(f"{path.name:18s} {path.stat().st_size // 1024}KB")


def write_meta(pts):
    lines = [
        "// נוצר ע\"י scripts/prepare_backgrounds.py - לא לערוך ידנית.",
        "// נקודות על הסדקים בהר הגעש: [u, v] בתמונה (0..1, v=0 למעלה). מכאן יוצאים גיצים ועשן.",
        "export const VOLCANO_VENTS: ReadonlyArray<readonly [number, number]> = [",
    ]
    for i in range(0, len(pts), 6):
        lines.append("  " + " ".join(f"[{u}, {v}]," for u, v in pts[i:i + 6]))
    lines.append("];")
    (ROOT / "src" / "render" / "ambientMeta.ts").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"ambientMeta.ts     {len(pts)} vents")


if __name__ == "__main__":
    backgrounds()
    write_meta(volcano_glow())
    lagoon_water()

"""
רקעי העולמות של Beat Trouble: JPG מ-Gemini → webp ברוחב 1024.

    python scripts/prepare_backgrounds.py

קלט (מחוץ לגיט): Design.info/art-originals/bg-*.jpg (1536x2752, 9:16)
פלט: src/assets/bg/<key>.webp
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Design.info" / "art-originals"
OUT = ROOT / "src" / "assets" / "bg"
W = 1024

KEYS = ["street", "studio", "rooftop", "skatepark", "subway", "court", "disco", "stage"]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for key in KEYS:
        im = Image.open(SRC / f"bg-{key}.jpg").convert("RGB")
        im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
        path = OUT / f"{key}.webp"
        im.save(path, "WEBP", quality=80, method=6)
        print(f"{path.name:16s} {im.size} {path.stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()

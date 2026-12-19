#!/usr/bin/env python3
"""בונה את assets/avatars/ (מה שהאתר צורך) מתוך Design.info/Design 2.0 (מקור, מחוץ לגיט).

    python scripts/avatar-publish.py            # כל הדמויות
קורא: <char>-prices.json + <char>/anchors/*.json + price-rules.json. נכשל אם סט לא מסתכם ביעד.
כותב: assets/avatars/catalog.json, <char>/*.webp, <char>/icons/<item>.webp, <char>/thumb.webp. חינם, בלי API.
"""
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Design.info" / "Design 2.0"
OUT = ROOT / "assets" / "avatars"
# לאן הדמות מסתכלת בציור. המבוך משקף לפי זה כדי לקבל 4 כיוונים מ-2 ציורים.
CHARS = {"witch": {"front": "left", "back": "right"}, "ballerina": {"front": "right", "back": "left"}, "inventor": {"front": "right", "back": "left"}}
ICON = 256

load = lambda p: json.loads(p.read_text(encoding="utf-8"))
rules = load(SRC / "price-rules.json")


def publish(char, facing):
    prices, base = load(SRC / f"{char}-prices.json"), load(SRC / char / "anchors" / f"{char}.json")
    total = sum(i["price"] for i in prices["items"])
    bad = [i["id"] for i in prices["items"] if not (i["price"] == rules["petPrice"] if i["slot"] == "pet" else i["price"] in rules["tiers"])]
    if total != rules["target"] or bad:
        sys.exit(f"{char}: sum {total} (target {rules['target']}), off-tier: {bad}")
    dst = OUT / char
    (dst / "icons").mkdir(parents=True, exist_ok=True)
    written = {"thumb.webp"}

    def copy(rel):  # "../witch/out/staff.webp" (יחסי ל-lab/) -> "witch/staff.webp" (יחסי לקטלוג)
        src = (SRC / "lab" / rel).resolve()
        shutil.copyfile(src, dst / src.name)
        written.add(src.name)
        return f"{char}/{src.name}", Image.open(src).size

    directions = {}
    for d, v in base["directions"].items():
        hands = {k: {"image": copy(h["image"])[0], "z": h["z"]} for k, h in v.get("hands", {}).items()}
        directions[d] = {"image": copy(v["image"])[0], "z": v["z"], "anchors": v["anchors"], "hands": hands}

    items = []
    for p in prices["items"]:
        acc = load(SRC / char / "anchors" / f"acc-{p['id']}.json")
        images = {}
        for d, im in acc["images"].items():
            src, size = copy(im["src"])
            images[d] = {**im, "src": src, "size": list(size)}
        icon = Image.open(SRC / "lab" / (acc.get("icon") or acc["images"]["front"]["src"])).convert("RGBA")
        icon = icon.crop(icon.getbbox())
        icon.thumbnail((ICON, ICON), Image.LANCZOS)
        icon.save(dst / "icons" / f"{p['id']}.webp", "WEBP", quality=88, method=6)
        written.add(f"icons/{p['id']}.webp")
        keep = {k: acc[k] for k in ("anchor", "parent", "anchors", "hand") if acc.get(k) is not None}
        items.append({**p, **keep, "images": images, "place": acc["place"], "icon": f"{char}/icons/{p['id']}.webp"})

    thumb = Image.open(SRC / "lab" / base["directions"]["front"]["image"]).convert("RGBA")
    thumb = thumb.crop(thumb.getbbox())
    thumb.thumbnail((320, 400), Image.LANCZOS)
    thumb.save(dst / "thumb.webp", "WEBP", quality=88, method=6)
    # דורסים במקום ומוחקים רק קבצים ישנים: Google Drive נועל תיקיות, ומחיקה מלאה נכשלת באמצע
    for f in [f for f in dst.rglob("*") if f.is_file() and f.relative_to(dst).as_posix() not in written]:
        f.unlink()
    size = sum(f.stat().st_size for f in dst.rglob("*") if f.is_file())
    print(f"{char}: {len(items)} items, sum {total}, {size / 1024:.0f} KB")
    return {"id": char, "label": prices["label"], "facing": facing, "thumb": f"{char}/thumb.webp", "base": {"directions": directions}, "items": items}


OUT.mkdir(parents=True, exist_ok=True)
catalog = {"v": 1, "note": "Built by scripts/avatar-publish.py. Do not edit by hand.", "target": rules["target"], "characters": [publish(c, f) for c, f in CHARS.items()]}
(OUT / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")

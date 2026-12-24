#!/usr/bin/env python3
"""בונה את assets/avatars/ (מה שהאתר צורך) מתוך Design.info/Design 2.0 (מקור, מחוץ לגיט).

    python scripts/avatar-publish.py            # כל הדמויות
קורא: <char>-prices.json + <char>/anchors/*.json + price-rules.json. נכשל אם סט לא מסתכם ביעד.
כותב: assets/avatars/catalog.json, <char>/*.webp, <char>/icons/<item>.webp, <char>/thumb.webp. חינם, בלי API.

הליכה: אם יש <char>/anchors/legs.json, הרגליים נחתכות מהציור הקיים לשכבות <char>/legs/*.webp.
בלי הקובץ הדמות עובדת רגיל, רק בלי הליכה.
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Design.info" / "Design 2.0"
OUT = ROOT / "assets" / "avatars"
# לאן הדמות מסתכלת בציור. המבוך משקף לפי זה כדי לקבל 4 כיוונים מ-2 ציורים.
CHARS = {"witch": {"front": "left", "back": "right"}, "ballerina": {"front": "right", "back": "left"}, "inventor": {"front": "right", "back": "left"},
         "navigator": {"front": "right", "back": "left"}, "alchemist": {"front": "right", "back": "left"},
         "dancer": {"front": "right", "back": "left"}, "pirate": {"front": "right", "back": "left"},
         "guardian": {"front": "right", "back": "left"}}
ICON = 256
UP, SOFT = 34, 12  # כמה הרגל נמשכת מתחת לבד, וכמה פיקסלים התפר נמוג

load = lambda p: json.loads(p.read_text(encoding="utf-8"))
rules = load(SRC / "price-rules.json")

pixels = lambda p: np.asarray(Image.open(p).convert("RGBA")).astype(float)


# הקו שמפריד בין הרגליים: ליד הקו שסומן ביד (split), דרך הרווח האמיתי. איפה שהרגליים נוגעות - דרך קו המתאר הכהה
def seam(im, rig):
    cut, reach = rig["cut"], 16
    rough = np.interp(np.arange(1024), [p[1] for p in rig["split"]], [p[0] for p in rig["split"]]).round().astype(int)
    off = np.arange(-reach, reach + 1)
    cost = np.empty((1024 - cut, len(off)))
    for i, y in enumerate(range(cut, 1024)):
        px = im[y, rough[y] + off]
        cost[i] = px[:, 3] / 255 * (0.3 + 0.7 * px[:, :3].mean(axis=1) / 255) + np.abs(off) * 0.004
    best, back = cost.copy(), np.zeros(cost.shape, int)
    for i in range(1, len(cost)):  # המסלול הזול ביותר מלמעלה למטה, עד 2 פיקסלים הצידה בכל שורה
        for j in range(len(off)):
            lo = max(0, j - 2)
            k = lo + int(np.argmin(best[i - 1, lo:j + 3]))
            best[i, j], back[i, j] = cost[i, j] + best[i - 1, k], k
    line, j = rough.astype(float), int(np.argmin(best[-1]))
    for i in range(len(cost) - 1, -1, -1):
        line[cut + i] = rough[cut + i] + off[j]
        j = back[i, j]
    line[:cut] = line[cut]
    return line[:, None]


# גוף שלם -> under (מה שמאחורי הרגליים), a, b (הרגליים), over (הגוף, נמוג מעל התפר) ונקודת הסיבוב של כל רגל
def split_body(im, rig, line):
    cut, soft, cape = rig["cut"], rig.get("soft", SOFT), rig.get("cape")
    yy, xx = np.mgrid[0:1024, 0:1024]
    x0, x1 = rig.get("x", (250, 780))
    sides = {"a": xx < line, "b": xx >= line}
    under, over = im.copy(), im.copy()
    out, pivots = {"under": under, "over": over}, {}
    for name, side in sides.items():
        own = side & (xx > x0) & (xx < x1)
        if cape:  # עד סוף הגלימה הרגל היא רק מה שבין הקצוות שלה: [שורה, שמאל, ימין]
            edge = np.array(cape[name], float)
            l, r = (np.interp(np.arange(1024), edge[:, 0], edge[:, n])[:, None] for n in (1, 2))
            own = np.where(yy < cape["to"], (xx >= l) & (xx <= r), own)
            for y in range(cut - soft, cape["to"]):  # הגלימה שמאחורי הרגל: ממשיכים אותה פנימה משני הצדדים
                a, b = int(l[y, 0]) - 3, int(r[y, 0]) + 3
                mid = (a + b) // 2
                rows = slice(y - 4, y + 5) if y < cape["to"] - 24 else slice(y, y + 1)  # חציון: כוכב על הגלימה לא נמרח לפס
                under[y, a:mid], under[y, mid:b + 1] = np.median(im[rows, a - 2], axis=0), np.median(im[rows, b + 2], axis=0)
            under[(yy >= cape["to"]) & own, 3] = 0
        else:
            under[(yy >= cut) & own, 3] = 0
        leg = im.copy()
        leg[~((yy >= cut) & own), 3] = 0
        cols = np.where(leg[cut + 2, :, 3] > 128)[0]
        c0, c1 = int(cols.min()), int(cols.max())
        mid = (c0 + c1) // 2
        # ממשיכים את הרגל למעלה, מתחת לבד. נכנסת קצת פנימה, כדי שלא תציץ מהצד כשהרגל מסתובבת
        for y in range(cut - UP, cut):
            solid = im[y, :, 3] > 200
            l = mid - int(np.argmin(solid[mid::-1])) + 1 if solid[mid] else mid
            r = mid + int(np.argmin(solid[mid:])) - 1 if solid[mid] else mid
            inset = int((cut - y) * 0.35)
            l, r = max(l, c0) + inset, min(r, c1) - inset
            leg[y] = 0
            if l < r:
                leg[y, l:r + 1] = im[cut + 1, l:r + 1]
        # שברים של קו המתאר של הרגל השנייה: משאירים רק את החלק שמחובר לרגל
        flood = Image.fromarray(((leg[..., 3] > 16) * 255).astype("uint8")).copy()  # fromarray לבד הוא לקריאה בלבד
        ImageDraw.floodfill(flood, (mid, cut + 4), 128)
        near = np.asarray(flood.point(lambda v: 255 * (v == 128)).filter(ImageFilter.MaxFilter(3))) > 0
        leg[~near, 3] = 0
        out[name], pivots[name] = leg, [mid, cut - soft // 2]
    under[yy < cut - soft, 3] = 0
    over[..., 3] *= np.clip((cut - yy) / soft, 0, 1)
    return out, pivots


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

    rig_file = SRC / char / "anchors" / "legs.json"
    rigs = load(rig_file) if rig_file.exists() else {}
    pivots, lines = {}, {}

    def layer(name, im):  # שומר רק את החלק שמצויר, ואת המקום שלו על הקנבס
        pic = Image.fromarray(im.astype("uint8"))
        box = pic.getchannel("A").getbbox()
        if not box:
            return None
        (dst / "legs").mkdir(exist_ok=True)
        pic.crop(box).save(dst / "legs" / f"{name}.webp", "WEBP", quality=90, method=6)
        written.add(f"legs/{name}.webp")
        return {"src": f"{char}/legs/{name}.webp", "at": list(box[:2])}

    def body_legs(rel, d):  # בסיס, או בגד שמחליף אותו
        if d not in rigs:
            return {}
        src = SRC / "lab" / rel
        im = pixels(src)
        if d not in lines:  # הבסיס ראשון. בגדים ונעליים נחתכים בדיוק באותו קו, כדי שילכו יחד
            lines[d] = seam(im, rigs[d])
        parts, pivots[d] = split_body(im, rigs[d], lines[d])
        out = {n: layer(f"{src.stem}-{n}", im) for n, im in parts.items()}
        return {"legs": {**{n: v for n, v in out.items() if v}, "pivots": pivots[d]}}

    def worn_legs(rel, d):  # נעליים: כל נעל הולכת עם הרגל שלה. שכבה שכולה מעל הרגליים (קסדה) לא נחתכת
        src = SRC / "lab" / rel
        im = pixels(src)
        rows = np.where((im[..., 3] > 0).any(axis=1))[0]
        if d not in rigs or rows.max() < rigs[d]["cut"]:
            return {}
        if rows.min() < rigs[d]["cut"]:
            sys.exit(f"{char}: {src.name} covers both the body and the legs, cannot split it")
        left = np.arange(1024)[None, :] < lines[d]
        out = {n: layer(f"{src.stem}-{n}", np.dstack([im[..., :3], im[..., 3] * side])) for n, side in (("a", left), ("b", ~left))}
        return {"legs": {**out, "pivots": pivots[d]}}

    directions = {}
    for d, v in base["directions"].items():
        hands = {k: {"image": copy(h["image"])[0], "z": h["z"]} for k, h in v.get("hands", {}).items()}
        directions[d] = {"image": copy(v["image"])[0], "z": v["z"], "anchors": v["anchors"], "hands": hands, **body_legs(v["image"], d)}

    items = []
    for p in prices["items"]:
        acc = load(SRC / char / "anchors" / f"acc-{p['id']}.json")
        images = {}
        for d, im in acc["images"].items():
            src, size = copy(im["src"])
            cut = body_legs if im.get("replacesBase") else worn_legs if im.get("layer") else lambda *_: {}
            images[d] = {**im, "src": src, "size": list(size), **cut(im["src"], d)}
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

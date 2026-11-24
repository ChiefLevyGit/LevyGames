"""
הרקדנית, הבומבוקס והמדבקה: מהגיליונות של אלעד (Gemini, רקע ירוק) לספרייטים.

    python scripts/prepare_dancer.py            מייצר את הכל
    python scripts/prepare_dancer.py --preview  רק תצוגה ממוספרת של הדמויות שזוהו (Design.info/preview-*.png)

קלט (מחוץ לגיט): Design.info/art-originals/
פלט: src/assets/sprites/dancer-*.webp, boombox-*.webp, sticker.webp + src/render/dancerSheets.ts

איך:
  1. מפתח ירוק: כמה הפיקסל "ירוק יותר" מהאדום והכחול → שקיפות, עם קצה רך ו-despill
     (שאריות ירוק בשוליים הופכות לאפור). הדמות בלי ירוק בכלל (הוראה בפרומפט).
  2. קו הקרקע הירוק-כהה שצויר בכל שורה: שורה במסכה שמכסה >45% מהרוחב = קו → מוחק,
     ושומר את ה-y שלו - זה קו הרגליים של השורה (גם בקפיצה, כשהרגליים באוויר).
  3. פיצול לדמויות: רצועות אופקיות לפי שורות ריקות, ובכל רצועה עמודות לפי עמודות ריקות.
     טקסט (מעלות בסיבוב) נופל כרכיב קטן ומסונן.
  4. בחירת פריימים לפי אינדקס (FRAMES), נרמול לגובה עמידה אחיד, ויישור לקו הקרקע.
"""
import sys
sys.stdout.reconfigure(encoding="utf-8")
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Design.info" / "art-originals"
OUT = ROOT / "src" / "assets" / "sprites"
META = ROOT / "src" / "render" / "dancerSheets.ts"
PREVIEW = ROOT / "Design.info"

STAND_H = 420  # גובה עמידה אחיד בפיקסלים, כמו בפיראטית
BOTTOM_PAD = 3


# ── מפתח ירוק ───────────────────────────────────────────────────────────────
def key_green(img: Image.Image) -> np.ndarray:
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    green = g - np.maximum(r, b)  # כמה ירוק "עודף"
    # מעל 70 = רקע מלא, מתחת ל-25 = דמות מלאה, ביניהם קצה רך
    alpha = np.clip((70 - green) / 45, 0, 1)
    # despill: בקצוות, הירוק העודף מוחלף בממוצע האדום/כחול
    spill = np.clip(green, 0, None) * (alpha < 1)
    g2 = np.where(spill > 0, np.maximum(r, b) + np.minimum(spill, 8), g)
    out = np.dstack([r, g2, b, alpha * 255]).clip(0, 255).astype(np.uint8)
    return out


def ground_lines(rgba: np.ndarray) -> tuple[np.ndarray, list[int]]:
    """מוחק קווי קרקע (שורות שהמסכה מכסה ברובן) ומחזיר את ה-y שלהם.
    הקו עצמו ירוק-כהה: עודף ירוק נמוך מדי למפתח, אז מזהים גם לפי צבע."""
    a = rgba.astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    darkgreen = (g > r + 15) & (g > b + 15) & (g < 200)
    mask = (rgba[..., 3] > 128) | darkgreen
    w = rgba.shape[1]
    cover = darkgreen.sum(axis=1) / w
    rows = np.where(cover > 0.45)[0]
    lines: list[int] = []
    for y in rows:
        if not lines or y - lines[-1][-1] > 2:
            lines.append([y])
        else:
            lines[-1].append(y)
    ys = []
    out = rgba.copy()
    for grp in lines:
        y0, y1 = grp[0], grp[-1]
        band = slice(max(0, y0 - 2), y1 + 3)
        out[band, :, 3] = np.where(darkgreen[band], 0, out[band, :, 3])
        ys.append(int(round((y0 + y1) / 2)))
    _ = mask
    return out, ys


def runs(profile: np.ndarray, min_gap: int, min_len: int) -> list[tuple[int, int]]:
    """קטעים רציפים שבהם profile > 0, כשרווח קטן מ-min_gap מתמזג"""
    on = np.where(profile > 0)[0]
    if not len(on):
        return []
    segs = [[on[0], on[0]]]
    for x in on[1:]:
        if x - segs[-1][1] <= min_gap:
            segs[-1][1] = x
        else:
            segs.append([x, x])
    return [(int(s), int(e) + 1) for s, e in segs if e - s + 1 >= min_len]


def split_widest(prof: np.ndarray, cols: list[tuple[int, int]], want: int) -> list[tuple[int, int]]:
    """דמויות שנוגעות זו בזו (ידיים מושטות): מפצלים את הקטע הרחב ביותר בעמודה
    עם הכי מעט גוף, באמצע הקטע - עד שיש want קטעים"""
    cols = list(cols)
    while len(cols) < want:
        k = max(range(len(cols)), key=lambda n: cols[n][1] - cols[n][0])
        x0, x1 = cols[k]
        a, b = x0 + (x1 - x0) // 4, x1 - (x1 - x0) // 4
        cut = a + int(np.argmin(prof[a:b]))
        cols[k : k + 1] = [(x0, cut), (cut, x1)]
    return cols


def figures(rgba: np.ndarray, want: list[int] | None = None) -> list[dict]:
    """דמויות לפי שורות ואז עמודות. ground = התחתית הנמוכה ביותר בשורה
    (שם הרגליים של מי שעומדת; קופצת נשארת מעליו)."""
    alpha = rgba[..., 3] > 100
    h, w = alpha.shape
    bands = runs(alpha.sum(axis=1), min_gap=12, min_len=int(h * 0.12))
    found = []
    for bi, (y0, y1) in enumerate(bands):
        sub = alpha[y0:y1]
        prof = sub.sum(axis=0)
        cols = runs(prof, min_gap=6, min_len=int(w * 0.02))
        # טקסט/רעש: עמודה שהגוף בה נמוך מ-40% מגובה הרצועה
        cols = [c for c in cols if np.ptp(np.where(sub[:, c[0]:c[1]].any(axis=1))[0]) > (y1 - y0) * 0.4]
        if want and bi < len(want) and len(cols) < want[bi]:
            cols = split_widest(prof, cols, want[bi])
        row = []
        for x0, x1 in cols:
            ys = np.where(sub[:, x0:x1].any(axis=1))[0]
            row.append({"box": (x0, y0 + int(ys[0]), x1, y0 + int(ys[-1]) + 1)})
        ground = max(f["box"][3] for f in row) if row else y1
        for f in row:
            f["ground"] = ground
        found += row
    return found


def preview(name: str, src: Image.Image, figs: list[dict]) -> None:
    im = src.convert("RGB").copy()
    d = ImageDraw.Draw(im)
    for i, f in enumerate(figs):
        x0, y0, x1, y1 = f["box"]
        d.rectangle([x0, y0, x1, y1], outline=(255, 0, 0), width=4)
        d.text((x0 + 6, y0 + 4), str(i), fill=(255, 0, 0), font_size=48)
        d.line([x0, f["ground"], x1, f["ground"]], fill=(0, 0, 255), width=3)
    im.thumbnail((1400, 1400))
    im.save(PREVIEW / f"preview-{name}.png")


# ── גיליונות הדמות ──────────────────────────────────────────────────────────
# שם בקוד → קובץ, הדמויות שנבחרות (אינדקס; שלילי = שיקוף של הדמות -i, ~0 = שיקוף של 0),
# קנה מידה ('frame' = כל פריים לגובה העמידה, 'sheet' = חציון הגיליון, או רשימת
# הפריימים שעומדים - והשאר בממוצע שלהם), ופיצול צפוי לכל שורה.
MIRROR = 1000  # אינדקס + MIRROR = שיקוף

# פריימים בודדים למסכי ה-DOM: (גיליון, אינדקס בתוך pick) → קובץ
SINGLES: dict[str, list[tuple[int, str]]] = {
    "turn": [(0, "dancer-stand")],
    "happy": [(1, "dancer-cheer")],
    "oops": [(3, "dancer-shrug")],
}

SHEETS: dict[str, dict] = {
    # הסיבוב: אינדקס k = פנייה של k·30° ימינה (yaw חיובי = ימינה, כמו ב-PirateSprite).
    # ב-Gemini כל מבטי הצד פונים ימינה (0-4), אז השמאל = שיקוף. 6 = 150° כפול, 8 = דמות כפולה.
    "turn": {"file": "dancer-turnaround.jpg", "pick": [0, 1, 2, 3, 4, 5, 7, 5 + MIRROR, 4 + MIRROR, 3 + MIRROR, 2 + MIRROR, 1 + MIRROR], "scale": "frame"},
    # קדימה: השורה התחתונה (8 פריימים נקיים). בשורה העליונה היא מסתובבת.
    "walkFront": {"file": "dancer-walk-front.jpg", "pick": list(range(7, 15)), "scale": "sheet"},
    # אחורה: 5 פריימי הליכה נקיים (בשאר הראש מסובב / עומדת)
    "walkBack": {"file": "dancer-walk-back.jpg", "pick": [8, 9, 10, 11, 14], "scale": "sheet"},
    "walkSide": {"file": "dancer-walk-side.jpg", "pick": list(range(8)), "scale": "sheet"},
    # שמחה: 0,1,3,5 עומדות (נמדדות כל אחת); 2 קפיצה מכווצת, 4 סקוואט - בקנה המידה הממוצע
    "happy": {"file": "dancer-happy.jpg", "pick": list(range(6)), "scale": [0, 1, 3, 5], "want": [6]},
    "oops": {"file": "dancer-oops.jpg", "pick": list(range(4)), "scale": "frame"},
}


def load_sheet(file: str, want: list[int] | None = None):
    src = Image.open(SRC / file)
    rgba = key_green(src)
    rgba, lines = ground_lines(rgba)
    return src, rgba, lines, figures(rgba, want)


def upper_center_x(a: np.ndarray) -> float:
    """מרכז הגוף העליון (ראש + חזה): העוגן האופקי, כדי שרגל מושטת לא תזיז את הדמות"""
    h = a.shape[0]
    top = a[: h // 2] > 100
    xs = np.where(top)[1]
    return float(xs.mean()) if len(xs) else a.shape[1] / 2


def build_sheet(name: str, cfg: dict) -> dict:
    src, rgba, _, figs = load_sheet(cfg["file"], cfg.get("want"))
    pick = cfg["pick"]
    heights = [figs[i % MIRROR]["box"][3] - figs[i % MIRROR]["box"][1] for i in pick]
    sc = cfg["scale"]
    if sc == "frame":
        scales = [STAND_H / hgt for hgt in heights]
    elif sc == "sheet":
        scales = [STAND_H / float(np.median(heights))] * len(pick)
    else:
        stand = {i: STAND_H / heights[pick.index(i)] for i in sc}
        mean = float(np.mean(list(stand.values())))
        scales = [stand.get(i, mean) for i in pick]

    parts = []
    for i, k in zip(pick, scales):
        f = figs[i % MIRROR]
        x0, y0, x1, y1 = f["box"]
        crop = rgba[y0:y1, x0:x1]
        if i >= MIRROR:
            crop = crop[:, ::-1]
        im = Image.fromarray(np.ascontiguousarray(crop))
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        a = np.asarray(im)
        lift = round((f["ground"] - y1) * k)  # כמה מעל הקרקע (בקפיצה)
        parts.append((im, upper_center_x(a[..., 3]), lift))

    # תא אחיד: רוחב סביב העוגן, גובה עד הראש הכי גבוה
    left = max(cx for im, cx, _ in parts)
    right = max(im.width - cx for im, cx, _ in parts)
    cell_w = int(np.ceil(left + right)) + 4
    cell_h = max(im.height + lift for im, _, lift in parts) + BOTTOM_PAD + 2
    atlas = Image.new("RGBA", (cell_w * len(parts), cell_h), (0, 0, 0, 0))
    for n, (im, cx, lift) in enumerate(parts):
        x = n * cell_w + round(2 + left - cx)
        y = cell_h - BOTTOM_PAD - lift - im.height
        atlas.alpha_composite(im, (x, y))
    path = OUT / f"dancer-{name}.webp"
    atlas.save(path, "WEBP", quality=88, method=6)
    # פריימים בודדים למסכים (מפה, פתיחה, סיום) - חתוכים צמוד
    for idx, single in SINGLES.get(name, []):
        im = parts[idx][0]
        im.crop(im.getbbox()).save(OUT / f"{single}.webp", "WEBP", quality=90, method=6)
    print(f"{path.name:24s} {len(parts)} פריימים, תא {cell_w}x{cell_h}, {path.stat().st_size // 1024}KB")
    return {"frames": len(parts), "cellW": cell_w, "cellH": cell_h, "bottomPad": BOTTOM_PAD, "standH": STAND_H}


def write_meta(meta: dict[str, dict]) -> None:
    lines = [
        "// נוצר ע\"י scripts/prepare_dancer.py - לא לערוך ידנית.",
        "// גודל כל פריים באטלס, כמה פיקסלים מתחת לרגליים (bottomPad), וגובה הדמות העומדת (standH).",
        "export interface SheetMeta { frames: number; cellW: number; cellH: number; bottomPad: number; standH: number }",
        "export const DANCER_SHEETS = {",
    ]
    for k, m in meta.items():
        lines.append(f"  {k}: {{ frames: {m['frames']}, cellW: {m['cellW']}, cellH: {m['cellH']}, bottomPad: {m['bottomPad']}, standH: {m['standH']} }},")
    lines.append("} as const satisfies Record<string, SheetMeta>;")
    META.write_text("\n".join(lines) + "\n", encoding="utf-8")


# ── אביזרים: בומבוקס, מדבקה, אריחי LED ─────────────────────────────────────
def props() -> None:
    """שלושת הבומבוקסים נחתכים לאותו תא (רוחב/גובה מקסימליים, מיושרים לתחתית ולמרכז),
    כדי שהחלפה בין מצבים לא "תקפוץ". כך גם שלושת האריחים."""
    for file, names, width in (
        ("boombox-states.jpg", ["boombox-idle", "boombox-right", "boombox-wrong"], 512),
        ("led-tiles.jpg", ["led-off", "led-lit", "led-wrong"], 256),
    ):
        _, rgba, _, figs = load_sheet(file, [3])
        figs = sorted(figs, key=lambda f: f["box"][0])[:3]
        cw = max(f["box"][2] - f["box"][0] for f in figs)
        ch = max(f["box"][3] - f["box"][1] for f in figs)
        for f, name in zip(figs, names):
            x0, y0, x1, y1 = f["box"]
            cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
            cell.alpha_composite(Image.fromarray(np.ascontiguousarray(rgba[y0:y1, x0:x1])), ((cw - (x1 - x0)) // 2, ch - (y1 - y0)))
            cell = cell.resize((width, round(ch * width / cw)), Image.LANCZOS)
            path = OUT / f"{name}.webp"
            cell.save(path, "WEBP", quality=88, method=6)
            print(f"{path.name:24s} {cell.size} {path.stat().st_size // 1024}KB")
    _, rgba, _, figs = load_sheet("sticker-label.jpg")
    x0, y0, x1, y1 = figs[0]["box"]
    im = Image.fromarray(np.ascontiguousarray(rgba[y0:y1, x0:x1])).resize((256, round((y1 - y0) * 256 / (x1 - x0))), Image.LANCZOS)
    im.save(OUT / "sticker.webp", "WEBP", quality=90, method=6)
    print(f"sticker.webp             {im.size}")


def main() -> None:
    if "--preview" in sys.argv:
        for name, cfg in SHEETS.items():
            src, rgba, lines, figs = load_sheet(cfg["file"], cfg.get("want"))
            preview(name, src, figs)
            print(f"{name:10s} {len(figs):2d} דמויות")
        return
    meta = {name: build_sheet(name, cfg) for name, cfg in SHEETS.items()}
    write_meta(meta)
    props()
    print(f"→ {META.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

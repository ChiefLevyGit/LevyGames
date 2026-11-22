"""
הכנת נכסים מהתמונות של אלעד (Gemini) לספרייטים של המשחק.

    python scripts/prepare_assets.py

קלט (מחוץ לגיט): Design.info/reference/
  - Pirate Character 360° Rotation Animation.gif   12 פריימים, כל 30°, רקע אפור (לא שקוף, למרות הדגל)
  - Gemini_Generated_Gif_koec05koec05koec.gif      לוח קונספט: 3 תיבות, פריים 1 סגורות, פריים 30 פתוחות

פלט: src/assets/sprites/
  - pirate-atlas.webp   12 פריימים בשורה, אותו גודל ואותו קו רגליים לכולם
  - chest-{wood,gold,grey}-{closed,open}.webp
    סגורה ופתוחה של אותה תיבה נחתכות מאותה מסגרת בדיוק, כך שהחלפה ביניהן
    לא "קופצת". העוגן (תחתית התיבה) נמצא באותה שורה בכל הקבצים - ראו CHEST_BASE_Y.

הרקע בלוח הקונספט הוא נייר בהיר עם צל אפור מתחת לכל תיבה, בלי שקיפות.
מפתחים לפי מרחק צבע מהנייר: הנייר והצל (אפור חלש) נעלמים, ברזל/עץ/זהב נשארים,
וזוהר בהיר (זהב/ירוק) נשאר חצי-שקוף - מה שבדיוק נראה כמו זוהר.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageSequence

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "Design.info" / "reference"
OUT = ROOT / "src" / "assets" / "sprites"
OUT.mkdir(parents=True, exist_ok=True)

# ── הפיראטית ────────────────────────────────────────────────────────────────
# ל-GIF יש דגל transparency אבל אף פיקסל שקוף בפועל: הרקע אפור-בהיר (~231,230,234)
# עם צל רך מתחת לרגליים. מפתחים במילוי מהשוליים (רק מה שמחובר לשוליים נמחק),
# כדי שהשרוולים הלבנים - שבתוך הצללית - לא ייעלמו.
BG_TOL = 34       # מרחק צבע מהרקע שעדיין נחשב רקע (כולל הצל הבהיר)
BG_MAX_SAT = 22   # רקע וצל אפורים; בגדים צבעוניים לא ייבלעו
EDGE_SOFT = 2     # פיקסלים של קצה רך סביב הצללית


def enclosed_flat(bgish: np.ndarray, outside: np.ndarray, d: np.ndarray, max_mean_d: float) -> np.ndarray:
    """אזורי רקע כלואים (בין הרגליים, בין יד לגוף) שהמילוי מהשוליים לא מגיע אליהם.
    נמחקים רק אם הצבע שלהם כמעט זהה לרקע בממוצע - שרוול לבן מוצלל לא עומד בזה."""
    h, w = bgish.shape
    todo = bgish & ~outside
    out = np.zeros_like(todo)
    seen = np.zeros_like(todo)
    ys, xs = np.where(todo)
    for y0, x0 in zip(ys, xs):
        if seen[y0, x0]:
            continue
        comp = []
        q = deque([(y0, x0)])
        seen[y0, x0] = True
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and todo[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        cy, cx = zip(*comp)
        if len(comp) >= 25 and d[cy, cx].mean() < max_mean_d:
            out[cy, cx] = True
    return out


def key_pirate(frame: Image.Image, tol: float = BG_TOL, enclosed_d: float = 0) -> Image.Image:
    a = np.asarray(frame.convert("RGB")).astype(np.float32)
    h, w = a.shape[:2]
    bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    d = np.sqrt(((a - bg) ** 2).sum(axis=2))
    sat = a.max(axis=2) - a.min(axis=2)
    bgish = (d < tol) & (sat < BG_MAX_SAT)
    seeds = [(0, x) for x in range(w)] + [(h - 1, x) for x in range(w)] +             [(y, 0) for y in range(h)] + [(y, w - 1) for y in range(h)]
    outside = flood(bgish, seeds)
    # בין המגפיים הצל כלוא בין הרגליים, והמילוי מהשוליים לא מגיע אליו.
    # ב-10% התחתונים (מגפיים כהים) כל פיקסל דמוי-רקע נמחק גם אם הוא כלוא.
    feet = np.zeros_like(outside)
    feet[int(h * 0.9):] = True
    outside |= bgish & feet
    if enclosed_d:
        outside |= enclosed_flat(bgish, outside, d, enclosed_d)
    alpha = np.where(outside, 0.0, 1.0)
    # קצה רך: פיקסל אטום שנוגע ברקע ודומה לרקע - חצי שקוף (בלי הילה בהירה)
    for _ in range(EDGE_SOFT):
        near = np.zeros_like(outside)
        near[1:] |= outside[:-1]
        near[:-1] |= outside[1:]
        near[:, 1:] |= outside[:, :-1]
        near[:, :-1] |= outside[:, 1:]
        edge = near & ~outside
        alpha[edge] = np.minimum(alpha[edge], np.clip(d[edge] / 70, 0.25, 1))
        outside = outside | (edge & (d < tol * 1.4))
    return Image.fromarray(np.dstack([a, alpha * 255]).astype(np.uint8))


def pirate():
    gif = Image.open(REF / "Pirate Character 360° Rotation Animation.gif")
    frames = [key_pirate(f) for f in ImageSequence.Iterator(gif)]
    assert len(frames) == 12, len(frames)
    # מסגרת משותפת לכל הפריימים: איחוד ה-bbox, כך שקו הרגליים זהה
    boxes = [f.getchannel("A").getbbox() for f in frames]
    l = min(b[0] for b in boxes) - 2
    t = min(b[1] for b in boxes) - 2
    r = max(b[2] for b in boxes) + 2
    btm = max(b[3] for b in boxes) + 1
    w, h = r - l, btm - t
    atlas = Image.new("RGBA", (w * 12, h), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        atlas.paste(f.crop((l, t, r, btm)), (i * w, 0))
    atlas.save(OUT / "pirate-atlas.webp", "WEBP", quality=90, method=6)
    print(f"pirate-atlas.webp  {w}x{h} x12  ({(OUT / 'pirate-atlas.webp').stat().st_size // 1024}KB)")
    return w, h


# ── התיבות ──────────────────────────────────────────────────────────────────
# מסגרות בפיקסלים של ה-GIF (640x360). אותה מסגרת לסגורה ולפתוחה של כל צבע.
# הגובה כולל מקום לזוהר מעל התיבה הפתוחה.
CHEST_BOXES = {
    "wood": (412, 0, 562, 122),
    "gold": (412, 104, 562, 222),
    "grey": (412, 221, 562, 342),
}
# רצועה עליונה בפריים הפתוח: שם נכנסת התיבה שמעל. מסננים לפי רוויה -
# המכסה של הזהב רווי (שומרים רווי), המכסה של האפורה לא (שומרים לא-רווי).
TOP_STRIP = {"gold": "keep-saturated", "grey": "keep-neutral"}
TOP_STRIP_ROWS = 16

PAPER_RAMP = (78, 125)  # מרחק צבע מהנייר: מתחת = שקוף, מעל = אטום (78 מעלים את טבעת הצל)


def flood(mask: np.ndarray, seeds: list[tuple[int, int]]) -> np.ndarray:
    """מילוי 4-שכנים מנקודות התחלה, בתוך mask. (בלי scipy - המסגרות קטנות.)"""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    q = deque((y, x) for y, x in seeds if mask[y, x])
    for y, x in q:
        seen[y, x] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    return seen


def key_paper(img: Image.Image, base_y: int | None = None, top_mode: str | None = None) -> Image.Image:
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    h, w = a.shape[:2]
    # צבע הנייר: חציון של שוליים צדדיים של המסגרת (שם אין תיבה)
    border = np.concatenate([a[:, :3].reshape(-1, 3), a[:, -3:].reshape(-1, 3)])
    paper = np.median(border, axis=0)
    d = np.sqrt(((a - paper) ** 2).sum(axis=2))
    lo, hi = PAPER_RAMP
    alpha = np.clip((d - lo) / (hi - lo), 0, 1)

    solid = alpha > 0.35
    # 1. חתיכות של התיבה השכנה נכנסות בקצה העליון/התחתון של המסגרת: כל רכיב
    #    שנוגע בקצה העליון או התחתון - החוצה
    #    - אבל לא התיבה עצמה: היא הרכיב שבמרכז המסגרת (תיבה פתוחה כן נוגעת למעלה)
    cy, cx = int(h * 0.62), w // 2
    main = flood(solid, [(y, x) for y in range(cy - 6, cy + 7) for x in range(cx - 6, cx + 7)])
    edge_seeds = [(0, x) for x in range(w)] + [(h - 1, x) for x in range(w)]
    intruders = flood(solid, edge_seeds) & ~main
    alpha[intruders] = 0
    solid &= ~intruders
    # 2. חורים בתוך התיבה (מרכז הזוהר הלבן קרוב לצבע הנייר): כל מה שלא מחובר
    #    לשוליים דרך רקע - בפנים, ולכן אטום
    border_seeds = [(0, x) for x in range(w)] + [(h - 1, x) for x in range(w)] + \
                   [(y, 0) for y in range(h)] + [(y, w - 1) for y in range(h)]
    outside = flood(~solid, border_seeds)
    holes = ~solid & ~outside
    alpha[holes] = 1

    # 3. רצועה תחתונה: שאריות טבעת הצל (אלפא חלשה) והתיבה השכנה שמתחברת
    #    דרך הזוהר. מתחת לקו הבסיס של התיבה - הכל החוצה.
    #    וגם רצועה עליונה: טבעת הצל של התיבה שמעל
    weak = alpha < 0.5
    weak[int(h * 0.18):int(h * 0.72)] = False
    alpha[weak] = 0
    if base_y is not None:
        alpha[base_y:] = 0
    if top_mode:
        strip = a[:TOP_STRIP_ROWS]
        sat = strip.max(axis=2) - strip.min(axis=2)
        drop = sat < 60 if top_mode == "keep-saturated" else sat >= 60
        alpha[:TOP_STRIP_ROWS][drop] = 0

    rgba = np.dstack([a, alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba)


def body_bottom(img: Image.Image) -> int:
    """שורת התחתית של גוף התיבה הסגורה (אלפא מלאה), לשימוש גם בפתוחה"""
    al = np.asarray(img.getchannel("A"))
    rows = np.where((al > 200).sum(axis=1) > 40)[0]
    return int(rows.max()) + 2


def chests():
    gif = Image.open(REF / "Gemini_Generated_Gif_koec05koec05koec.gif")
    frames = [f.convert("RGB") for f in ImageSequence.Iterator(gif)]
    closed, opened = frames[0], frames[-1]
    sizes = {}
    for name, box in CHEST_BOXES.items():
        # קו הבסיס נמדד בסגורה ומוחל על שתיהן - כך שהעוגן זהה
        base_y = body_bottom(key_paper(closed.crop(box)))
        # עץ = סטנדרט, לא נפתחת אף פעם במשחק (נכונה = זהב, שגויה = אפורה)
        states = (("closed", closed),) if name == "wood" else (("closed", closed), ("open", opened))
        for state, frame in states:
            top_mode = TOP_STRIP.get(name) if state == "open" else None
            img = key_paper(frame.crop(box), base_y, top_mode)
            # חותכים בקו הבסיס: תחתית התמונה = נקודת המגע עם הקרקע (עוגן הספרייט)
            img = img.crop((0, 0, img.width, base_y))
            # פי 2 עם החלקה: המקור קטן (~105px), ובמסך ברזולוציית DPR 2 זה נראה טוב יותר
            img = img.resize((img.width * 2, img.height * 2), Image.LANCZOS)
            path = OUT / f"chest-{name}-{state}.webp"
            img.save(path, "WEBP", quality=88, method=6)
            sizes[path.name] = (img.size, path.stat().st_size // 1024)
    for n, (s, kb) in sizes.items():
        print(f"{n:28s} {s[0]}x{s[1]}  {kb}KB")


# ── גיליונות האנימציה (Gemini) ─────────────────────────────────────────────
# כל גיליון: שורה של פריימים על רקע אפור, במרווחים לא שווים, ולפעמים הכובעים
# כמעט נוגעים. לכן לא חותכים לפי רשת: מזהים כל דמות לפי הרגליים, מנקים כל מה
# שלא מחובר אליה, ומיישרים: אופקית לפי מרכז פלג הגוף העליון (יציב בהליכה),
# אנכית לפי קו הקרקע של הגיליון (כך שקפיצון הצעדים והקפיצה נשמרים).
SHEETS = {
    # שם: (קובץ, מספר דמויות בגיליון, אינדקסים להשמיט, "רפרנס גובה")
    "walk-front": ("walk-front.jpg", 8, (), "median"),
    "walk-back": ("walk-back.jpg", 6, (4,), "median"),  # פריים 5 = סיבוב, לא צעד
    "walk-side": ("walk-side.jpg", 8, (), "median"),
    "happy": ("happy-jump.jpg", 6, (), "first"),  # הגובה נמדד בפריים העמידה, לא בקפיצה
}
STAND_H = 420  # גובה הדמות העומדת (כולל כובע) בפיקסלים, בכל הגיליונות
SHEET_WORK_H = 560  # מקטינים את הגיליון לפני המפתוח - מהיר יותר, ומספיק לגובה היעד


def runs(cols: np.ndarray) -> list[list[int]]:
    out, start = [], None
    for i, on in enumerate(cols):
        if on and start is None:
            start = i
        elif not on and start is not None:
            out.append([start, i - 1])
            start = None
    if start is not None:
        out.append([start, len(cols) - 1])
    return out


def sheet_frames(file: str, n: int, drop: tuple[int, ...]) -> list[np.ndarray]:
    im = Image.open(REF / file).convert("RGB")
    im = im.resize((round(im.width * SHEET_WORK_H / im.height), SHEET_WORK_H), Image.LANCZOS)
    rgba = np.asarray(key_pirate(im, tol=40, enclosed_d=16)).astype(np.float32)
    alpha = rgba[..., 3] / 255
    solid = alpha > 0.1
    rows = np.where(solid.any(axis=1))[0]
    top, bottom = rows.min(), rows.max()
    band = slice(int(top + (bottom - top) * 0.86), bottom + 1)  # מגפיים - לזרעי הניקוי
    # גבולות בין דמויות: העמודה הכי "ריקה" (פרופיל של כל הגובה) סביב הגבול המשוער.
    # במרווחים לא שווים ובכובעים שכמעט נוגעים, זה עדיין השקע העמוק ביותר.
    cols_any = np.where(solid.any(axis=0))[0]
    left, right = cols_any.min(), cols_any.max()
    span = (right - left) / n
    profile = np.convolve(solid.sum(axis=0).astype(float), np.ones(5) / 5, mode="same")
    cuts = [0]
    for k in range(1, n):
        guess = int(left + k * span)
        lo, hi = max(cuts[-1] + 10, int(guess - span * 0.4)), int(guess + span * 0.4)
        cuts.append(lo + int(np.argmin(profile[lo:hi])))
    cuts.append(im.width)
    rr = [[cuts[i], cuts[i + 1] - 1] for i in range(n)]
    frames = []
    for i in range(n):
        if i in drop:
            continue
        x0, x1 = cuts[i], cuts[i + 1]
        win = solid[:, x0:x1]
        # רק מה שמחובר לרגליים של הדמות הזו (בלי שוליים של השכנה)
        # הזרעים: רצועת הגוף באמצע החלון (לא בקצוות, שם יכולה להיות שכנה)
        mid0, mid1 = x0 + (x1 - x0) // 4, x1 - (x1 - x0) // 4
        seeds = [(y, x - x0) for y in range(int(top + (bottom - top) * 0.3), bottom, 4)
                 for x in range(mid0, mid1, 3) if win[y, x - x0]]
        keep = flood(win, seeds)
        f = rgba[:, x0:x1].copy()
        f[..., 3] *= keep
        frames.append(f)
    return frames


def build_sheet(name: str, file: str, n: int, drop: tuple[int, ...], ref: str) -> dict:
    frames = sheet_frames(file, n, drop)
    boxes = []
    for f in frames:
        a = f[..., 3] > 25
        ys, xs = np.where(a)
        top, bottom = ys.min(), ys.max()
        upper = a[top:top + (bottom - top) * 45 // 100]
        uy, ux = np.where(upper)
        boxes.append((top, bottom, xs.min(), xs.max(), ux.mean()))
    heights = [b[1] - b[0] for b in boxes]
    ref_h = heights[0] if ref == "first" else float(np.median(heights))
    s = STAND_H / ref_h
    ground = max(b[1] for b in boxes)
    sky = min(b[0] for b in boxes)
    half = max(max(cx - l, r - cx) for (_, _, l, r, cx) in boxes) + 4
    cell_w = int(np.ceil(half * 2 * s))
    cell_h = int(np.ceil((ground - sky + 6) * s))
    atlas = Image.new("RGBA", (cell_w * len(frames), cell_h), (0, 0, 0, 0))
    for i, (f, (_, _, _, _, cx)) in enumerate(zip(frames, boxes)):
        img = Image.fromarray(f.astype(np.uint8))
        crop = img.crop((int(cx - half), int(sky - 3), int(cx + half), int(ground + 3)))
        crop = crop.resize((cell_w, cell_h), Image.LANCZOS)
        atlas.paste(crop, (i * cell_w, 0), crop)
    path = OUT / f"pirate-{name}.webp"
    atlas.save(path, "WEBP", quality=88, method=6)
    print(f"pirate-{name}.webp  {len(frames)}x {cell_w}x{cell_h}  ({path.stat().st_size // 1024}KB)")
    return {"frames": len(frames), "cellW": cell_w, "cellH": cell_h, "bottomPad": int(np.ceil(3 * s)), "standH": STAND_H}


def write_meta(meta: dict) -> None:
    lines = [
        "// נוצר ע\"י scripts/prepare_assets.py - לא לערוך ידנית.",
        "// גודל כל פריים באטלס, כמה פיקסלים מתחת לרגליים (bottomPad), וגובה הדמות העומדת (standH).",
        "export interface SheetMeta { frames: number; cellW: number; cellH: number; bottomPad: number; standH: number }",
        "export const PIRATE_SHEETS = {",
    ]
    for k, v in meta.items():
        lines.append(f"  {k}: {{ frames: {v['frames']}, cellW: {v['cellW']}, cellH: {v['cellH']}, bottomPad: {v['bottomPad']}, standH: {v['standH']} }},")
    lines.append("} as const satisfies Record<string, SheetMeta>;")
    (ROOT / "src" / "render" / "pirateSheets.ts").write_text("\n".join(lines) + "\n", encoding="utf-8")


# ── הספינה (לגונה) ──────────────────────────────────────────────────────────
# ship-image.jpg: 5 מבטים על רקע נייר עם תוויות טקסט מתחת. לוקחים 4 (קדימה, אחורה,
# צד ימין, צד שמאל), כל אחד מתוך מסגרת שלא כוללת את התווית. אותו קנה מידה לכולם,
# כך שהחלפת כיוון לא משנה את גודל הספינה. התחתית = תחתית הגוף (קו המים).
SHIP_BOXES = {
    "front": (320, 70, 690, 728),    # חרטום אלינו (שטה למטה)
    "back": (1200, 75, 1570, 728),   # ירכתיים (שטה למעלה)
    "right": (1910, 85, 2570, 728),  # חרטום ימינה ("Left Side View" העליון)
    "left": (255, 808, 1015, 1390),  # חרטום שמאלה ("Left Side View" התחתון). מתחת לתווית "Front View"
}
SHIP_SCALE = 0.62


def ship():
    im = Image.open(REF / "ship-image.jpg").convert("RGB")
    meta = {}
    for name, box in SHIP_BOXES.items():
        img = key_pirate(im.crop(box), tol=30, enclosed_d=10)
        bb = img.getchannel("A").getbbox()
        img = img.crop((bb[0] - 2, bb[1] - 2, bb[2] + 2, bb[3] + 1))
        img = img.resize((round(img.width * SHIP_SCALE), round(img.height * SHIP_SCALE)), Image.LANCZOS)
        path = OUT / f"ship-{name}.webp"
        img.save(path, "WEBP", quality=88, method=6)
        meta[name] = img.size
        print(f"ship-{name}.webp  {img.width}x{img.height}  ({path.stat().st_size // 1024}KB)")
    return meta


if __name__ == "__main__":
    ship()
    tw, th = pirate()
    chests()
    meta = {"turn": {"frames": 12, "cellW": tw, "cellH": th, "bottomPad": 1, "standH": th - 3}}
    for key, name in (("walkFront", "walk-front"), ("walkBack", "walk-back"), ("walkSide", "walk-side"), ("happy", "happy")):
        meta[key] = build_sheet(name, *SHEETS[name])
    write_meta(meta)

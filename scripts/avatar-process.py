#!/usr/bin/env python3
"""הסרת רקע (ירוק / מגנטה / לבן, נדגם מהשוליים) ונרמול נכסי אווטר (LevyGames V2.0).

שימוש:
  # דמות בסיס: חיתוך, קנה מידה לגובה קבוע, רגליים על אותו קו
  python scripts/avatar-process.py figure --in raw/base-front.png --out out/base-front.webp \
      [--key green] [--canvas 1024] [--fig-height 760] [--baseline 990] [--scale S]

  # אביזר: חיתוך לגבולות, בלי שינוי קנה מידה (המיקום והגודל נקבעים בעוגנים)
  python scripts/avatar-process.py item --in raw/hat.png --out out/hat.webp [--key green|magenta] [--max 1024]

מדפיס JSON עם הגבולות והטרנספורמציה, כדי שאפשר יהיה למפות נקודות מהקובץ הגולמי לקנבס.
הקלט לא משתנה. דורש Pillow + numpy בלבד.
"""
import argparse
import json
import sys

import numpy as np
from PIL import Image, ImageDraw


def key_alpha(rgb: np.ndarray, key: str = "auto", t0: float = 18, t1: float = 70, deshadow: bool = False, holes: int = 0, despill: bool = False, despill_magenta: bool = False, despill_edge: bool = False):
    """מסכת אלפא לפי צבע הרקע האמיתי, לא לפי #00FF00 מדויק.

    Gemini מחזיר "ירוק" עמום (#89B378 ולא #00FF00), והגיליונות של אלעד על לבן. לכן:
    1. צבע הרקע = חציון של מסגרת ברוחב 8px סביב התמונה.
    2. מרחק כל פיקסל ממנו (המקסימום בין הערוצים). מתחת ל-t1 = "קרוב לרקע".
    3. רק פיקסלים קרובים שמחוברים לשולי התמונה הם רקע (flood fill). כך צווארון לבן
       או עלה ירוק בתוך הדמות לא נמחקים.
    4. קצה רך בין t0 ל-t1, ו-unmix: מורידים את צבע הרקע מפיקסלי הקצה, בלי הילה.
    הפרמטר key נשמר לתאימות; הרקע תמיד נדגם.

    deshadow: Gemini מצייר לפעמים צל רצפה למרות שהפרומפט אוסר. צל = צבע הרקע כפול k<1,
    ולכן פיקסל שיושב על הקו הזה ומחובר לרקע נמחק. קו מתאר כהה (k נמוך) נשאר.
    """
    a = rgb.astype(np.float32)
    h, w, _ = a.shape
    ring = np.concatenate([a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3), a[:, :8].reshape(-1, 3), a[:, -8:].reshape(-1, 3)])
    bg = np.median(ring, axis=0)
    dist = np.abs(a - bg).max(axis=2)

    k = (a @ bg) / float(bg @ bg)
    shade = (np.abs(a - k[..., None] * bg).max(axis=2) < 14) & (k > 0.2) & (k < 1.05) if deshadow else np.zeros((h, w), bool)

    near = Image.fromarray(np.where((dist < t1) | shade, 255, 0).astype(np.uint8)).copy()  # copy: fromarray משתף זיכרון ו-floodfill לא כותב אליו
    for x in range(0, w, 16):
        for y in (0, h - 1):
            if near.getpixel((x, y)) == 255:
                ImageDraw.floodfill(near, (x, y), 128)
    for y in range(0, h, 16):
        for x in (0, w - 1):
            if near.getpixel((x, y)) == 255:
                ImageDraw.floodfill(near, (x, y), 128)
    # כיסי רקע סגורים (בין שיער, מתחת לירח שעל הכובע) לא מחוברים לשוליים. holes = שטח מינימלי בפיקסלים.
    # כיס נחשב רקע רק אם רובו בדיוק בצבע הרקע. כבוי כברירת מחדל, כדי לא למחוק עיניים ירוקות.
    if holes:
        lab = np.array(near)
        tol_h = max(10, t0 / 2)
        while True:
            ys, xs = np.where((lab == 255) & (dist < tol_h))
            if len(xs) == 0:
                break
            im = Image.fromarray(lab).copy()
            ImageDraw.floodfill(im, (int(xs[0]), int(ys[0])), 200)
            new = np.array(im)
            reg = new == 200
            pure = float((dist[reg] < tol_h).mean())
            ok = reg.sum() >= holes and pure > 0.4
            print(f"hole area={int(reg.sum())} pure={pure:.2f} at=({int(xs[0])},{int(ys[0])}) -> {'bg' if ok else 'keep'}", file=sys.stderr)
            new[reg] = 128 if ok else 64
            lab = new
        near = Image.fromarray(lab)
    is_bg = np.asarray(near) == 128

    alpha = np.where(is_bg, np.clip((dist - t0) / (t1 - t0), 0, 1), 1.0)
    am = np.maximum(alpha, 1e-3)[..., None]
    out = np.where(alpha[..., None] < 1, (a - (1 - am) * bg) / am, a)
    if deshadow:
        sh = shade & is_bg
        alpha = np.where(sh, np.minimum(alpha, np.clip((0.5 - k) / 0.3, 0, 1)), alpha)
        dark = a.copy()
        dark[..., 1] = np.minimum(a[..., 1], np.maximum(a[..., 0], a[..., 2]))  # בלי שאריות ירוק בקצה הכהה
        out = np.where(sh[..., None], dark, out)
    alpha, out = defringe(a, bg, dist, is_bg, alpha, out)
    if despill:  # רק לפריט שאין בו ירוק אמיתי (לא לחתול: עיניים ירוקות)
        out[..., 1] = np.minimum(out[..., 1], np.maximum(out[..., 0], out[..., 2]))
    if despill_edge:  # לפריט שיש בו ירוק-טורקיז אמיתי: מנקים ירוק רק בפס של 3px ליד השקיפות
        edge = np.zeros_like(is_bg)
        for d in _shifts(3):
            edge |= np.roll(alpha < 0.5, d, axis=(0, 1))
        out[..., 1] = np.where(edge, np.minimum(out[..., 1], np.maximum(out[..., 0], out[..., 2])), out[..., 1])
    if despill_magenta:  # רק לפריט שאין בו סגול/ורוד עז, ורק על רקע מגנטה
        # חלק הרקע בכל פיקסל לפי "כמה מגנטה" יש בו; מורידים אותו מהצבע ומהאלפא. תופס גם
        # כיסים קטנים (חורי כתר, לולאות שיער) בגוון שונה מעט. 14 = מרווח לגרביונים ורודים בהירים
        mag = np.minimum(out[..., 0], out[..., 2]) - out[..., 1]
        f = np.clip((mag - 14) / max(min(bg[0], bg[2]) - bg[1] - 14, 1), 0, 1)
        f = np.where(f > 0.85, 1, f)
        out = np.where((f > 0)[..., None], (out - f[..., None] * bg) / np.maximum(1 - f, 0.15)[..., None], out)
        alpha = alpha * (1 - f)
    return np.clip(out, 0, 255).astype(np.uint8), (alpha * 255).astype(np.uint8)


def _shifts(r):
    return [(dy, dx) for dy in range(-r, r + 1) for dx in range(-r, r + 1) if dy or dx]


def defringe(a, bg, dist, is_bg, alpha, out, band_px=2, tol=30):
    """מוריד את ההילה הבהירה בקצה: פיקסל צמוד לרקע שהוא תערובת של הרקע וקו המתאר מקבל
    את האלפא האמיתי שלו. F = הפיקסל הכי רחוק מהרקע ב-5x5. אם הפיקסל לא תערובת כזו, לא נוגעים."""
    roll = lambda m, d: np.roll(m, d, axis=(0, 1))
    near_bg = np.zeros_like(is_bg)
    pure = is_bg & (alpha <= 0)  # פיקסלי קצה חצי שקופים נכנסים לפס, אחרת הם נשארים בהירים מדי
    for d in _shifts(band_px):
        near_bg |= roll(pure, d)
    band = near_bg & ~pure
    best, F = dist.copy(), a.copy()
    for d in _shifts(2):
        nd = roll(dist, d)
        m = nd > best
        best = np.where(m, nd, best)
        F[m] = roll(a, d)[m]
    fb = F - bg
    al = np.clip(((a - bg) * fb).sum(2) / np.maximum((fb * fb).sum(2), 1), 0, 1)
    mix = al[..., None] * F + (1 - al[..., None]) * bg
    ok = band & (np.abs(a - mix).max(2) < tol) & (best > 90)
    return np.where(ok, al, alpha), np.where(ok[..., None], F, out)


def bbox(alpha: np.ndarray, thresh: int = 24):
    ys, xs = np.where(alpha > thresh)
    if len(xs) == 0:
        raise SystemExit("התמונה ריקה אחרי הסרת הרקע")
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def load(path, key, deshadow=False, holes=0, despill=False, t0=18, t1=70, despill_magenta=False, despill_edge=False):
    rgb = np.asarray(Image.open(path).convert("RGB"))
    color, alpha = key_alpha(rgb, key, t0, t1, deshadow=deshadow, holes=holes, despill=despill, despill_magenta=despill_magenta, despill_edge=despill_edge)
    return Image.fromarray(np.dstack([color, alpha])), alpha


def cmd_figure(a):
    img, alpha = load(a.inp, a.key, a.deshadow, a.holes, a.despill, a.t0, a.t1, a.despill_magenta, a.despill_edge)
    x0, y0, x1, y1 = bbox(alpha)
    # --scale קבוע גובר על --fig-height (כששני כיוונים צריכים בדיוק אותו קנה מידה)
    s = a.scale if a.scale else a.fig_height / (y1 - y0)
    w, h = round((x1 - x0) * s), round((y1 - y0) * s)
    fig = img.crop((x0, y0, x1, y1)).resize((w, h), Image.LANCZOS)
    canvas = Image.new("RGBA", (a.canvas, a.canvas), (0, 0, 0, 0))
    dx, dy = (a.canvas - w) // 2, a.baseline - h
    canvas.alpha_composite(fig, (dx, dy))
    canvas.save(a.out, "WEBP", quality=90, method=6)
    # נקודה גולמית (x,y) -> קנבס: ((x - x0) * scale + dx, (y - y0) * scale + dy)
    return {"out": a.out, "canvas": a.canvas, "rawBBox": [x0, y0, x1, y1], "scale": round(s, 5),
            "dx": dx, "dy": dy, "figBox": [dx, dy, dx + w, dy + h]}


def cmd_item(a):
    img, alpha = load(a.inp, a.key, a.deshadow, a.holes, a.despill, a.t0, a.t1, a.despill_magenta, a.despill_edge)
    if a.poly:  # שומרים רק את מה שבתוך המצולע (קואורדינטות של הקובץ הגולמי)
        pts = [tuple(float(v) for v in p.split(",")) for p in a.poly.split()]
        m = Image.new("L", img.size, 0)
        ImageDraw.Draw(m).polygon(pts, fill=255)
        alpha = np.minimum(alpha, np.asarray(m))
        img.putalpha(Image.fromarray(alpha))
    x0, y0, x1, y1 = bbox(alpha)
    item = img.crop((x0, y0, x1, y1))
    s = 1.0
    if max(item.size) > a.max:
        s = a.max / max(item.size)
        item = item.resize((round(item.width * s), round(item.height * s)), Image.LANCZOS)
    item.save(a.out, "WEBP", quality=90, method=6)
    return {"out": a.out, "size": list(item.size), "rawBBox": [x0, y0, x1, y1], "scale": round(s, 5)}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("figure")
    f.add_argument("--fig-height", type=int, default=760)
    f.add_argument("--baseline", type=int, default=990)
    f.add_argument("--canvas", type=int, default=1024)
    f.add_argument("--scale", type=float, default=0)
    i = sub.add_parser("item")
    i.add_argument("--max", type=int, default=1024)
    i.add_argument("--poly", default="", help='"x,y x,y ..." - לשמור רק את תוך המצולע')
    for s in (f, i):
        s.add_argument("--in", dest="inp", required=True)
        s.add_argument("--out", required=True)
        s.add_argument("--deshadow", action="store_true", help="למחוק צל רצפה שהמודל צייר על הרקע")
        s.add_argument("--despill", action="store_true", help="להוריד גוון ירוק מכל הפריט (רק כשאין בו ירוק אמיתי)")
        s.add_argument("--despill-magenta", action="store_true", help="להוריד שאריות מגנטה (רק כשאין בפריט סגול או ורוד עז)")
        s.add_argument("--despill-edge", action="store_true", help="להוריד ירוק רק בקצה (לפריט עם ירוק-טורקיז אמיתי)")
        s.add_argument("--t0", type=float, default=18, help="מרחק מצבע הרקע שמתחתיו שקוף לגמרי (להעלות כשיש זוהר סביב הפריט)")
        s.add_argument("--t1", type=float, default=70, help="מרחק שמעליו אטום לגמרי")
        s.add_argument("--holes", type=int, default=0, help="שטח מינימלי של כיס רקע סגור למחיקה (0 = כבוי)")
        s.add_argument("--key", default="auto", help="נשמר לתאימות; צבע הרקע נדגם תמיד מהשוליים")
    a = p.parse_args()
    info = cmd_figure(a) if a.cmd == "figure" else cmd_item(a)
    json.dump(info, sys.stdout, ensure_ascii=False)
    print()


if __name__ == "__main__":
    main()

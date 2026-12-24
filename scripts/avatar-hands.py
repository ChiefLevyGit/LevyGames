#!/usr/bin/env python3
"""Cut the hands out of a base image so they can be drawn ABOVE a held item. Free, no API.
Reads directions.*.hands.<slot> = {image, poly, z} from the character anchors json. poly = loose area in canvas px;
inside it only skin pixels plus their 2px outline are kept ("solid": true = keep every pixel, for gloves; "skinMin": lower red limit for darker skin, default 140). The base image itself is not changed."""
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

path = sys.argv[1]; root = os.path.dirname(os.path.abspath(path))
lab = os.path.join(root, "..", "..", "lab")  # image paths in the json are relative to lab/
for d, v in json.load(open(path, encoding="utf-8"))["directions"].items():
    im = Image.open(os.path.join(lab, v["image"])).convert("RGBA"); a = np.asarray(im).astype(int)
    for slot, h in v.get("hands", {}).items():
        m = Image.new("L", im.size, 0); ImageDraw.Draw(m).polygon([tuple(p) for p in h["poly"]], fill=255)
        R, G, B, A = (a[..., i] for i in range(4))
        skin = (np.asarray(m) > 0) & (A > 128) & (R > h.get("skinMin", 140)) & (R - B > 25) & (R - G > 12)
        if h.get("solid"): skin = (np.asarray(m) > 0) & (A > 0)  # gloved hand: keep everything inside poly
        keep = np.asarray(Image.fromarray((skin * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
        out = np.asarray(im).copy(); out[..., 3] = np.where(keep & (np.asarray(m) > 0), out[..., 3], 0)
        Image.fromarray(out).save(os.path.join(lab, h["image"]), "WEBP", quality=90, method=6)
        print(d, slot, int(skin.sum()), "skin px")

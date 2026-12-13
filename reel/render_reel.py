"""Render a 1080x1920 @ 60fps All-Features Showcase Reel for Folio."""

from __future__ import annotations

import json
import math
import subprocess
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BASE_DIR = Path(__file__).resolve().parent
TIMELINE_PATH = BASE_DIR / "timeline.json"
OUT_VIDEO = BASE_DIR / "folio_features_reel.mp4"
OUT_COVER = BASE_DIR / "cover_thumbnail.png"
OUT_SRT = BASE_DIR / "captions.srt"

W, H = 1080, 1920
FPS = 60
FONT_DIR = Path("C:/Windows/Fonts")


def load_font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    for name in names:
        path = FONT_DIR / name
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


FONTS = {
    "hero": load_font(["seguibl.ttf", "segoeuib.ttf", "arialbd.ttf"], 84),
    "title": load_font(["segoeuib.ttf", "arialbd.ttf"], 62),
    "h2": load_font(["segoeuib.ttf", "arialbd.ttf"], 42),
    "h3": load_font(["seguisb.ttf", "segoeuib.ttf", "arialbd.ttf"], 34),
    "body": load_font(["segoeui.ttf", "arial.ttf"], 28),
    "body_sm": load_font(["segoeui.ttf", "arial.ttf"], 23),
    "badge": load_font(["segoeuib.ttf", "arialbd.ttf"], 24),
    "mono": load_font(["consolab.ttf", "consola.ttf", "courbd.ttf"], 24),
    "mono_sm": load_font(["consola.ttf", "cour.ttf"], 21),
    "cap": load_font(["segoeuib.ttf", "arialbd.ttf"], 38),
}

# Folio Design Tokens
LIGHT = {
    "canvas": (255, 251, 235),     # #FFFBEB
    "sidebar": (247, 243, 227),    # #F7F3E3
    "surface": (255, 255, 255),    # #FFFFFF
    "muted": (243, 239, 224),      # #F3EFE0
    "ink": (15, 23, 42),           # #0F172A
    "sub": (71, 85, 105),          # #475569
    "amber": (217, 119, 6),        # #D97706
    "amber_soft": (253, 230, 184),
    "border": (231, 226, 209),     # #E7E2D1
    "green": (5, 150, 105),
    "blue": (2, 132, 199),
}

DARK = {
    "canvas": (17, 18, 20),        # #111214
    "sidebar": (22, 23, 26),       # #16171A
    "surface": (27, 28, 32),       # #1B1C20
    "muted": (36, 38, 43),         # #24262B
    "ink": (244, 244, 245),        # #F4F4F5
    "sub": (180, 184, 194),        # #B4B8C2
    "amber": (245, 158, 11),       # #F59E0B
    "amber_soft": (68, 46, 16),
    "border": (42, 44, 50),        # #2A2C32
    "green": (52, 211, 153),
    "blue": (56, 189, 248),
}


def clamp(x: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if x < lo else hi if x > hi else x


def ease_out(t: float) -> float:
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3


def ease_back(t: float, s: float = 1.45) -> float:
    t = clamp(t)
    t1 = t - 1.0
    return 1.0 + (s + 1.0) * (t1 ** 3) + s * (t1 ** 2)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * clamp(t)


def lerp_rgb(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = clamp(t)
    return (
        int(round(lerp(c1[0], c2[0], t))),
        int(round(lerp(c1[1], c2[1], t))),
        int(round(lerp(c1[2], c2[2], t))),
    )


def text_size(draw: ImageDraw.ImageDraw, txt: str, font: ImageFont.FreeTypeFont) -> tuple[int, int]:
    bbox = draw.textbbox((0, 0), txt, font=font)
    return bbox[2] - bbox[0], bbox[3] - bbox[1]


def draw_centered_text(
    draw: ImageDraw.ImageDraw,
    cx: float,
    y: float,
    txt: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple,
) -> int:
    w, h = text_size(draw, txt, font)
    draw.text((cx - w / 2, y), txt, font=font, fill=fill)
    return h


def draw_pill(
    draw: ImageDraw.ImageDraw,
    cx: float,
    y: float,
    txt: str,
    font: ImageFont.FreeTypeFont,
    bg: tuple,
    fg: tuple,
    border: tuple | None = None,
    px: int = 26,
    py: int = 12,
) -> tuple[int, int, int, int]:
    tw, th = text_size(draw, txt, font)
    bw, bh = tw + px * 2, max(th + py * 2, int(font.size * 1.45) + py)
    x0, y0 = int(cx - bw / 2), int(y)
    draw.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=bh // 2, fill=bg, outline=border, width=2 if border else 0)
    draw.text((cx, y0 + bh / 2), txt, font=font, fill=fg, anchor="mm")
    return (x0, y0, x0 + bw, y0 + bh)


def draw_folio_logo(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: int, accent: tuple, paper: tuple, ink: tuple) -> None:
    half = size // 2
    x0, y0 = int(cx - half), int(cy - half)
    r = int(size * 0.22)
    draw.rounded_rectangle([x0, y0, x0 + size, y0 + size], radius=r, fill=accent)
    pad = int(size * 0.20)
    draw.rounded_rectangle([x0 + pad, y0 + int(size * 0.16), x0 + size - pad, y0 + size - int(size * 0.16)], radius=int(size * 0.08), fill=paper)
    lw = max(3, int(size * 0.06))
    lx0 = x0 + int(size * 0.34)
    lx1 = x0 + int(size * 0.66)
    for i, frac in enumerate([0.36, 0.50, 0.64]):
        ly = y0 + int(size * frac)
        end_x = lx1 - (int(size * 0.12) if i == 2 else 0)
        draw.line([(lx0, ly), (end_x, ly)], fill=ink, width=lw)
    dot_r = max(4, int(size * 0.045))
    dx = x0 + int(size * 0.65)
    dy = y0 + int(size * 0.64)
    draw.ellipse([dx - dot_r, dy - dot_r, dx + dot_r, dy + dot_r], fill=accent)


def draw_background(img: Image.Image, draw: ImageDraw.ImageDraw, pal: dict, progress: float, scene_idx: int) -> None:
    draw.rectangle([0, 0, W, H], fill=pal["canvas"])
    # Subtle geometric dot grid
    dot_color = lerp_rgb(pal["canvas"], pal["border"], 0.65)
    step = 64
    offset_y = int((progress * 28 + scene_idx * 17) % step)
    for y in range(offset_y, H, step):
        for x in range(36, W, step):
            draw.ellipse([x - 2, y - 2, x + 2, y + 2], fill=dot_color)

    # Top progress bar
    bar_w = int(W * clamp((scene_idx + progress) / 6.0))
    draw.rectangle([0, 0, W, 10], fill=pal["border"])
    draw.rectangle([0, 0, bar_w, 10], fill=pal["amber"])


def draw_scene_header(draw: ImageDraw.ImageDraw, badge: str, title: str, pal: dict, t_local: float) -> None:
    p = ease_out(t_local / 0.35)
    y_shift = int((1.0 - p) * 24)
    draw_pill(
        draw,
        W / 2,
        104 + y_shift,
        badge,
        FONTS["badge"],
        bg=pal["amber_soft"],
        fg=pal["amber"],
        border=pal["amber"],
        px=24,
        py=10,
    )
    draw_centered_text(draw, W / 2, 182 + y_shift, title, FONTS["title"], pal["ink"])


def draw_card(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    w: int,
    h: int,
    pal: dict,
    radius: int = 28,
) -> None:
    # Subtle drop shadow
    shadow_col = (15, 23, 42, 26) if pal is LIGHT else (0, 0, 0, 90)
    draw.rounded_rectangle([x + 4, y + 14, x + w + 4, y + h + 14], radius=radius, fill=lerp_rgb(pal["canvas"], pal["border"], 0.7))
    draw.rounded_rectangle([x, y, x + w, y + h], radius=radius, fill=pal["surface"], outline=pal["border"], width=3)


# ---------------- Scene Renderers ----------------

def render_scene_hook(img: Image.Image, draw: ImageDraw.ImageDraw, t_local: float, dur: float) -> None:
    pal = LIGHT
    p = t_local / max(0.1, dur)
    draw_background(img, draw, pal, p, 0)

    # Logo pop
    logo_p = ease_back(t_local / 0.45)
    logo_sz = max(24, int(148 * logo_p))
    draw_folio_logo(draw, W / 2, 285, logo_sz, pal["amber"], pal["canvas"], pal["ink"])

    title_p = ease_out((t_local - 0.15) / 0.4)
    draw_centered_text(draw, W / 2, 395 + int((1 - title_p) * 20), "Folio", FONTS["hero"], pal["ink"])
    draw_centered_text(draw, W / 2, 495 + int((1 - title_p) * 20), "Offline-First Markdown Workspace", FONTS["h3"], pal["sub"])

    # Feature pills row
    pills = ["Vanilla HTML/CSS/JS", "Local-First", "Desktop + Mobile PWA"]
    pill_y = 575
    px_start = 115
    for idx, label in enumerate(pills):
        pp = ease_back((t_local - 0.35 - idx * 0.12) / 0.35)
        if pp <= 0.05:
            continue
        tw, _ = text_size(draw, label, FONTS["body_sm"])
        bw = tw + 36
        draw.rounded_rectangle([px_start, pill_y, px_start + bw, pill_y + 50], radius=25, fill=pal["muted"], outline=pal["border"], width=2)
        draw.text((px_start + 18, pill_y + 10), label, font=FONTS["body_sm"], fill=pal["ink"])
        px_start += bw + 16

    # Main Desktop Workspace Preview Card
    card_p = ease_out((t_local - 0.45) / 0.55)
    cy = int(680 + (1.0 - card_p) * 140)
    cx, cw, ch = 72, 936, 760
    draw_card(draw, cx, cy, cw, ch, pal, radius=28)

    # Sidebar inside card
    sw = 250
    draw.rounded_rectangle([cx, cy, cx + sw, cy + ch], radius=28, fill=pal["sidebar"])
    draw.rectangle([cx + sw - 28, cy, cx + sw, cy + ch], fill=pal["sidebar"])
    draw.line([(cx + sw, cy), (cx + sw, cy + ch)], fill=pal["border"], width=2)
    draw_folio_logo(draw, cx + 44, cy + 46, 38, pal["amber"], pal["canvas"], pal["ink"])
    draw.text((cx + 76, cy + 28), "Folio", font=FONTS["h3"], fill=pal["ink"])

    # Sidebar items
    nav_items = [("All Notes", "4", True), ("Pinned", "1", False), ("Trash", "0", False)]
    for i, (lbl, cnt, act) in enumerate(nav_items):
        iy = cy + 108 + i * 54
        if act:
            draw.rounded_rectangle([cx + 16, iy, cx + sw - 16, iy + 44], radius=10, fill=pal["amber_soft"])
        draw.text((cx + 30, iy + 8), lbl, font=FONTS["body_sm"], fill=pal["amber"] if act else pal["sub"])
        draw.text((cx + sw - 46, iy + 8), cnt, font=FONTS["body_sm"], fill=pal["sub"])

    # Notes list cards in sidebar
    sample_notes = ["Welcome to Folio", "Cheatsheet", "Project Roadmap", "Reading Notes"]
    for i, title in enumerate(sample_notes):
        ny = cy + 310 + i * 96
        bg = pal["surface"] if i == 0 else pal["sidebar"]
        out = pal["border"] if i == 0 else None
        draw.rounded_rectangle([cx + 16, ny, cx + sw - 16, ny + 82], radius=14, fill=bg, outline=out, width=2)
        draw.text((cx + 28, ny + 14), title[:18], font=FONTS["body_sm"], fill=pal["ink"])
        draw.text((cx + 28, ny + 46), "#guide #markdown", font=FONTS["mono_sm"], fill=pal["sub"])

    # Main pane topbar
    mx = cx + sw
    draw.line([(mx, cy + 72), (cx + cw, cy + 72)], fill=pal["border"], width=2)
    draw.ellipse([mx + 26, cy + 29, mx + 38, cy + 41], fill=pal["green"])
    draw.text((mx + 48, cy + 20), "Saved", font=FONTS["body_sm"], fill=pal["sub"])
    draw_pill(draw, cx + cw - 110, cy + 16, "Split View", FONTS["body_sm"], pal["muted"], pal["ink"], pal["border"], px=18, py=6)

    # Title + split editor/preview
    draw.text((mx + 34, cy + 98), "Welcome to Folio", font=FONTS["h2"], fill=pal["ink"])
    draw.line([(mx, cy + 166), (cx + cw, cy + 166)], fill=pal["border"], width=2)
    mid_x = mx + (cw - sw) // 2
    draw.line([(mid_x, cy + 166), (mid_x, cy + ch)], fill=pal["border"], width=2)

    md_lines = [
        "# Welcome to Folio",
        "",
        "Write in **Markdown**",
        "with zero latency.",
        "",
        "> [!TIP] Wiki Links",
        "> [[Project Roadmap]]",
        "",
        "- [x] Local-first vault",
        "- [ ] Try #tags",
    ]
    for i, line in enumerate(md_lines):
        draw.text((mx + 26, cy + 194 + i * 38), line, font=FONTS["mono_sm"], fill=pal["sub"])

    # Rendered preview side
    px = mid_x + 26
    draw.text((px, cy + 192), "Welcome to Folio", font=FONTS["h3"], fill=pal["ink"])
    draw.line([(px, cy + 236), (cx + cw - 26, cy + 236)], fill=pal["border"], width=2)
    draw.text((px, cy + 252), "Write in Markdown", font=FONTS["body_sm"], fill=pal["ink"])
    draw.text((px, cy + 286), "with zero latency.", font=FONTS["body_sm"], fill=pal["ink"])
    # Callout box
    draw.rounded_rectangle([px, cy + 340, cx + cw - 26, cy + 448], radius=12, fill=pal["canvas"], outline=pal["border"], width=2)
    draw.rectangle([px, cy + 340, px + 8, cy + 448], fill=pal["green"])
    draw.text((px + 22, cy + 354), "TIP  Wiki Links", font=FONTS["badge"], fill=pal["green"])
    draw.rounded_rectangle([px + 22, cy + 394, px + 220, cy + 430], radius=8, fill=pal["amber_soft"])
    draw.text((px + 34, cy + 399), "Project Roadmap", font=FONTS["body_sm"], fill=pal["amber"])


def render_scene_editor(img: Image.Image, draw: ImageDraw.ImageDraw, t_local: float, dur: float) -> None:
    pal = LIGHT
    p = t_local / max(0.1, dur)
    draw_background(img, draw, pal, p, 1)
    draw_scene_header(draw, "01 • MARKDOWN ENGINE", "Edit, Split & Preview", pal, t_local)

    # View Mode Switcher Bar
    modes = ["Edit", "Split", "Preview"]
    active_mode = 1 if t_local < 1.8 else (2 if t_local < 3.4 else 1)
    seg_w, seg_h = 460, 62
    sx0, sy0 = (W - seg_w) // 2, 278
    draw.rounded_rectangle([sx0, sy0, sx0 + seg_w, sy0 + seg_h], radius=14, fill=pal["muted"], outline=pal["border"], width=2)
    tab_w = (seg_w - 12) // 3
    for i, m in enumerate(modes):
        tx = sx0 + 6 + i * tab_w
        if i == active_mode:
            draw.rounded_rectangle([tx, sy0 + 6, tx + tab_w, sy0 + seg_h - 6], radius=10, fill=pal["surface"])
        draw_centered_text(draw, tx + tab_w / 2, sy0 + 15, m, FONTS["body_sm"], pal["ink"] if i == active_mode else pal["sub"])

    # Formatting Toolbar Card
    draw_card(draw, 72, 370, 936, 1080, pal, radius=28)
    tools = ["H1", "H2", "B", "I", "</>", "• List", "☑ Task", "Quote", "[[Wiki]]", "Table"]
    tx = 102
    for t in tools:
        tw, _ = text_size(draw, t, FONTS["body_sm"])
        draw.rounded_rectangle([tx, 392, tx + tw + 22, 434], radius=8, fill=pal["muted"])
        draw.text((tx + 11, 399), t, font=FONTS["body_sm"], fill=pal["ink"])
        tx += tw + 30
        if tx > 940:
            break
    draw.line([(72, 456), (1008, 456)], fill=pal["border"], width=2)

    # Upper Editor Source (Animated Typing)
    draw.text((108, 476), "MARKDOWN SOURCE", font=FONTS["badge"], fill=pal["sub"])
    source_code = [
        "> [!NOTE] Smart Rendering",
        "> Tables, code blocks & callouts.",
        "",
        "```javascript",
        "const folio = { offline: true };",
        "```",
        "",
        "| Feature | Status |",
        "| :--- | ---: |",
        "| XSS-Safe | Ready |",
    ]
    full_chars = sum(len(l) for l in source_code)
    typed_chars = int(clamp(t_local / 2.2) * full_chars)
    acc = 0
    for i, line in enumerate(source_code):
        if acc >= typed_chars:
            break
        take = min(len(line), typed_chars - acc)
        acc += len(line)
        draw.text((108, 520 + i * 34), line[:take], font=FONTS["mono_sm"], fill=pal["ink"])

    # Divider
    draw.line([(72, 892), (1008, 892)], fill=pal["border"], width=3)

    # Lower Live Preview
    draw.text((108, 916), "LIVE PREVIEW", font=FONTS["badge"], fill=pal["amber"])
    prev_p = ease_out((t_local - 0.3) / 0.6)
    if prev_p > 0.05:
        # Callout
        draw.rounded_rectangle([108, 962, 972, 1068], radius=14, fill=pal["canvas"], outline=pal["border"], width=2)
        draw.rectangle([108, 962, 118, 1068], fill=pal["blue"])
        draw.text((138, 976), "NOTE", font=FONTS["badge"], fill=pal["blue"])
        draw.text((138, 1014), "Tables, code blocks & callouts render cleanly.", font=FONTS["body"], fill=pal["ink"])

        # Code block with Copy button
        draw.rounded_rectangle([108, 1094, 972, 1218], radius=14, fill=pal["canvas"], outline=pal["border"], width=2)
        draw.rectangle([108, 1094, 972, 1142], fill=pal["muted"])
        draw.text((132, 1104), "javascript", font=FONTS["mono_sm"], fill=pal["sub"])
        copy_lbl = "Copied!" if (t_local % 3.0) > 2.0 else "Copy"
        draw_pill(draw, 906, 1100, copy_lbl, FONTS["mono_sm"], pal["surface"], pal["ink"], pal["border"], px=16, py=4)
        draw.text((132, 1164), "const folio = { offline: true };", font=FONTS["mono"], fill=pal["ink"])

        # GFM Table
        draw.rounded_rectangle([108, 1244, 972, 1410], radius=14, fill=pal["surface"], outline=pal["border"], width=2)
        draw.rectangle([108, 1244, 972, 1300], fill=pal["muted"])
        draw.text((134, 1258), "Feature", font=FONTS["body_sm"], fill=pal["ink"])
        draw.text((820, 1258), "Status", font=FONTS["body_sm"], fill=pal["ink"])
        draw.line([(108, 1300), (972, 1300)], fill=pal["border"], width=2)
        draw.text((134, 1316), "XSS-Safe Parser", font=FONTS["body_sm"], fill=pal["sub"])
        draw.text((832, 1316), "Ready", font=FONTS["body_sm"], fill=pal["green"])
        draw.line([(108, 1356), (972, 1356)], fill=pal["border"], width=2)
        draw.text((134, 1368), "Live Word Count", font=FONTS["body_sm"], fill=pal["sub"])
        draw.text((832, 1368), "133 w", font=FONTS["body_sm"], fill=pal["amber"])


def render_scene_knowledge(img: Image.Image, draw: ImageDraw.ImageDraw, t_local: float, dur: float) -> None:
    pal = LIGHT
    p = t_local / max(0.1, dur)
    draw_background(img, draw, pal, p, 2)
    draw_scene_header(draw, "02 • KNOWLEDGE GRAPH", "Wiki Links, Tags & Outline", pal, t_local)

    # Top Connected Notes Card
    draw_card(draw, 72, 290, 936, 520, pal, radius=28)
    draw.text((112, 326), "BI-DIRECTIONAL WIKI LINKS", font=FONTS["badge"], fill=pal["amber"])

    center_x, center_y = 540, 560
    satellites = [
        (240, 440, "Welcome to Folio"),
        (840, 440, "Project Roadmap"),
        (260, 710, "Reading Notes"),
        (820, 710, "Markdown Cheatsheet"),
    ]
    pulse = 0.5 + 0.5 * math.sin(t_local * 4.5)
    for idx, (sx, sy, lbl) in enumerate(satellites):
        lp = ease_out((t_local - idx * 0.15) / 0.45)
        ex = int(lerp(center_x, sx, lp))
        ey = int(lerp(center_y, sy, lp))
        draw.line([(center_x, center_y), (ex, ey)], fill=pal["amber"], width=4)
        draw_pill(draw, ex, ey - 24, f"[[{lbl}]]", FONTS["body_sm"], pal["amber_soft"], pal["amber"], pal["amber"], px=20, py=10)

    draw_pill(
        draw,
        center_x,
        center_y - 32,
        "Active Note",
        FONTS["h3"],
        lerp_rgb(pal["amber"], (245, 158, 11), pulse),
        (255, 255, 255),
        px=32,
        py=14,
    )

    # Bottom Split: Hashtags Card + Outline & Backlinks Drawer Card
    draw_card(draw, 72, 850, 450, 590, pal, radius=28)
    draw.text((108, 890), "AUTO-INDEXED #TAGS", font=FONTS["badge"], fill=pal["sub"])
    tags = ["#guide (2)", "#work (3)", "#ideas (4)", "#markdown (1)", "#planning (2)", "#reading (3)"]
    tx, ty = 108, 955
    for idx, tag in enumerate(tags):
        tp = ease_back((t_local - 0.25 - idx * 0.08) / 0.35)
        if tp < 0.05:
            continue
        tw, _ = text_size(draw, tag, FONTS["body_sm"])
        if tx + tw + 40 > 490:
            tx = 108
            ty += 64
        active = idx == 1
        draw.rounded_rectangle([tx, ty, tx + tw + 30, ty + 48], radius=24, fill=pal["amber"] if active else pal["muted"], outline=pal["border"], width=2)
        draw.text((tx + 15, ty + 9), tag, font=FONTS["body_sm"], fill=(255, 255, 255) if active else pal["ink"])
        tx += tw + 42

    draw.text((108, 1230), "Filter your entire vault", font=FONTS["body_sm"], fill=pal["sub"])
    draw.text((108, 1268), "with one click on any tag.", font=FONTS["body_sm"], fill=pal["sub"])

    # Outline & Backlinks Card
    draw_card(draw, 558, 850, 450, 590, pal, radius=28)
    draw.text((594, 890), "OUTLINE & BACKLINKS", font=FONTS["badge"], fill=pal["amber"])
    headings = [
        (0, "Welcome to Folio"),
        (1, "Quick Highlights"),
        (2, "Three View Modes"),
        (2, "Wiki Linking"),
        (1, "Next Steps"),
    ]
    for idx, (lvl, htxt) in enumerate(headings):
        hy = 954 + idx * 52
        indent = lvl * 22
        draw.text((594 + indent, hy), htxt, font=FONTS["body_sm"], fill=pal["ink"] if lvl <= 1 else pal["sub"])

    draw.line([(594, 1235), (972, 1235)], fill=pal["border"], width=2)
    draw.text((594, 1258), "BACKLINKS (2)", font=FONTS["badge"], fill=pal["sub"])
    draw.rounded_rectangle([594, 1304, 972, 1352], radius=10, fill=pal["muted"])
    draw.text((612, 1314), "Project Roadmap", font=FONTS["body_sm"], fill=pal["ink"])
    draw.rounded_rectangle([594, 1364, 972, 1412], radius=10, fill=pal["muted"])
    draw.text((612, 1374), "Reading Notes", font=FONTS["body_sm"], fill=pal["ink"])


def render_scene_productivity(img: Image.Image, draw: ImageDraw.ImageDraw, t_local: float, dur: float) -> None:
    pal = LIGHT
    p = t_local / max(0.1, dur)
    draw_background(img, draw, pal, p, 3)
    draw_scene_header(draw, "03 • PRODUCTIVITY", "Tasks, Pins & Ctrl+K", pal, t_local)

    # Top Interactive Checklist Card
    draw_card(draw, 72, 290, 936, 470, pal, radius=28)
    draw.text((112, 326), "INTERACTIVE PREVIEW CHECKLISTS", font=FONTS["badge"], fill=pal["amber"])
    draw_pill(draw, 860, 318, "Pinned", FONTS["body_sm"], pal["amber_soft"], pal["amber"], pal["amber"], px=20, py=8)

    tasks = [
        ("Open offline Folio workspace", 0.0),
        ("Click tasks directly in Preview mode", 0.7),
        ("Auto-sync [x] back to Markdown source", 1.5),
        ("Pin priority notes to top of sidebar", 2.2),
    ]
    for idx, (txt, check_at) in enumerate(tasks):
        ty = 404 + idx * 82
        checked = t_local >= check_at
        draw.rounded_rectangle([112, ty, 968, ty + 66], radius=14, fill=pal["canvas"], outline=pal["border"], width=2)
        bx0, by0 = 136, ty + 16
        if checked:
            draw.rounded_rectangle([bx0, by0, bx0 + 34, by0 + 34], radius=8, fill=pal["amber"])
            draw.line([(bx0 + 8, by0 + 18), (bx0 + 15, by0 + 25), (bx0 + 26, by0 + 10)], fill=(255, 255, 255), width=4)
        else:
            draw.rounded_rectangle([bx0, by0, bx0 + 34, by0 + 34], radius=8, fill=pal["surface"], outline=pal["sub"], width=2)
        draw.text((190, ty + 17), txt, font=FONTS["body"], fill=pal["sub"] if checked else pal["ink"])

    # Bottom Command Palette Modal Card
    pal_p = ease_back((t_local - 0.5) / 0.5)
    py = int(820 + (1.0 - pal_p) * 90)
    draw_card(draw, 92, py, 896, 610, pal, radius=28)
    draw.rounded_rectangle([124, py + 28, 956, py + 100], radius=16, fill=pal["canvas"], outline=pal["amber"], width=3)
    draw.text((152, py + 48), "Jump to note or command…", font=FONTS["body"], fill=pal["sub"])
    draw_pill(draw, 892, py + 42, "Ctrl+K", FONTS["mono_sm"], pal["muted"], pal["ink"], pal["border"], px=14, py=6)

    results = [
        ("Project Roadmap", "Note", True),
        ("Markdown Cheatsheet", "Note", False),
        ("New Note (Ctrl+N)", "Action", False),
        ("Toggle Light / Dark Theme", "Action", False),
        ("Export Workspace Backup (.json)", "Action", False),
    ]
    sel = int(t_local / 0.85) % len(results)
    for idx, (rtitle, kind, _) in enumerate(results):
        ry = py + 128 + idx * 90
        is_sel = idx == sel
        if is_sel:
            draw.rounded_rectangle([124, ry, 956, ry + 76], radius=14, fill=pal["amber_soft"])
        draw.text((150, ry + 20), rtitle, font=FONTS["body"], fill=pal["ink"])
        draw_pill(draw, 886, ry + 18, kind, FONTS["body_sm"], pal["surface"], pal["sub"], pal["border"], px=16, py=6)


def render_scene_adaptive(img: Image.Image, draw: ImageDraw.ImageDraw, t_local: float, dur: float) -> None:
    p = t_local / max(0.1, dur)
    # Smooth wipe from Light to Obsidian Dark
    theme_mix = ease_out((t_local - 1.2) / 0.9)
    pal = {k: lerp_rgb(LIGHT[k], DARK[k], theme_mix) for k in LIGHT}
    draw_background(img, draw, pal, p, 4)
    draw_scene_header(draw, "04 • ADAPTIVE PWA", "Light, Dark & Mobile App", pal, t_local)

    # Left Desktop Theme Card (Dark Obsidian preview)
    draw_card(draw, 64, 300, 560, 1120, DARK, radius=30)
    draw.text((100, 340), "OBSIDIAN DARK MODE", font=FONTS["badge"], fill=DARK["amber"])
    draw_folio_logo(draw, 134, 434, 52, DARK["amber"], DARK["canvas"], DARK["ink"])
    draw.text((178, 412), "Folio Workspace", font=FONTS["h3"], fill=DARK["ink"])
    draw.line([(96, 488), (592, 488)], fill=DARK["border"], width=2)

    lines = [
        "High-contrast #111214",
        "Obsidian canvas paired",
        "with warm #F59E0B amber.",
        "",
        "• Serif reading mode",
        "• Offline Service Worker",
        "• Zero build step",
        "• Auto-save indicator",
    ]
    for i, line in enumerate(lines):
        draw.text((100, 520 + i * 52), line, font=FONTS["body"], fill=DARK["ink"] if i < 3 else DARK["sub"])

    draw.rounded_rectangle([100, 990, 588, 1200], radius=18, fill=DARK["canvas"], outline=DARK["border"], width=2)
    draw.text((126, 1020), "Installable Desktop App", font=FONTS["h3"], fill=DARK["amber"])
    draw.text((126, 1072), "Run via node serve.mjs or", font=FONTS["body_sm"], fill=DARK["sub"])
    draw.text((126, 1110), "open index.html directly.", font=FONTS["body_sm"], fill=DARK["sub"])

    # Right Mobile Phone Frame (375px adaptive view)
    mx, my, mw, mh = 652, 330, 364, 1060
    draw.rounded_rectangle([mx, my, mx + mw, my + mh], radius=48, fill=pal["ink"])
    draw.rounded_rectangle([mx + 12, my + 12, mx + mw - 12, my + mh - 12], radius=38, fill=pal["surface"])
    # Notch
    draw.rounded_rectangle([mx + 124, my + 22, mx + mw - 124, my + 44], radius=11, fill=pal["ink"])

    # Mobile topbar
    draw.line([(mx + 12, my + 114), (mx + mw - 12, my + 114)], fill=pal["border"], width=2)
    draw.text((mx + 34, my + 70), "≡   Edit | Preview", font=FONTS["body_sm"], fill=pal["ink"])

    # Mobile note body
    draw.text((mx + 34, my + 148), "Reading Notes", font=FONTS["h3"], fill=pal["ink"])
    draw.rounded_rectangle([mx + 34, my + 210, mx + mw - 34, my + 410], radius=16, fill=pal["canvas"], outline=pal["border"], width=2)
    draw.text((mx + 52, my + 236), "44px touch targets", font=FONTS["body_sm"], fill=pal["amber"])
    draw.text((mx + 52, my + 278), "Safe-area insets", font=FONTS["body_sm"], fill=pal["ink"])
    draw.text((mx + 52, my + 318), "Slide-over drawer", font=FONTS["body_sm"], fill=pal["ink"])
    draw.text((mx + 52, my + 358), "Offline cached PWA", font=FONTS["body_sm"], fill=pal["ink"])

    # Mobile bottom bar
    by = my + mh - 104
    draw.line([(mx + 12, by), (mx + mw - 12, by)], fill=pal["border"], width=2)
    navs = ["Notes", "Preview", "New", "Jump"]
    col_w = (mw - 24) / len(navs)
    for i, nv in enumerate(navs):
        nx = mx + 12 + col_w * (i + 0.5)
        draw.text((nx, by + 46), nv, font=FONTS["mono_sm"], fill=pal["amber"] if i == 1 else pal["sub"], anchor="mm")


def render_scene_export(img: Image.Image, draw: ImageDraw.ImageDraw, t_local: float, dur: float) -> None:
    pal = LIGHT
    p = t_local / max(0.1, dur)
    draw_background(img, draw, pal, p, 5)
    draw_scene_header(draw, "05 • ZERO LOCK-IN", "Portable Everywhere", pal, t_local)

    # Center Folio Logo
    draw_folio_logo(draw, W / 2, 540, 154, pal["amber"], pal["canvas"], pal["ink"])

    # Export format cards in 2x2 grid
    formats = [
        (".md", "Markdown", "Raw portable text"),
        (".html", "Standalone HTML", "Styled single page"),
        (".pdf", "Print / PDF", "Clean print layout"),
        (".json", "Vault Backup", "Full import & export"),
    ]
    for idx, (ext, name, desc) in enumerate(formats):
        fp = ease_back((t_local - 0.18 - idx * 0.12) / 0.4)
        col = idx % 2
        row = idx // 2
        cw, ch = 446, 220
        cx = 76 + col * 482
        cy = 700 + row * 252 + int((1.0 - clamp(fp)) * 40)
        draw_card(draw, cx, cy, cw, ch, pal, radius=24)
        draw_pill(draw, cx + 92, cy + 32, ext, FONTS["h3"], pal["amber_soft"], pal["amber"], pal["amber"], px=22, py=8)
        draw.text((cx + 32, cy + 106), name, font=FONTS["h3"], fill=pal["ink"])
        draw.text((cx + 32, cy + 154), desc, font=FONTS["body_sm"], fill=pal["sub"])

    # Finale CTA Banner
    cta_p = ease_out((t_local - 0.7) / 0.5)
    cy = int(1240 + (1.0 - cta_p) * 30)
    draw.rounded_rectangle([96, cy, W - 96, cy + 170], radius=28, fill=pal["ink"])
    draw_centered_text(draw, W / 2, cy + 34, "Folio — Markdown Workspace", FONTS["h2"], (255, 251, 235))
    draw_centered_text(draw, W / 2, cy + 98, "100% Vanilla HTML • CSS • JS  |  Offline PWA", FONTS["body"], (245, 158, 11))


SCENE_FN = {
    "hook": render_scene_hook,
    "editor": render_scene_editor,
    "knowledge": render_scene_knowledge,
    "productivity": render_scene_productivity,
    "adaptive": render_scene_adaptive,
    "export": render_scene_export,
}


def draw_captions(draw: ImageDraw.ImageDraw, scene: dict, t_local: float) -> None:
    words = scene.get("words") or []
    speech_t = t_local - scene["pad_before"]
    if not words or speech_t < 0:
        return

    # Group words into chunks of up to 4 words
    chunks = [words[i : i + 4] for i in range(0, len(words), 4)]
    active_chunk = None
    for ch in chunks:
        c_start = ch[0]["offset"]
        c_end = ch[-1]["offset"] + max(0.25, ch[-1]["duration"])
        if c_start - 0.08 <= speech_t <= c_end + 0.18:
            active_chunk = ch
            break
    if not active_chunk:
        return

    line = " ".join(w["word"] for w in active_chunk)
    tw, th = text_size(draw, line, FONTS["cap"])
    bw, bh = min(W - 80, tw + 56), th + 32
    bx0 = int((W - bw) / 2)
    by0 = 1650
    draw.rounded_rectangle([bx0, by0, bx0 + bw, by0 + bh], radius=20, fill=(15, 23, 42))

    # Draw word-by-word with amber highlight on active word
    space_w, _ = text_size(draw, " ", FONTS["cap"])
    cur_x = (W - tw) / 2
    for w in active_chunk:
        word_txt = w["word"]
        ww, _ = text_size(draw, word_txt, FONTS["cap"])
        is_now = w["offset"] - 0.04 <= speech_t <= w["offset"] + w["duration"] + 0.12
        col = (245, 158, 11) if is_now else (255, 251, 235)
        draw.text((cur_x, by0 + 13), word_txt, font=FONTS["cap"], fill=col)
        cur_x += ww + space_w


def write_srt(timeline: dict) -> None:
    def fmt_ts(sec: float) -> str:
        ms = int(round(max(0.0, sec) * 1000))
        h = ms // 3600000
        m = (ms % 3600000) // 60000
        s = (ms % 60000) // 1000
        r = ms % 1000
        return f"{h:02d}:{m:02d}:{s:02d},{r:03d}"

    lines = []
    idx = 1
    for sc in timeline["scenes"]:
        words = sc.get("words") or []
        chunks = [words[i : i + 6] for i in range(0, len(words), 6)]
        for ch in chunks:
            t0 = sc["start"] + sc["pad_before"] + ch[0]["offset"]
            t1 = sc["start"] + sc["pad_before"] + ch[-1]["offset"] + max(0.35, ch[-1]["duration"])
            lines.append(f"{idx}\n{fmt_ts(t0)} --> {fmt_ts(t1)}\n{' '.join(w['word'] for w in ch)}\n")
            idx += 1
    OUT_SRT.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    t_start = time.time()
    timeline = json.loads(TIMELINE_PATH.read_text(encoding="utf-8"))
    write_srt(timeline)

    total_duration = float(timeline["total_duration"])
    total_frames = int(round(total_duration * FPS))
    audio_path = BASE_DIR / timeline["master_audio"]

    # Save crisp cover thumbnail from Hook scene at t=1.2s
    cover_img = Image.new("RGB", (W, H), LIGHT["canvas"])
    cover_draw = ImageDraw.Draw(cover_img)
    render_scene_hook(cover_img, cover_draw, 1.4, timeline["scenes"][0]["duration"])
    cover_img.save(OUT_COVER)

    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-vcodec",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{W}x{H}",
        "-r",
        str(FPS),
        "-i",
        "-",
        "-i",
        str(audio_path),
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-shortest",
        "-movflags",
        "+faststart",
        str(OUT_VIDEO),
    ]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    scenes = timeline["scenes"]
    for frame_idx in range(total_frames):
        t = frame_idx / FPS
        scene = scenes[-1]
        for sc in scenes:
            if sc["start"] <= t < sc["end"]:
                scene = sc
                break

        t_local = max(0.0, t - scene["start"])
        img = Image.new("RGB", (W, H), LIGHT["canvas"])
        draw = ImageDraw.Draw(img)
        SCENE_FN[scene["id"]](img, draw, t_local, scene["duration"])
        draw_captions(draw, scene, t_local)

        proc.stdin.write(img.tobytes())

    proc.stdin.close()
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"ffmpeg exited with code {ret}")

    elapsed = time.time() - t_start
    print(f"Rendered {OUT_VIDEO.name} ({total_frames} frames, {total_duration:.2f}s) in {elapsed:.1f}s")


if __name__ == "__main__":
    main()

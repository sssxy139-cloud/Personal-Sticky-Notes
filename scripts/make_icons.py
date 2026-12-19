#!/usr/bin/env python3
"""Generate the app icon, .icns and macOS tray template assets."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
SCALE = 2
SIZE = 1024 * SCALE


def rounded_rect(draw, box, radius, fill=None, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def rotate_layer(layer: Image.Image, angle: float) -> Image.Image:
    return layer.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)


def paste_center(base: Image.Image, layer: Image.Image, center: tuple[int, int]):
    x = int(center[0] - layer.width / 2)
    y = int(center[1] - layer.height / 2)
    base.alpha_composite(layer, (x, y))


def draw_note(w: int, h: int, fill: tuple[int, ...], line_color: tuple[int, ...], fold: bool = True):
    note = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(note)
    radius = int(w * 0.055)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=fill)

    # A slim highlight on the top edge makes the paper feel tactile.
    d.rounded_rectangle(
        (int(w * 0.06), int(h * 0.018), int(w * 0.94), int(h * 0.048)),
        radius=int(h * 0.014),
        fill=(255, 255, 255, 55),
    )

    # Ruled lines.
    left = int(w * 0.15)
    right = int(w * 0.84)
    for idx, width_factor in enumerate((0.72, 0.9, 0.58)):
        top = int(h * (0.43 + idx * 0.115))
        d.rounded_rectangle(
            (left, top, left + int((right - left) * width_factor), top + int(h * 0.018)),
            radius=int(h * 0.009),
            fill=line_color,
        )

    # A small check mark, drawn as two rounded strokes.
    cx, cy = int(w * 0.25), int(h * 0.31)
    d.line(
        [(cx - int(w * 0.045), cy), (cx - int(w * 0.012), cy + int(h * 0.038)), (cx + int(w * 0.062), cy - int(h * 0.045))],
        fill=line_color,
        width=max(2, int(w * 0.018)),
        joint="curve",
    )

    if fold:
        fold_size = int(w * 0.16)
        pts = [(w - fold_size, h - 1), (w - 1, h - fold_size), (w - 1, h - 1)]
        d.polygon(pts, fill=(0, 0, 0, 24))
        d.line(
            [(w - fold_size, h - 2), (w - 2, h - fold_size)],
            fill=(255, 255, 255, 70),
            width=max(2, int(w * 0.005)),
        )
    return note


def make_icon() -> Image.Image:
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    inset = int(SIZE * 0.07)
    radius = int(SIZE * 0.205)
    tile_box = (inset, inset, SIZE - inset, SIZE - inset)

    # Crisp charcoal tile. macOS supplies the outer drop shadow on the dock.
    tile = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile)
    td.rounded_rectangle(tile_box, radius=radius, fill=(43, 40, 34, 255))

    # A warm pool of light, clipped to the tile.
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle(tile_box, radius=radius, fill=255)
    glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse(
        (int(SIZE * 0.13), int(SIZE * 0.04), int(SIZE * 0.8), int(SIZE * 0.72)),
        fill=(240, 189, 86, 54),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(int(SIZE * 0.08)))
    tile = Image.alpha_composite(tile, glow)

    # A second, cooler glow near the bottom keeps the tile from feeling flat.
    cool = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cool)
    cd.ellipse(
        (int(SIZE * 0.42), int(SIZE * 0.62), int(SIZE * 1.02), int(SIZE * 1.08)),
        fill=(76, 105, 87, 34),
    )
    cool = cool.filter(ImageFilter.GaussianBlur(int(SIZE * 0.08)))
    tile = Image.alpha_composite(tile, cool)
    tile.putalpha(mask)

    # Fine rim light plus a darker lower rim.
    td = ImageDraw.Draw(tile)
    td.rounded_rectangle(
        tile_box,
        radius=radius,
        outline=(255, 245, 217, 42),
        width=max(2, int(SIZE * 0.0025)),
    )
    canvas.alpha_composite(tile)

    center = (int(SIZE * 0.505), int(SIZE * 0.535))
    specs = [
        # angle, fill, line, size, offset
        (-9.0, (176, 211, 181, 255), (45, 72, 49, 150), 0.485, (-54, 30)),
        (6.5, (245, 183, 156, 255), (91, 53, 40, 150), 0.505, (52, 16)),
        (-2.4, (248, 225, 139, 255), (81, 63, 28, 235), 0.53, (-2, 14)),
    ]
    shadow_pool = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    rendered_cards = []

    for angle, fill, line_color, size_factor, (dx, dy) in specs:
        card_w = int(SIZE * size_factor)
        card_h = int(SIZE * size_factor * 1.03)
        note = draw_note(card_w, card_h, fill, line_color)
        rotated = rotate_layer(note, angle)

        # A tight, soft shadow directly under each card.
        shadow_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow_layer)
        sd.rounded_rectangle(
            (
                center[0] + dx - card_w // 2,
                center[1] + dy - card_h // 2 + int(SIZE * 0.016),
                center[0] + dx + card_w // 2,
                center[1] + dy + card_h // 2 + int(SIZE * 0.016),
            ),
            radius=int(card_w * 0.055),
            fill=(0, 0, 0, 95),
        )
        shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(int(SIZE * 0.013)))
        shadow_pool.alpha_composite(shadow_layer)
        rendered_cards.append((rotated, (center[0] + dx, center[1] + dy)))

    shadow_pool.putalpha(ImageChops.multiply(shadow_pool.getchannel("A"), mask))
    canvas.alpha_composite(shadow_pool, (0, 0))
    for card, card_center in rendered_cards:
        paste_center(canvas, card, card_center)

    # Translucent tape across the front note.
    tape_w = int(SIZE * 0.155)
    tape_h = int(SIZE * 0.035)
    tape = Image.new("RGBA", (tape_w, tape_h), (0, 0, 0, 0))
    taped = ImageDraw.Draw(tape)
    taped.rectangle((0, 0, tape_w, tape_h), fill=(255, 248, 220, 175))
    taped.line((0, 0, 0, tape_h), fill=(173, 151, 109, 55), width=2)
    taped.line((tape_w - 1, 0, tape_w - 1, tape_h), fill=(173, 151, 109, 55), width=2)
    tape = rotate_layer(tape, -3.5)
    paste_center(canvas, tape, (center[0] - int(SIZE * 0.004), center[1] - int(SIZE * 0.262)))

    return canvas.resize((1024, 1024), Image.Resampling.LANCZOS)


def make_tray() -> None:
    for scale, suffix in ((1, ""), (2, "@2x")):
        s = 18 * scale
        image = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        d = ImageDraw.Draw(image)
        stroke = max(1, round(1.5 * scale))
        # back sheet
        d.rounded_rectangle(
            (round(5.5 * scale), round(2.5 * scale), round(15.5 * scale), round(13.5 * scale)),
            radius=round(2 * scale),
            outline=(0, 0, 0, 255),
            width=stroke,
        )
        # front sheet
        d.rounded_rectangle(
            (round(2.5 * scale), round(5.0 * scale), round(12.5 * scale), round(16.0 * scale)),
            radius=round(2 * scale),
            fill=(0, 0, 0, 0),
            outline=(0, 0, 0, 255),
            width=stroke,
        )
        # ruled lines
        d.line(
            (round(5.0 * scale), round(9.0 * scale), round(10.0 * scale), round(9.0 * scale)),
            fill=(0, 0, 0, 255),
            width=stroke,
        )
        d.line(
            (round(5.0 * scale), round(12.0 * scale), round(8.5 * scale), round(12.0 * scale)),
            fill=(0, 0, 0, 255),
            width=stroke,
        )
        image.save(ASSETS / f"trayTemplate{suffix}.png")


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    icon = make_icon()
    icon.save(ASSETS / "icon.png")

    iconset = ASSETS / "icon.iconset"
    iconset.mkdir(exist_ok=True)
    for base in (16, 32, 128, 256, 512):
        for factor, name in ((1, f"icon_{base}x{base}.png"), (2, f"icon_{base}x{base}@2x.png")):
            resized = icon.resize((base * factor, base * factor), Image.Resampling.LANCZOS)
            resized.save(iconset / name)

    make_tray()
    print("icons written to", ASSETS)


if __name__ == "__main__":
    main()

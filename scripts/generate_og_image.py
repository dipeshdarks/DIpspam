"""Generate web/public/assets/og-image.png (1200x630) — the Open Graph card.

Run from the repository root:  python scripts/generate_og_image.py
Requires Pillow (pip install pillow).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "assets" / "og-image.png"

BG = (11, 15, 25)
PANEL = (17, 24, 39)
BLUE = (59, 130, 246)
VIOLET = (139, 92, 246)
TEXT = (229, 234, 243)
DIM = (148, 163, 184)
HAM = (16, 185, 129)
SPAM = (244, 63, 94)


def font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
        if bold
        else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
        if bold
        else "/System/Library/Fonts/Supplemental/Arial.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default(size=size)


def rounded(draw: ImageDraw.ImageDraw, box, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def main() -> None:
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)

    # Ambient glows
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-220, -260, 520, 420], fill=(30, 58, 130))
    gd.ellipse([760, 320, 1460, 940], fill=(76, 29, 149))
    img = Image.blend(img, glow, 0.35)
    d = ImageDraw.Draw(img)

    # Top accent bar
    for i, color in enumerate((BLUE, VIOLET, HAM)):
        d.rectangle([0, i * 6, W, i * 6 + 6], fill=color)

    # Brand row
    rounded(d, (72, 84, 132, 144), 12, PANEL, outline=BLUE, width=2)
    d.text((86, 96), "AI", font=font(30), fill=BLUE)
    d.text((152, 92), "DIPSPAM", font=font(44), fill=TEXT)

    # Headline
    d.text((72, 210), "Free AI Spam Message Detector", font=font(66), fill=TEXT)
    d.text((72, 296), "Ham or Spam classifier · real machine-learning model", font=font(34, bold=False), fill=DIM)

    # Metric cards
    cards = [
        ("96.79%", "held-out accuracy", HAM),
        ("268,340", "training messages", BLUE),
        ("TF-IDF", "+ Multinomial NB", VIOLET),
    ]
    x = 72
    for value, label, color in cards:
        rounded(d, (x, 392, x + 336, 520), 16, PANEL, outline=(31, 41, 55), width=2)
        d.rectangle([x, 392, x + 6, 520], fill=color)
        d.text((x + 28, 418), value, font=font(40), fill=color)
        d.text((x + 28, 470), label, font=font(24, bold=False), fill=DIM)
        x += 360

    # Footer
    d.text((72, 560), "dipspam.vercel.app  ·  github.com/dipeshdarks/DIpspam", font=font(24, bold=False), fill=DIM)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG", optimize=True)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()

"""Render the landing hero for social previews. Run with Python 3 and Pillow from any directory."""

import re
from html import unescape
from pathlib import Path
from textwrap import wrap

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "apps/web"
FONTS = ROOT / "packages/ui/src/assets/fonts"
HTML = (WEB / "index.html").read_text()
INK = "#292927"
MUTED = "#6b6b68"


def font(name, size, weight):
    """@param name Font asset. @param size Pixel height. @param weight Variable weight. @returns A local font."""
    face = ImageFont.truetype(str(FONTS / (name + ".ttf")), size)
    face.set_variation_by_axes([weight])
    return face


def contents(markup):
    """@param markup HTML fragment. @returns Its visible text with whitespace collapsed."""
    return " ".join(unescape(re.sub(r"<[^>]*>", "", markup)).split())


def render():
    """@returns Nothing. Writes the 1200 by 630 social image from the hero's live copy, fonts and product shot."""
    width, height = 1200, 630
    card = Image.new("RGB", (width, height))
    ramp = Image.new("L", (width, height))
    ramp.putdata([
        round(255 * min(1, (((x - 600) / 1050) ** 2 + ((y + 80) / 600) ** 2) ** .5))
        for y in range(height) for x in range(width)
    ])
    card.paste(ImageOps.colorize(ramp, "white", "#efefec", mid="#f6f6f4"))
    draw = ImageDraw.Draw(card)
    nav = re.search(r'<nav\b[^>]*>(.*?)</nav>', HTML, re.S)[1]
    links = re.findall(r'<a\b[^>]*>(.*?)</a>', nav, re.S)
    mark = Image.open(WEB / "public/apple-touch-icon.png").resize((28, 28), Image.Resampling.LANCZOS)
    corners = Image.new("L", mark.size)
    ImageDraw.Draw(corners).rounded_rectangle((0, 0, 27, 27), radius=7, fill=255)
    card.paste(mark, (84, 17), corners)
    draw.text((120, 31), contents(links[0]), font=font("inter", 17, 700), fill=INK, anchor="lm")
    right = 1116
    for link in reversed(links[1:]):
        label = contents(link)
        face = font("inter", 15, 600 if link == links[-1] else 400)
        draw.text((right, 31), label, font=face, anchor="rm", fill=INK)
        right -= draw.textlength(label, font=face) + 27

    headline = re.search(r"<h1[^>]*>(.*?)</h1>", HTML, re.S)[1]
    for index, line in enumerate(re.findall(r"<span>(.*?)</span>", headline, re.S)):
        draw.text((600, 108 + index * 62), contents(line), font=font("playpen-sans", 60, 700), fill=INK, anchor="mm")
    paragraph = contents(re.search(r'<p class="sub">(.*?)</p>', HTML, re.S)[1])
    for index, line in enumerate(wrap(paragraph, width=61)):
        draw.text((600, 229 + index * 26), line, font=font("inter", 19, 400), fill=MUTED, anchor="mm")
    actions = re.search(r'<div class="actions">(.*?)</div>', HTML, re.S)[1]
    button, hint = re.search(r'<button[^>]*>(.*?)</button>\s*<span>(.*?)</span>', actions, re.S).groups()
    draw.rounded_rectangle((400, 312, 546, 359), radius=24, fill=INK)
    draw.text((473, 335), contents(button), font=font("inter", 17, 600), fill="white", anchor="mm")
    draw.text((560, 335), contents(hint), font=font("inter", 15, 400), fill=MUTED, anchor="lm")
    facts = re.search(r'<ul class="facts[^"]*">(.*?)</ul>', HTML, re.S)[1]
    labels = [contents(item) for item in re.findall(r"<li>(.*?)</li>", facts, re.S)]
    face = font("inter", 14, 400)
    left = (width - sum(draw.textlength(item, font=face) + 34 for item in labels) + 20) / 2
    for label in labels:
        draw.ellipse((left, 380, left + 6, 386), fill="#8fb79f")
        draw.text((left + 14, 383), label, font=face, fill=MUTED, anchor="lm")
        left += draw.textlength(label, font=face) + 34
    shot = re.search(r'id="hero-shot".*?<img src="([^"]+)"', HTML, re.S)[1]
    image = Image.open(WEB / "public" / shot.lstrip("/")).convert("RGB")
    image.thumbnail((1032, 1000), Image.Resampling.LANCZOS)
    mask = Image.new("L", image.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, image.width-1, image.height-1), radius=12, fill=255)
    card.paste(image, ((width-image.width)//2, 433), mask)
    card.save(WEB / "public/og.png", optimize=True)


if __name__ == "__main__":
    render()

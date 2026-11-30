"""Create focused PNG landing crops from the approved full app screenshots using macOS sips."""

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".github/assets"
OUTPUT = ROOT / "apps/web/public/landing"
CROPS = {
    "edit-text": ("app-edit-text-wide-dark.png", 1200, 2100, 280, 480),
    "comments": ("app-comments-wide-dark.png", 1050, 2200, 350, 360),
    "form-signed": ("app-form-signed-wide-light.png", 1250, 2200, 180, 350),
    "organize": ("app-organize-wide-light.png", 664, 1520, 161, 0),
}

def render_organize(crop):
    """@param crop Source filename, height, width, top and left.
    @returns Nothing. Crops at 2x, then downsamples the same framing to 1x."""
    filename, height, width, top, left = crop
    retina = OUTPUT / "organize-crop-2x.png"
    subprocess.run([
        "sips", "-c", str(height), str(width), "--cropOffset", str(top), str(left),
        str(SOURCE / filename), "--out", str(retina),
    ], check=True, capture_output=True)
    subprocess.run([
        "sips", "-z", str(height // 2), str(width // 2), str(retina),
        "--out", str(OUTPUT / "organize-crop-1x.png"),
    ], check=True, capture_output=True)

def render():
    """@returns Nothing. Writes focused PNG crops for the feature rows."""
    for name, crop in CROPS.items():
        if name == "organize":
            render_organize(crop)
            continue
        filename, height, width, top, left = crop
        for scale in (1, 2):
            output = OUTPUT / f"{name}-crop-{scale}x.png"
            subprocess.run([
                "sips", "-c", str(height), str(width), "--cropOffset", str(top), str(left),
                "-z", str(height * scale), str(width * scale), str(SOURCE / filename),
                "--out", str(output),
            ], check=True, capture_output=True)

if __name__ == "__main__":
    render()

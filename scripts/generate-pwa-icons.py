"""Genera los iconos PWA desde el escudo de Barcelona (08019.png, 256x256).
Fondo #070b14 = variable --bg de src/style.css, para que el icono
instalado encaje con la estética actual sin cambios visuales en la app.
Uso: python scripts/generate-pwa-icons.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public" / "escudos" / "08019.png"
OUT = ROOT / "public" / "icons"
BG = (7, 11, 20, 255)  # #070b14


def make(size: int, shield_ratio: float, dest: Path) -> None:
    canvas = Image.new("RGBA", (size, size), BG)
    shield = Image.open(SRC).convert("RGBA")
    inner = round(size * shield_ratio)
    shield = shield.resize((inner, inner), Image.LANCZOS)
    canvas.alpha_composite(shield, ((size - inner) // 2, (size - inner) // 2))
    canvas.convert("RGB").save(dest, optimize=True)
    print(f"{dest.relative_to(ROOT)} ({size}x{size}, escudo {shield_ratio:.0%})")


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"No existe {SRC}")
    OUT.mkdir(parents=True, exist_ok=True)
    make(192, 0.78, OUT / "icon-192.png")
    make(512, 0.78, OUT / "icon-512.png")
    # Maskable: zona segura (círculo del 80% central) -> escudo mas pequeño.
    make(512, 0.58, OUT / "icon-maskable-512.png")
    # iOS no admite transparencia y recorta con esquinas propias.
    make(180, 0.78, OUT / "apple-touch-icon.png")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Valida que los archivos de texto del repositorio sean UTF-8 limpios
y no contengan mojibake (doble codificación UTF-8 -> cp1252 -> UTF-8).

Uso: python scripts/check-encoding.py [fichero ...]
Sin argumentos revisa los ficheros de raíz, src/, public/ y scripts/
(excluye node_modules y dist).
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROOT_FILES = ["README.md", "vite.config.ts", "package.json", "tsconfig.json"]

# Secuencias típicas de mojibake UTF-8 interpretado como cp1252
MOJIBAKE = ["Ã", "â€", "ðŸ", "Â»", "ï¸", "Â·", "Â¿", "Â¡", "Â", "â€™", "â€“", "â€”", "â€"]


def looks_like_mojibake(text: str) -> bool:
    return any(seq in text for seq in MOJIBAKE)


def check_file(path: Path) -> list[str]:
    problemas: list[str] = []
    try:
        text = path.read_text(encoding="utf-8")
    except UnicodeDecodeError as e:
        return [f"{path.relative_to(ROOT)}: NO es UTF-8 válido ({e})"]
    if looks_like_mojibake(text):
        lineas = [i + 1 for i, l in enumerate(text.splitlines()) if looks_like_mojibake(l)]
        problemas.append(f"{path.relative_to(ROOT)}: mojibake en líneas {lineas[:10]}{'...' if len(lineas) > 10 else ''}")
    return problemas


def main(files: list[str]) -> int:
    if files:
        targets = [Path(f) for f in files]
    else:
        targets = [Path(f) for f in ROOT_FILES]
        for carpeta in ["src", "public", "scripts"]:
            for p in (ROOT / carpeta).rglob("*"):
                if p.is_file() and p.suffix.lower() in {".ts", ".js", ".mjs", ".py", ".html", ".css", ".json", ".md", ".txt"}:
                    targets.append(p)

    fallos = 0
    revisados = 0
    for p in targets:
        if p.name in {"fix-encoding.py", "check-encoding.py"}:
            continue  # contienen secuencias de ejemplo intencionales
        if "node_modules" in p.parts or "\\dist\\" in str(p) or "/dist/" in str(p):
            continue
        revisados += 1
        for problema in check_file(p):
            print(problema)
            fallos += 1

    print(f"Revisados {revisados} archivos, {fallos} con problemas.")
    return 1 if fallos else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

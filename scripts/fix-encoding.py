"""Repara mojibake (doble codificación UTF-8) en ficheros de texto.

Un texto UTF-8 válido (p. ej. "Población ≈ 🎲") que se interpreta como
cp1252 y se vuelve a guardar como UTF-8 produce "PoblaciÃ³n â‰ˆ ðŸŽ²".
Este script revierte ese proceso solo en las secuencias que forman
UTF-8 válido al re-codificarlas a cp1252; los caracteres ya correctos
(una "ó" suelta, una comilla tipográfica, un emoji genuino...) no
forman secuencias válidas o no son mapeables a un byte cp1252, y se
conservan intactos. Es idempotente: ejecutarlo dos veces no cambia
nada la segunda vez.

Uso: python scripts/fix-encoding.py [fichero ...]
Por defecto repara src/main.ts.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def char_to_byte(c: str) -> int | None:
    o = ord(c)
    if o < 128:
        return o
    try:
        return c.encode("cp1252")[0]
    except UnicodeEncodeError:
        # Bytes 0x80-0x9F sin carácter cp1252 (p. ej. 0x8D, 0x8F, 0x9D de
        # un emoji) quedan como controles C1 U+0080-U+009F en el mojibake.
        return o if 0x80 <= o <= 0x9F else None


def repair_segment(chars: list[str], bs: bytes) -> str:
    """Decodifica greedy las secuencias UTF-8 válidas de `bs`.

    Cada byte de `bs` procede de un carácter de `chars`; si una posición
    no inicia una secuencia UTF-8 válida, se conserva su carácter.
    """
    out: list[str] = []
    i = 0
    while i < len(bs):
        b = bs[i]
        length = 0
        if 0xC2 <= b <= 0xDF:
            length = 2
        elif 0xE0 <= b <= 0xEF:
            length = 3
        elif 0xF0 <= b <= 0xF4:
            length = 4
        if length and i + length <= len(bs):
            try:
                out.append(bs[i : i + length].decode("utf-8"))
                i += length
                continue
            except UnicodeDecodeError:
                pass
        out.append(chars[i])
        i += 1
    return "".join(out)


def repair_run(run: str) -> str:
    out: list[str] = []
    chars: list[str] = []
    bs = bytearray()

    def flush() -> None:
        if chars:
            out.append(repair_segment(chars, bytes(bs)))
            chars.clear()
            bs.clear()

    for c in run:
        b = char_to_byte(c)
        if b is None:
            flush()
            out.append(c)
        else:
            chars.append(c)
            bs.append(b)
    flush()
    return "".join(out)


def repair_text(text: str) -> str:
    out: list[str] = []
    run: list[str] = []
    for c in text:
        if ord(c) > 127:
            run.append(c)
        else:
            if run:
                out.append(repair_run("".join(run)))
                run.clear()
            out.append(c)
    if run:
        out.append(repair_run("".join(run)))
    return "".join(out)


def main(files: list[str]) -> None:
    for rel in files:
        path = (ROOT / rel) if not Path(rel).is_absolute() else Path(rel)
        text = path.read_text(encoding="utf-8")
        fixed = repair_text(text)
        if fixed == text:
            print(f"{rel}: sin cambios")
        else:
            path.write_text(fixed, encoding="utf-8", newline="")
            print(f"{rel}: reparado ({len(text) - len(fixed)} caracteres menos)")


if __name__ == "__main__":
    main(sys.argv[1:] or ["src/main.ts"])

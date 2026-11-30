#!/usr/bin/env python3
"""Erzeugt die App-Icons ohne Zusatzpakete (reiner PNG-Schreiber)."""
import math, struct, zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "icons"

def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))

def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)

def pixel(u, v):
    """u, v in 0..1"""
    bg = mix((16, 22, 40), (9, 12, 22), v)
    d = math.hypot(u - 0.5, v - 0.5)
    col = bg
    # weicher Schein
    glow = max(0.0, 1 - d / 0.46) ** 2 * 0.35
    col = mix(col, (92, 200, 192), glow)
    # äußerer Ring
    ring = smooth(0.335, 0.343, d) * (1 - smooth(0.349, 0.357, d))
    col = mix(col, (126, 190, 214), ring * 0.55)
    # Kugel mit Verlauf Türkis -> Violett
    hl = math.hypot(u - 0.44, v - 0.42)
    orb = mix((150, 226, 214), (128, 124, 232), min(1.0, hl / 0.3))
    col = mix(col, orb, 1 - smooth(0.232, 0.24, d))
    return col

def png(size, path):
    raw = bytearray()
    ss = 2  # Supersampling
    for y in range(size):
        raw.append(0)
        for x in range(size):
            acc = [0.0, 0.0, 0.0]
            for sy in range(ss):
                for sx in range(ss):
                    c = pixel((x + (sx + 0.5) / ss) / size, (y + (sy + 0.5) / ss) / size)
                    acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]
            raw.extend(int(round(a / (ss * ss))) for a in acc)
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(data)

OUT.mkdir(exist_ok=True)
for name, size in (("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)):
    png(size, OUT / name)
    print(name)

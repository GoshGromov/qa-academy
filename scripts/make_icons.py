#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Генератор иконок QA-Академии (чистый Python, без зависимостей)."""
import struct
import zlib

GLYPHS = {
    'Q': ["01110", "10001", "10001", "10001", "10001", "10010", "01101"],
    'A': ["00100", "01010", "10001", "10001", "11111", "10001", "10001"],
}

def png_write(path, size, pixel_fn):
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            r, g, b, a = pixel_fn(x, y, size)
            row += bytes((r, g, b, a))
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    data = (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9))
            + chunk(b'IEND', b''))
    with open(path, 'wb') as f:
        f.write(data)
    print('ok', path)

def make(size, out):
    radius = size * 0.225
    # градиент по диагонали #6366f1 -> #22d3ee
    c1, c2 = (99, 102, 241), (34, 211, 238)
    # область монограммы
    text_w = 11  # 5 + 1 + 5 колонок
    text_h = 7
    cell = size * 0.062
    total_w = text_w * cell
    total_h = text_h * cell
    x0 = (size - total_w) / 2
    y0 = (size - total_h) / 2
    def px(x, y, size):
        # скруглённые углы
        cx = min(x, size - 1 - x)
        cy = min(y, size - 1 - y)
        # внутри угловой зоны проверяем окружность
        if cx < radius and cy < radius:
            dx, dy = radius - cx, radius - cy
            if dx * dx + dy * dy > radius * radius:
                return (0, 0, 0, 0)
        t = (x + y) / (2 * size)
        r = int(c1[0] + (c2[0] - c1[0]) * t)
        g = int(c1[1] + (c2[1] - c1[1]) * t)
        b = int(c1[2] + (c2[2] - c1[2]) * t)
        # монограмма: две буквы
        gx = (x - x0) / cell
        gy = (y - y0) / cell
        white = 0.0
        for letter, lx in (('Q', 0), ('A', 6)):
            col = int(gx - lx)
            row = int(gy)
            if 0 <= row < 7 and 0 <= col < 5 and GLYPHS[letter][row][col] == '1':
                white = 1.0
        if white:
            r = int(r * 0.25 + 255 * 0.75)
            g = int(g * 0.25 + 255 * 0.75)
            b = int(b * 0.25 + 255 * 0.75)
        return (r, g, b, 255)
    png_write(out, size, px)

if __name__ == '__main__':
    make(512, 'icon-512.png')
    make(192, 'icon-192.png')

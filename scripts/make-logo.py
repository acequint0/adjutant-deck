"""Make public/logo.png from a logo picture.

The output is a transparent white shape with the logo's light and shade in the
alpha channel. The web UI uses it as a CSS mask filled with the page accent
color, so the logo takes the color of each page.

Uses only the Python standard library.

Usage:
  python scripts/make-logo.py <source.png> [output.png] [size]
"""

import struct
import sys
import zlib


def read_png(path):
    data = open(path, "rb").read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit("Not a PNG file: " + path)
    pos = 8
    idat = b""
    width = height = 0
    while pos < len(data):
        length, = struct.unpack(">I", data[pos:pos + 4])
        kind = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        if kind == b"IHDR":
            width, height, depth, ctype, _, _, interlace = struct.unpack(">IIBBBBB", body)
            if depth != 8 or ctype not in (2, 6) or interlace != 0:
                raise SystemExit("Need an 8-bit RGB or RGBA PNG without interlacing")
            channels = 3 if ctype == 2 else 4
        elif kind == b"IDAT":
            idat += body
        pos += 12 + length

    raw = zlib.decompress(idat)
    stride = width * channels
    rows = []
    prev = bytearray(stride)
    i = 0
    for _ in range(height):
        kind = raw[i]
        line = bytearray(raw[i + 1:i + 1 + stride])
        i += 1 + stride
        if kind == 1:
            for x in range(channels, stride):
                line[x] = (line[x] + line[x - channels]) & 255
        elif kind == 2:
            for x in range(stride):
                line[x] = (line[x] + prev[x]) & 255
        elif kind == 3:
            for x in range(stride):
                left = line[x - channels] if x >= channels else 0
                line[x] = (line[x] + ((left + prev[x]) >> 1)) & 255
        elif kind == 4:
            for x in range(stride):
                a = line[x - channels] if x >= channels else 0
                b = prev[x]
                c = prev[x - channels] if x >= channels else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pick = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                line[x] = (line[x] + pick) & 255
        prev = line
        rows.append(line)
    return width, height, channels, rows


def write_png(path, width, height, rgba_rows):
    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + bytes(row) for row in rgba_rows)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    open(path, "wb").write(png)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    source = sys.argv[1]
    output = sys.argv[2] if len(sys.argv) > 2 else "public/logo.png"
    size = int(sys.argv[3]) if len(sys.argv) > 3 else 256

    width, height, channels, rows = read_png(source)

    # Brightness of each pixel becomes its alpha (black background -> clear).
    alpha = []
    for line in rows:
        out = bytearray(width)
        for x in range(width):
            r = line[x * channels]
            g = line[x * channels + 1]
            b = line[x * channels + 2]
            v = max(r, g, b)
            out[x] = 0 if v <= 12 else min(255, int((v - 12) * 255 / 225))
        alpha.append(out)

    # Crop to the logo shape.
    left, top, right, bottom = width, height, -1, -1
    for y in range(height):
        line = alpha[y]
        for x in range(width):
            if line[x] > 20:
                if x < left:
                    left = x
                if x > right:
                    right = x
                if y < top:
                    top = y
                if y > bottom:
                    bottom = y
    if right < 0:
        raise SystemExit("No logo shape found")
    side = max(right - left + 1, bottom - top + 1)
    # Make the crop square, centered on the shape.
    cx = (left + right + 1) / 2
    cy = (top + bottom + 1) / 2
    x0 = cx - side / 2
    y0 = cy - side / 2

    # Supersampled box downscale to size x size.
    samples = 4
    out_rows = []
    for oy in range(size):
        row = bytearray(size * 4)
        for ox in range(size):
            total = 0
            for sy in range(samples):
                for sx in range(samples):
                    fx = x0 + (ox + (sx + 0.5) / samples) * side / size
                    fy = y0 + (oy + (sy + 0.5) / samples) * side / size
                    ix = int(fx)
                    iy = int(fy)
                    if 0 <= ix < width and 0 <= iy < height:
                        total += alpha[iy][ix]
            a = total // (samples * samples)
            row[ox * 4] = 255
            row[ox * 4 + 1] = 255
            row[ox * 4 + 2] = 255
            row[ox * 4 + 3] = a
        out_rows.append(row)

    write_png(output, size, size, out_rows)
    print("Wrote %s (%dx%d) from %s (%dx%d), crop %d px" % (output, size, size, source, width, height, side))


if __name__ == "__main__":
    main()

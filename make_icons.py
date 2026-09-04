# make_icons.py —— 用纯标准库生成 ClipAI 的图标（16 / 48 / 128，PNG，RGBA）。
# 设计：圆角方框（靛蓝→紫渐变）+ 白色四角星（"AI 魔法"符号）。
# 运行：python make_icons.py  →  输出到 icons/icon16.png、icon48.png、icon128.png
import math
import os
import struct
import zlib


def make_chunk(typ, data):
    return (
        struct.pack(">I", len(data))
        + typ
        + data
        + struct.pack(">I", zlib.crc32(typ + data) & 0xFFFFFFFF)
    )


def write_png(path, size, rows):
    # rows: 每行一个 bytes，长度 size*4（RGBA）
    raw = b"".join(b"\x00" + row for row in rows)
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)  # 8bit RGBA
    data = (
        b"\x89PNG\r\n\x1a\n"
        + make_chunk(b"IHDR", ihdr)
        + make_chunk(b"IDAT", zlib.compress(raw, 9))
        + make_chunk(b"IEND", b"")
    )
    with open(path, "wb") as f:
        f.write(data)


def point_in_poly(x, y, pts):
    inside = False
    j = len(pts) - 1
    for i in range(len(pts)):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


def in_rounded_rect(x, y, cx, cy, ext, r):
    qx = abs(x - cx) - (ext - r)
    qy = abs(y - cy) - (ext - r)
    d = math.sqrt(max(qx, 0.0) ** 2 + max(qy, 0.0) ** 2) + min(max(qx, qy), 0.0) - r
    return d < 0


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def render(size, ss=8):
    # ss 是超采样倍数：先在高分辨率下画，再平均，得到平滑抗锯齿边缘
    cx = cy = size / 2.0
    ext = size / 2.0 - size * 0.02  # 圆角方框的半边长
    r = size * 0.22                  # 圆角半径

    # 四角星：外顶点在正上/下/左/右，内顶点在对角线，交替连接
    outer = size * 0.30
    inner = size * 0.085
    pts = []
    for k in range(8):
        ang = math.pi / 4 * k
        rad = outer if k % 2 == 0 else inner
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))

    top = (99, 102, 241)     # #6366F1
    bottom = (139, 92, 246)  # #8B5CF6

    rows = []
    for py in range(size):
        row = bytearray()
        for px in range(size):
            ar = ag = ab = aa = 0
            for sy in range(ss):
                for sx in range(ss):
                    x = px + (sx + 0.5) / ss
                    y = py + (sy + 0.5) / ss
                    if not in_rounded_rect(x, y, cx, cy, ext, r):
                        continue  # 透明
                    if point_in_poly(x, y, pts):
                        ar += 255; ag += 255; ab += 255; aa += 255  # 白色星
                    else:
                        c = lerp(top, bottom, y / size)
                        ar += c[0]; ag += c[1]; ab += c[2]; aa += 255
            n = ss * ss
            row += bytes((ar // n, ag // n, ab // n, aa // n))
        rows.append(bytes(row))
    return rows


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out_dir = os.path.join(here, "icons")
    os.makedirs(out_dir, exist_ok=True)
    for size in (16, 48, 128):
        write_png(os.path.join(out_dir, "icon%d.png" % size), size, render(size))
        print("wrote icons/icon%d.png" % size)


if __name__ == "__main__":
    main()

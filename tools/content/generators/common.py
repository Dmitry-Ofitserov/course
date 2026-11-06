import base64
import html
import json
import math
from fractions import Fraction


def esc(s):
    return html.escape(str(s), quote=False)


def p(*lines):
    return "".join(f"<p>{line}</p>" for line in lines)


def table(rows, header=None):
    out = ["<table><tbody>"]
    if header is not None:
        out.append("<tr>" + "".join(f"<th>{esc(h)}</th>" for h in header) + "</tr>")
    for row in rows:
        out.append("<tr>" + "".join(
            f"<th>{esc(c[1:])}</th>" if isinstance(c, str) and c.startswith("\x00") else f"<td>{esc(c)}</td>"
            for c in row) + "</tr>")
    out.append("</tbody></table>")
    return "".join(out)


def th(value):
    return "\x00" + str(value)


def svg_img(svg, width):
    data = base64.b64encode(svg.encode()).decode()
    return f'<img src="data:image/svg+xml;base64,{data}" style="width:{width}px">'


def page(*blocks):
    return "".join(blocks)


def pre(code):
    return f"<pre>{esc(code)}</pre>"


def ceil_div(a, b):
    return -(-a // b)


def bits_for(n):
    i = 0
    while 2 ** i < n:
        i += 1
    return i


def fmt(n):
    if isinstance(n, Fraction):
        if n.denominator == 1:
            n = int(n)
        else:
            return f"{float(n):.2f}".replace(".", ",")
    if isinstance(n, float):
        return f"{n:.2f}".replace(".", ",")
    return f"{n:,}".replace(",", " ")


def save(path, spec):
    json.dump(spec, open(path, "w"), ensure_ascii=False, indent=1)


def run_code(code):
    import io
    import contextlib
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(code, {})
    return buf.getvalue().strip()

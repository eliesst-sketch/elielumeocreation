#!/usr/bin/env python3
"""Inline CSS + JS into standalone copies (index.standalone.html / app.standalone.html)."""
import re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent

def inline(html_name, out_name):
    src = (ROOT / html_name).read_text(encoding="utf-8")

    def css(m):
        path = ROOT / m.group(1)
        return "<style>\n" + path.read_text(encoding="utf-8") + "\n</style>"

    def js(m):
        path = ROOT / m.group(1)
        return "<script>\n" + path.read_text(encoding="utf-8") + "\n</script>"

    src = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, src)
    src = re.sub(r'<script src="([^"]+)"></script>', js, src)
    src = src.replace('href="index.html', 'href="index.standalone.html')
    src = src.replace('href="app.html', 'href="app.standalone.html')
    src = src.replace('href="checkout.html', 'href="checkout.standalone.html')
    src = src.replace('href="admin.html', 'href="admin.standalone.html')
    src = src.replace('href="login.html', 'href="login.standalone.html')
    src = src.replace("'index.html#tarifs'", "'index.standalone.html#tarifs'")
    (ROOT / out_name).write_text(src, encoding="utf-8")
    print(f"  {out_name}  {len(src)/1024:.1f} kB")

if __name__ == "__main__":
    print("Build standalone:")
    inline("index.html", "index.standalone.html")
    inline("app.html", "app.standalone.html")
    inline("checkout.html", "checkout.standalone.html")
    inline("admin.html", "admin.standalone.html")
    inline("login.html", "login.standalone.html")

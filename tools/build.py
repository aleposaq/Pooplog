#!/usr/bin/env python3
"""Joins src/ into one page. `build.py` writes dist/ for testing; `build.py --release` also updates index.html at the root."""
import pathlib, shutil, subprocess, sys, tempfile
R = pathlib.Path(__file__).resolve().parent.parent
CSS = "base art today log history insights wrapped settings".split()
JS = "core feedback art store log today install history insights wrapped settings boot".split()
TABS = "today history insights wrap-tab".split()
AFTER = "tabbar log settings wrap".split()
STATIC = [p for p in R.iterdir() if p.suffix in {".png", ".woff2", ".webmanifest", ".js", ".svg", ".txt"}]
read = lambda d, n, e: (R / "src" / d / f"{n}.{e}").read_text().rstrip() + "\n"
js = "{\n" + "".join(f"/* {n} */\n" + read("js", n, "js") for n in JS) + "}\n"
with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as t: t.write(js)
if subprocess.run(["node", "--check", t.name]).returncode: sys.exit("The joined script does not parse")
page = (read("html", "head", "html") + "<style>\n" + "".join(read("css", n, "css") for n in CSS) + "</style>\n</head><body>\n<main>\n"
  + "".join(read("html", n, "html") for n in TABS) + "</main>\n" + "".join(read("html", n, "html") for n in AFTER) + "<script>\n" + js + "</script>\n</body></html>\n")
D = R / "dist"; shutil.rmtree(D, ignore_errors=True); D.mkdir()
for p in STATIC: shutil.copy(p, D)
(D / "index.html").write_text(page)
if "--release" in sys.argv: (R / "index.html").write_text(page)
print(f"built dist/ ({len(page)//1024} KB page)")

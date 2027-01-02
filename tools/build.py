#!/usr/bin/env python3
"""Joins src/ into one page. `build.py` writes dist/ for testing; `build.py --release` also updates index.html and sw.js at the root."""
import hashlib, json, pathlib, re, shutil, subprocess, sys, tempfile
VERSION = "2.0"  # shown in Settings; raise it for a release people would notice
R = pathlib.Path(__file__).resolve().parent.parent
CSS = "base art today log history insights wrapped settings platform".split()
JS = "core feedback art store log today install history insights wrapped settings boot".split()
TABS = "today history insights wrap-tab".split()
AFTER = "tabbar log settings wrap".split()
STATIC = sorted(p for p in R.iterdir() if p.suffix in {".png", ".woff2", ".webmanifest", ".js", ".svg", ".txt"} and p.name != "sw.js")
LAUNCH = sorted((R / "launch").glob("*.png"))  # launch screens, from tools/launch.js
read = lambda d, n, e: (R / "src" / d / f"{n}.{e}").read_text("utf-8").rstrip() + "\n"
squeeze = lambda css: re.sub(r"\s*\n\s*", "\n", re.sub(r"/\*.*?\*/", "", css, flags=re.S))  # comments and indents only
def startup(p):
    w, h, x, dark = re.fullmatch(r"(\d+)x(\d+)x(\d)(-dark)?", p.stem).groups()
    return (f'<link rel="apple-touch-startup-image" href="launch/{p.name}" media="(device-width:{w}px) and (device-height:{h}px) and (-webkit-device-pixel-ratio:{x})'
      f' and (orientation:portrait) and (prefers-color-scheme:{"dark" if dark else "light"})">')
js = "{\n" + "".join(f"/* {n} */\n" + read("js", n, "js") for n in JS) + "}\n"
with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as t: t.write(js)
if subprocess.run(["node", "--check", t.name]).returncode: sys.exit("The joined script does not parse")
page = (read("html", "head", "html") + "".join(startup(p) + "\n" for p in LAUNCH) + "<style>\n" + squeeze("".join(read("css", n, "css") for n in CSS)) + "</style>\n</head><body>\n<main>\n"
  + "".join(read("html", n, "html") for n in TABS) + "</main>\n" + "".join(read("html", n, "html") for n in AFTER) + "<script>\n" + js + "</script>\n</body></html>\n")
worker = (R / "src/sw.js").read_text("utf-8")
sha = lambda b: hashlib.sha256(b).hexdigest()
# The build id is a fingerprint of everything that ships, so the same files always give the same id and any change gives a new one
build = sha("".join([page, worker, VERSION] + [p.name + sha(p.read_bytes()) for p in STATIC]).encode())[:8]
page = page.replace("%VERSION%", VERSION).replace("%BUILD%", build)
files = {"./": sha(page.encode())} | {p.name: sha(p.read_bytes()) for p in STATIC if p.suffix != ".txt"}
worker = worker.replace("%BUILD%", build).replace("/*%FILES%*/ {}", json.dumps(files, indent=1))
D = R / "dist"; shutil.rmtree(D, ignore_errors=True); (D / "launch").mkdir(parents=True)
for p in STATIC: shutil.copy(p, D)
for p in LAUNCH: shutil.copy(p, D / "launch")
for d in [D] + [R] * ("--release" in sys.argv):
    (d / "index.html").write_bytes(page.encode())
    (d / "sw.js").write_bytes(worker.encode())
print(f"built dist/ ({len(page.encode())//1024} KB page, build {build})")

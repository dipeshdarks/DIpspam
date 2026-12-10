import pathlib
import re

root = pathlib.Path(__file__).resolve().parent.parent / "public"
pages = {p.name: p for p in root.glob("*.html")}
js_files = list((root / "js").glob("*.js"))

problems = []
for jp in js_files:
    src = jp.read_text(encoding="utf-8")
    ids = set(re.findall(r'\$\("([^"]+)"\)', src)) | set(
        re.findall(r'getElementById\("([^"]+)"\)', src)
    )
    used_in = [name for name, p in pages.items() if jp.name in p.read_text(encoding="utf-8")]
    for name in used_in:
        html = pages[name].read_text(encoding="utf-8")
        html_ids = set(re.findall(r'id="([^"]+)"', html))
        missing = ids - html_ids
        if missing:
            problems.append(f"{jp.name} -> {name}: missing ids {sorted(missing)}")

api_routes = {
    "/api/health", "/api/info", "/api/predict",
    "/api/batch-predict", "/api/metrics", "/sitemap.xml", "/robots.txt",
}
for name, p in pages.items():
    html = p.read_text(encoding="utf-8")
    refs = set(re.findall(r'(?:href|src)="(/[^"#?]*)', html))
    for r in refs:
        if r in api_routes:
            continue
        target = root / r.lstrip("/")
        if r == "/":
            target = root / "index.html"
        if not target.exists():
            problems.append(f"{name}: broken local ref {r}")

# every page must reference an existing nav target for model/docs
for name, p in pages.items():
    html = p.read_text(encoding="utf-8")
    for needle in ("/model.html", "/docs.html"):
        if needle in html and not (root / needle.lstrip("/")).exists():
            problems.append(f"{name}: nav target missing {needle}")

print("\n".join(problems) if problems else "ALL CHECKS PASS")

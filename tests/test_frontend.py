"""Static site consistency: element IDs, links, sitemap/robots, config files.

These catch the class of bugs that shipped before: nav links to pages that
404, JS getElementById targets missing from the HTML, sitemap entries for
files that do not exist.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
API_ROUTES = {
    "/api/health", "/api/info", "/api/predict",
    "/api/batch-predict", "/api/metrics", "/sitemap.xml", "/robots.txt",
}
PAGES = sorted(p.name for p in PUBLIC.glob("*.html"))


def _read(name: str) -> str:
    return (PUBLIC / name).read_text(encoding="utf-8")


def test_expected_pages_exist():
    assert PAGES == [
        "analysis.html", "docs.html", "history.html",
        "index.html", "ml.html", "model.html",
    ]


def test_js_element_ids_exist_in_pages():
    problems = []
    for jp in sorted((PUBLIC / "js").glob("*.js")):
        src = jp.read_text(encoding="utf-8")
        ids = set(re.findall(r'\$\("([^"]+)"\)', src)) | set(
            re.findall(r'getElementById\("([^"]+)"\)', src)
        )
        for page in PAGES:
            if jp.name in _read(page):
                html_ids = set(re.findall(r'id="([^"]+)"', _read(page)))
                missing = ids - html_ids
                if missing:
                    problems.append(f"{jp.name} -> {page}: {sorted(missing)}")
    assert not problems, "\n".join(problems)


def test_local_links_resolve():
    problems = []
    for page in PAGES:
        refs = set(re.findall(r'(?:href|src)="(/[^"#?]*)', _read(page)))
        for ref in refs:
            if ref in API_ROUTES:
                continue
            target = PUBLIC / ref.lstrip("/")
            if ref == "/":
                target = PUBLIC / "index.html"
            if not target.exists():
                problems.append(f"{page}: broken ref {ref}")
    assert not problems, "\n".join(problems)


def test_nav_links_to_model_and_docs_on_every_page():
    for page in PAGES:
        html = _read(page)
        assert 'href="/model.html"' in html, page
        assert 'href="/docs.html"' in html, page


def test_sitemap_matches_files():
    xml = _read("sitemap.xml")
    locs = re.findall(r"<loc>([^<]+)</loc>", xml)
    for loc in locs:
        path = loc.replace("https://dipspam.vercel.app", "")
        target = PUBLIC / ("index.html" if path == "/" else path.lstrip("/"))
        assert target.exists(), f"sitemap entry missing file: {loc}"
    # every page is listed (the dashboard lives at the root URL)
    assert len(locs) == len(PAGES)
    for page in PAGES:
        if page == "index.html":
            assert any(loc.rstrip("/").endswith("dipspam.vercel.app") for loc in locs)
        else:
            assert any(loc.endswith(page) for loc in locs), page


def test_robots_txt_consistent():
    robots = _read("robots.txt")
    assert "Sitemap: https://dipspam.vercel.app/sitemap.xml" in robots
    for match in re.findall(r"Disallow: (\S+)", robots):
        if match.startswith("/api/"):
            continue  # API route, not a static file
        target = PUBLIC / match.lstrip("/")
        assert target.exists(), f"robots disallows missing file: {match}"
    # feed.xml no longer exists and must not be advertised anywhere
    for page in PAGES:
        assert "/feed.xml" not in _read(page)


def test_dashboard_safety_details():
    html = _read("index.html")
    btn = re.search(r'<button[^>]*id="classify-btn"[^>]*>', html)
    assert btn and "disabled" in btn.group(0), "classify button must start disabled"
    banner = re.search(r'<div[^>]*id="error-banner"[^>]*>', html)
    assert banner and 'role="alert"' in banner.group(0)


def test_js_has_model_ready_guard():
    src = _read("js/classifier.js")
    assert "modelReady" in src
    assert "els.classifyBtn.disabled = !modelReady" in src
    assert "markActiveNav(\"home\")" in src
    # initCommon would double-fetch /api/health on the dashboard.
    assert 'initCommon("home")' not in src


def test_vercel_json_single_function_and_headers():
    cfg = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
    assert cfg["functions"]["api/index.py"]["maxDuration"] == 30
    headers = cfg["headers"]
    security = {
        h["key"] for rule in headers for h in rule["headers"]
    }
    assert {"X-Content-Type-Options", "X-Frame-Options",
            "Referrer-Policy", "Content-Security-Policy"} <= security
    csp = next(
        h["value"] for rule in headers for h in rule["headers"]
        if h["key"] == "Content-Security-Policy"
    )
    assert "unsafe-eval" not in csp
    assert "connect-src 'self'" in csp


def test_no_absolute_paths_in_static_html():
    for page in PAGES:
        html = _read(page)
        assert "C:\\\\" not in html and "/var/task" not in html, page

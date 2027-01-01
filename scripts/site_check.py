#!/usr/bin/env python3
"""Dependency-free checks for the CICAN DIGITAL STUDIO static site."""
from html.parser import HTMLParser
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
errors = []
checked_links = 0

class AuditParser(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.ids = set()
        self.links = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag in {"a", "link", "script", "img"}:
            key = "href" if tag in {"a", "link"} else "src"
            value = attrs.get(key)
            if value:
                self.links.append((tag, value))

html_files = sorted(ROOT.rglob("*.html"))
if not html_files:
    errors.append("No HTML files found.")

parsers = {}
for path in html_files:
    parser = AuditParser(path)
    try:
        parser.feed(path.read_text(encoding="utf-8"))
        parser.close()
        parsers[path] = parser
    except Exception as exc:
        errors.append(f"{path.relative_to(ROOT)}: HTML parse failed: {exc}")

for path, parser in parsers.items():
    for tag, raw in parser.links:
        if raw.startswith(("https://", "http://", "mailto:", "tel:", "data:", "javascript:")):
            continue
        if raw.startswith("#"):
            if raw[1:] and raw[1:] not in parser.ids:
                errors.append(f"{path.relative_to(ROOT)}: missing anchor #{raw[1:]}")
            continue
        target_part, _, fragment = raw.partition("#")
        target = (path.parent / target_part).resolve() if target_part else path
        try:
            target.relative_to(ROOT.resolve())
        except ValueError:
            errors.append(f"{path.relative_to(ROOT)}: link escapes repository: {raw}")
            continue
        if not target.exists():
            errors.append(f"{path.relative_to(ROOT)}: missing local target: {raw}")
        elif fragment and target.suffix == ".html":
            target_parser = parsers.get(target)
            if target_parser and fragment not in target_parser.ids:
                errors.append(f"{path.relative_to(ROOT)}: target {raw} has no #{fragment}")
        checked_links += 1

homepage = (ROOT / "index.html").read_text(encoding="utf-8")
product = (ROOT / "products/small-business-clarity-kit/product.html").read_text(encoding="utf-8")
if "hello@cican.digital" in homepage:
    errors.append("Homepage contains unverified placeholder email.")
if "PREVIEW ONLY" not in product or "NOT AVAILABLE FOR PURCHASE" not in product:
    errors.append("Product preview must remain explicitly unavailable for purchase.")
if "The Small Business Clarity Kit" not in product:
    errors.append("Product preview title missing.")
if len([p for p in parsers if p.name == "index.html"]) < 1:
    errors.append("Homepage not parsed.")

if errors:
    print("SITE CHECK FAILED")
    for error in errors:
        print(f"- {error}")
    sys.exit(1)

print(f"SITE CHECK PASSED: {len(html_files)} HTML files parsed; {checked_links} local links/assets checked.")

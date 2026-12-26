"""Check documentation without network access or provider credentials."""

from pathlib import Path
import re
import struct
from urllib.parse import unquote, urlparse
from xml.etree import ElementTree as ET

root = Path(__file__).resolve().parents[1]
assets = root / "docs/assets"
readme = (root / "README.md").read_text("utf-8")
assert readme.startswith("[![Arcanus")
assert re.findall(r"^# (.+)$", re.sub(r"```.*?```", "", readme, flags=re.S), re.M) == ["Arcanus"]
assert readme.splitlines()[2] == "# Arcanus"
assert readme.count("<details>") == readme.count("</details>")
assert readme.count("<summary>") == readme.count("<details>")
refs = set()
for doc in [*root.glob("*.md"), *(root / "docs").glob("*.md")]:
    body = doc.read_text("utf-8")
    assert not re.search(r"!\[\]\(", body)
    for tag in re.findall(r"<img\b[^>]*>", body):
        assert re.search(r'alt="[^"]+"', tag), tag
    for link in re.findall(r'\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"', body):
        url = urlparse(unquote(link[0] or link[1]))
        if url.scheme == "https":
            continue
        assert not url.scheme and not url.netloc
        dest = (doc.parent / url.path).resolve() if url.path else doc
        assert dest.is_relative_to(root) and dest.exists(), (doc.name, url)
        refs.add(dest)
        if url.fragment:
            headings = re.findall(r"^#+ (.+)$", dest.read_text("utf-8"), re.M)
            assert url.fragment in {
                re.sub(r"[^\w -]", "", text.lower()).replace(" ", "-")
                for text in headings
            }, url
for img in assets.rglob("*"):
    if img.is_dir():
        continue
    assert img in refs, img
    data = img.read_bytes()
    if img.suffix == ".png":
        assert data.startswith(b"\x89PNG\r\n\x1a\n")
        assert struct.unpack(">II", data[16:24]) == (1800, 675)
    elif img.suffix == ".webp":
        assert data.startswith(b"RIFF") and data[8:12] == b"WEBP"
        assert int.from_bytes(data[4:8], "little") == len(data) - 8
    else:
        assert img.suffix == ".svg"
for path in [*assets.rglob("*.svg"), root / "frontend/src/app/icon.svg"]:
    svg = ET.parse(path).getroot()
    assert svg.get("viewBox")
    ids = {node.get("id") for node in svg.iter()}
    for element in svg.iter():
        assert element.tag.split("}")[-1] not in {"script", "foreignObject"}
        for key, value in element.items():
            assert not key.lower().startswith("on")
            if key.endswith("href"):
                assert value.startswith("#") and value[1:] in ids
    if path.is_relative_to(assets):
        assert svg.findtext("{*}title")
    if path.parent.name == "badges":
        assert svg.get("height") == "28"
assert "prefers-reduced-motion" in (assets / "policy.svg").read_text("utf-8")
assert "@keyframes" not in (assets / "policy-static.svg").read_text("utf-8")
print(f"Checked {len(refs)} local destinations and all documentation assets.")

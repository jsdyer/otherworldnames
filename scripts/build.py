#!/usr/bin/env python3
"""Build a browser tool using Python's standard library; no network required."""
from datetime import datetime, timezone
import gzip
from html import escape
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def metadata(root=ROOT):
    tool = json.loads((root / "tool.json").read_text(encoding="utf-8"))
    required = {"id", "title", "description", "category", "tags", "icon", "url", "source", "hosting", "access"}
    if not isinstance(tool, dict) or not required <= set(tool) <= required | {"data_info"}:
        raise ValueError("tool.json has missing or unknown fields")
    if "data_info" in tool:
        info = tool["data_info"]
        if not isinstance(info, dict) or info.get("mode") != "snapshot" or not info.get("detail"):
            raise ValueError("Describe the planetary datasets as snapshots")
    for key in required - {"tags"}:
        if not isinstance(tool[key], str) or not tool[key].strip():
            raise ValueError(f"tool.json: {key} must be a nonempty string")
    if not SLUG.fullmatch(tool["id"]) or tool["url"] != f'/{tool["id"]}/' or tool["hosting"] != "project":
        raise ValueError("Use a lowercase tool ID, matching /id/ URL and project hosting")
    if not isinstance(tool["tags"], list) or not all(isinstance(t, str) and t.strip() for t in tool["tags"]):
        raise ValueError("tags must be an array of nonempty strings")
    if tool["access"] != "browser":
        raise ValueError("This starter produces an immediately usable browser tool; use access: browser")
    source = urlsplit(tool["source"])
    if source.scheme != "https" or not source.hostname or source.username is not None or any(c.isspace() for c in tool["source"]) or "\\" in tool["source"]:
        raise ValueError("source must be an HTTPS URL without credentials or whitespace")
    return tool


def build(root=ROOT):
    tool = metadata(root)
    output = root / "dist"
    if output.is_symlink():
        raise ValueError("dist must not be a symlink")
    web = root / "web"
    if web.is_symlink() or any(p.is_symlink() for p in web.rglob("*")):
        raise ValueError("web/ must not contain symlinks")
    with tempfile.TemporaryDirectory(prefix="coolcode-tool-") as temporary:
        stage = Path(temporary) / "site"
        shutil.copytree(web, stage)
        snapshot = stage / "data" / "gazetteer.json.gz"
        with gzip.open(snapshot, "rb") as src, snapshot.with_suffix("").open("wb") as out:
            shutil.copyfileobj(src, out)
        data = json.loads(snapshot.with_suffix("").read_text(encoding="utf-8"))
        date = data["retrieved"]
        bodies = {body: len(part["features"]) for body, part in data["bodies"].items()}
        status = {"retrieved": date, "features": sum(bodies.values()), "bodies": bodies}
        (stage / "data-status.json").write_text(json.dumps(status) + "\n", encoding="utf-8")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
            raise ValueError("Invalid snapshot retrieval date")
        (stage / "data-date.svg").write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="189" height="23" role="img" '
            f'aria-label="Data retrieved {date}"><title>Data retrieved {date}</title>'
            f'<rect width="189" height="23" rx="5" fill="#24363a"/>'
            f'<text x="94.5" y="15.5" fill="#e1f3e9" text-anchor="middle" '
            f'font-family="system-ui,sans-serif" font-size="12">Data retrieved · {date}</text></svg>',
            encoding="utf-8")
        snapshot.unlink()
        ephemeris = stage / "data/crater-light.json.gz"
        with gzip.open(ephemeris, "rb") as src:
            uncompressed = src.read()
        light = json.loads(uncompressed)
        evenings = sum(len(site["evenings"]) for site in light["sites"].values())
        light_status = {"retrieved": light["retrieved"][:10], "retrieved_at": light["retrieved"], "evenings": evenings,
                        "coverage_start": light["current"][0], "coverage_end": light["current"][1]}
        (stage / "crater-light-status.json").write_text(json.dumps(light_status) + "\n", encoding="utf-8")
        ephemeris.with_suffix("").write_bytes(uncompressed)
        ephemeris.unlink()
        index = stage / "index.html"
        page = index.read_text(encoding="utf-8")
        for token, key in {"TITLE": "title", "DESCRIPTION": "description", "TOOL_ID": "id", "SOURCE_URL": "source"}.items():
            placeholder = "{{" + token + "}}"
            if placeholder not in page:
                raise ValueError(f"Missing template placeholder: {placeholder}")
            page = page.replace(placeholder, escape(tool[key], quote=True))
        # A tiny inline subset lets the game open before the full atlas loads.
        ring_rows = [{k: f[k] for k in ("id", "name", "km")}
                     for f in data["bodies"]["Mars"]["features"]
                     if f["code"] == "AA" and f["group"] == "Canada" and f["origin"].startswith("Town in ")]
        ring_data = json.dumps({"date": date, "rows": ring_rows}, separators=(",", ":")).replace("<", r"\u003c")
        page = page.replace("{{RING_DATA}}", ring_data)
        page = page.replace("{{BUILD_DATE}}", datetime.now(timezone.utc).date().isoformat())
        if re.search(r"\{\{[A-Z_]+\}\}", page):
            raise ValueError("Unresolved template placeholder in web/index.html")
        index.write_text(page, encoding="utf-8")
        (stage / ".nojekyll").touch()
        if output.exists():
            shutil.rmtree(output)
        shutil.copytree(stage, output)
    print(f'Built dist/ for {tool["id"]}')


if __name__ == "__main__":
    try:
        build()
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Build failed: {exc}")

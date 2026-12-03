"""
Stáhne PDF jízdní řády z schedules.json, vytáhne zastávky + časy
a uloží data/timetables.json (+ docs/data/).

Volitelně dopočítá souřadnice zastávek z PID GTFS (stops.txt).
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote

import requests
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
DOCS_DATA = ROOT / "docs" / "data"
GTFS_URL = "https://data.pid.cz/PID_GTFS.zip"
CACHE_DIR = DATA_DIR / "_pdf_cache"

SKIP_NAME = re.compile(
    r"^(Dopravní|Typ vozu|Linka|Pořadí|Provozovna|Vytištěno|List|Poznámky|"
    r"Výjezd|Zatažení|č\.|Platí|Pracovní|Soboty|Neděle|Sobota)",
    re.IGNORECASE,
)
STRIP_BLOCKS = re.compile(
    r"(?:Výjezd|Zatažení)\s*:[^\n]*",
    re.IGNORECASE,
)
STOP_RE = re.compile(
    r"(?<![\w.])"
    r"([A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]"
    r"[A-Za-zÁáČčĎďÉéĚěÍíŇňÓóŘřŠšŤťÚúŮůÝýŽž0-9 .()/\-]{0,50}?)"
    r"\s*(?:\d+/\d+\s*)?[;:]\s*"
    r"(?=(\d{1,2}:\d{2}|--))",
)
TIME_RE = re.compile(r"\b(\d{1,2}):(\d{2})\b")
META_LINE_ORDER = re.compile(
    r"Linka:\s*Pořadí:.*?(\d+)\s+(\d+)",
    re.IGNORECASE | re.DOTALL,
)


def load_schedules() -> dict[str, Any]:
    path = DATA_DIR / "schedules.json"
    if not path.exists():
        path = DOCS_DATA / "schedules.json"
    if not path.exists():
        raise FileNotFoundError("Chybí schedules.json — nejdřív spusť scrape_dpp.py")
    return json.loads(path.read_text(encoding="utf-8"))


def unique_pdfs(schedules: dict[str, Any]) -> list[dict[str, Any]]:
    """Jeden záznam na PDF + odvozené meta z entries."""
    by_pdf: dict[str, dict[str, Any]] = {}
    for e in schedules.get("entries", []):
        pdf = e.get("schedule_pdf")
        if not pdf:
            continue
        cur = by_pdf.get(pdf)
        if not cur:
            by_pdf[pdf] = {
                "schedule_pdf": pdf,
                "line": e.get("line"),
                "order": e.get("order"),
                "vehicle": e.get("vehicle"),
                "vehicle_type": e.get("vehicle_type"),
                "dates": {e["date"]} if e.get("date") else set(),
            }
        else:
            if e.get("date"):
                cur["dates"].add(e["date"])
            if not cur.get("line") and e.get("line"):
                cur["line"] = e["line"]
                cur["order"] = e.get("order")
    out = []
    for item in by_pdf.values():
        item["dates"] = sorted(item["dates"])
        out.append(item)
    out.sort(key=lambda x: (x.get("line") or "", x.get("order") or "", x["schedule_pdf"]))
    return out


def pdf_cache_path(url: str) -> Path:
    name = unquote(url.rsplit("/", 1)[-1])
    safe = re.sub(r"[^\w.\-]+", "_", name)[:120]
    return CACHE_DIR / safe


def download_pdf(url: str, force: bool = False) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = pdf_cache_path(url)
    if path.exists() and path.stat().st_size > 0 and not force:
        return path
    resp = requests.get(url, timeout=90)
    resp.raise_for_status()
    path.write_bytes(resp.content)
    return path


def normalize_time(h: str, m: str) -> str:
    return f"{int(h):02d}:{m}"


def service_minute(hhmm: str) -> int:
    """Minuty od ~4:00 (přes půlnoc dál)."""
    h, m = map(int, hhmm.split(":"))
    mins = h * 60 + m
    if h < 4:
        mins += 24 * 60
    return mins


def extract_text(path: Path) -> str:
    reader = PdfReader(str(path))
    parts = []
    for page in reader.pages:
        parts.append(page.extract_text() or "")
    text = "\n".join(parts).replace("\xa0", " ")
    text = STRIP_BLOCKS.sub(" ", text)
    text = re.sub(r"[ \t]+", " ", text)
    return text


def parse_pdf_text(text: str) -> dict[str, Any]:
    matches: list[tuple[int, int, str]] = []
    for m in STOP_RE.finditer(text):
        name = m.group(1).strip(" -")
        if len(name) < 2 or SKIP_NAME.match(name):
            continue
        # odřízni náhodné prefixy typu "List č. 1/2 Levského"
        name = re.sub(r"^.*\b(\d+/\d+)\s+", "", name).strip()
        if len(name) < 2 or SKIP_NAME.match(name):
            continue
        matches.append((m.start(), m.end(), name))

    by_stop: dict[str, list[str]] = defaultdict(list)
    for i, (_start, end, name) in enumerate(matches):
        end_pos = matches[i + 1][0] if i + 1 < len(matches) else len(text)
        chunk = text[end:end_pos]
        for h, mi in TIME_RE.findall(chunk):
            by_stop[name].append(normalize_time(h, mi))

    stops = []
    for name, times in by_stop.items():
        # zachovej pořadí, bez duplikátů
        seen: set[str] = set()
        uniq: list[str] = []
        for t in times:
            if t not in seen:
                seen.add(t)
                uniq.append(t)
        uniq.sort(key=service_minute)
        if not uniq:
            continue
        stops.append({"name": name, "times": uniq})

    stops.sort(key=lambda s: s["name"])
    meta: dict[str, Any] = {}
    m = META_LINE_ORDER.search(text)
    if m:
        meta["line_from_pdf"] = m.group(1)
        meta["order_from_pdf"] = m.group(2)
    return {"stops": stops, "meta": meta}


def norm_stop_key(name: str) -> str:
    n = name.lower().replace("\xa0", " ")
    n = n.replace("á", "a").replace("č", "c").replace("ď", "d")
    n = n.replace("é", "e").replace("ě", "e").replace("í", "i")
    n = n.replace("ň", "n").replace("ó", "o").replace("ř", "r")
    n = n.replace("š", "s").replace("ť", "t").replace("ú", "u")
    n = n.replace("ů", "u").replace("ý", "y").replace("ž", "z")
    n = re.sub(r"\(.*?\)", " ", n)
    n = n.replace("nam.", "namesti ").replace("nadr.", "nadrazi ")
    n = n.replace("voz.", "vozovna ")
    n = n.replace("div.", "divadlo ")
    n = re.sub(r"[^a-z0-9]+", " ", n)
    return re.sub(r"\s+", " ", n).strip()


def load_gtfs_stops() -> list[dict[str, Any]]:
    print(f"Stahuji GTFS stops: {GTFS_URL}")
    resp = requests.get(GTFS_URL, timeout=180)
    resp.raise_for_status()
    stops: list[dict[str, Any]] = []
    with zipfile.ZipFile(io.BytesIO(resp.content)) as zf:
        with zf.open("stops.txt") as raw:
            text = io.TextIOWrapper(raw, encoding="utf-8-sig", newline="")
            for row in csv.DictReader(text):
                name = (row.get("stop_name") or "").strip()
                if not name:
                    continue
                try:
                    lat = float(row["stop_lat"])
                    lon = float(row["stop_lon"])
                except (KeyError, ValueError, TypeError):
                    continue
                # Praha-ish bbox
                if not (49.9 <= lat <= 50.25 and 14.1 <= lon <= 14.9):
                    continue
                stops.append(
                    {
                        "name": name,
                        "key": norm_stop_key(name),
                        "lat": lat,
                        "lon": lon,
                    }
                )
    # index: key -> best (prefer platform cluster center via first)
    by_key: dict[str, dict[str, Any]] = {}
    for s in stops:
        cur = by_key.get(s["key"])
        if not cur:
            by_key[s["key"]] = s
    print(f"GTFS zastávek (Praha): {len(by_key)}")
    return list(by_key.values())


def attach_coords(stops: list[dict[str, Any]], gtfs: list[dict[str, Any]]) -> None:
    if not gtfs:
        return
    by_key = {s["key"]: s for s in gtfs}
    keys = list(by_key.keys())

    def best_match(name: str) -> dict[str, Any] | None:
        key = norm_stop_key(name)
        if key in by_key:
            return by_key[key]
        # prefix / contains
        candidates = [k for k in keys if key and (key in k or k in key)]
        if len(candidates) == 1:
            return by_key[candidates[0]]
        if candidates:
            candidates.sort(key=lambda k: abs(len(k) - len(key)))
            return by_key[candidates[0]]
        # first token
        token = key.split(" ", 1)[0] if key else ""
        if len(token) >= 4:
            c2 = [k for k in keys if k.startswith(token + " ") or k == token]
            if len(c2) == 1:
                return by_key[c2[0]]
        return None

    for stop in stops:
        hit = best_match(stop["name"])
        if hit:
            stop["lat"] = round(hit["lat"], 6)
            stop["lon"] = round(hit["lon"], 6)
            stop["gtfs_name"] = hit["name"]


def build_timetables(force_pdf: bool = False, skip_gtfs: bool = False) -> dict[str, Any]:
    schedules = load_schedules()
    pdfs = unique_pdfs(schedules)
    gtfs = [] if skip_gtfs else load_gtfs_stops()

    timetables: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    total_stops = 0
    total_times = 0
    matched_coords = 0

    for i, meta in enumerate(pdfs, 1):
        url = meta["schedule_pdf"]
        print(f"[{i}/{len(pdfs)}] {unquote(url.rsplit('/', 1)[-1])}")
        try:
            path = download_pdf(url, force=force_pdf)
            text = extract_text(path)
            parsed = parse_pdf_text(text)
            stops = parsed["stops"]
            attach_coords(stops, gtfs)
            total_stops += len(stops)
            total_times += sum(len(s["times"]) for s in stops)
            matched_coords += sum(1 for s in stops if "lat" in s)
            timetables.append(
                {
                    "schedule_pdf": url,
                    "line": meta.get("line"),
                    "order": meta.get("order"),
                    "vehicle": meta.get("vehicle"),
                    "vehicle_type": meta.get("vehicle_type"),
                    "dates": meta.get("dates") or [],
                    "stops": stops,
                }
            )
        except Exception as exc:  # noqa: BLE001 — chceme pokračovat dál
            print(f"  CHYBA: {exc}", file=sys.stderr)
            errors.append({"schedule_pdf": url, "error": str(exc)})

    return {
        "parsed_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "source": "DPP PDF jízdní řády (vánoční flotila)",
        "counts": {
            "pdfs": len(timetables),
            "pdf_errors": len(errors),
            "stops": total_stops,
            "times": total_times,
            "stops_with_coords": matched_coords,
        },
        "errors": errors,
        "timetables": timetables,
    }


def write_output(data: dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    DOCS_DATA.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, indent=2)
    for folder in (DATA_DIR, DOCS_DATA):
        path = folder / "timetables.json"
        path.write_text(text + "\n", encoding="utf-8")
        print(f"Uloženo {path}")

    # plochá CSV tabulka pro kontrolu
    rows: list[dict[str, Any]] = []
    for tt in data["timetables"]:
        for stop in tt["stops"]:
            rows.append(
                {
                    "line": tt.get("line") or "",
                    "order": tt.get("order") or "",
                    "vehicle": tt.get("vehicle") or "",
                    "stop": stop["name"],
                    "gtfs_name": stop.get("gtfs_name") or "",
                    "lat": stop.get("lat") or "",
                    "lon": stop.get("lon") or "",
                    "times": " ".join(stop["times"]),
                    "schedule_pdf": tt["schedule_pdf"],
                }
            )
    for folder in (DATA_DIR, DOCS_DATA):
        csv_path = folder / "timetables.csv"
        with csv_path.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(
                f,
                fieldnames=[
                    "line",
                    "order",
                    "vehicle",
                    "stop",
                    "gtfs_name",
                    "lat",
                    "lon",
                    "times",
                    "schedule_pdf",
                ],
            )
            w.writeheader()
            w.writerows(rows)
        print(f"Uloženo {csv_path} ({len(rows)} řádků)")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Parse Christmas schedule PDFs into a timetable table")
    parser.add_argument("--force-pdf", action="store_true", help="Znovu stáhnout PDF z cache")
    parser.add_argument("--skip-gtfs", action="store_true", help="Bez souřadnic ze stops.txt")
    args = parser.parse_args(argv)

    data = build_timetables(force_pdf=args.force_pdf, skip_gtfs=args.skip_gtfs)
    write_output(data)
    c = data["counts"]
    print(
        f"Hotovo: {c['pdfs']} PDF, {c['stops']} zastávek, "
        f"{c['times']} časů, {c['stops_with_coords']} se souřadnicemi, "
        f"{c['pdf_errors']} chyb."
    )
    return 0 if c["pdf_errors"] == 0 else 0  # neblokující


if __name__ == "__main__":
    raise SystemExit(main())

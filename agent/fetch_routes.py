"""
Stáhne PID GTFS a vytvoří GeoJSON tras pro linky z schedules.json.
Výstup: data/routes.geojson + docs/data/routes.geojson
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
DOCS_DATA = ROOT / "docs" / "data"
GTFS_URL = "https://data.pid.cz/PID_GTFS.zip"


def load_needed_lines() -> set[str]:
    path = DATA_DIR / "schedules.json"
    if not path.exists():
        path = DOCS_DATA / "schedules.json"
    if not path.exists():
        return set()
    data = json.loads(path.read_text(encoding="utf-8"))
    return {str(x) for x in data.get("lines", []) if x}


def read_csv_from_zip(zf: zipfile.ZipFile, name: str) -> list[dict[str, str]]:
    with zf.open(name) as raw:
        text = io.TextIOWrapper(raw, encoding="utf-8-sig", newline="")
        return list(csv.DictReader(text))


def pick_shape_for_route(
    route_id: str,
    trips: list[dict[str, str]],
    shapes: dict[str, list[tuple[float, float]]],
) -> list[tuple[float, float]] | None:
    """Vybere nejdelší shape pro danou route (typicky hlavní trasa)."""
    candidates: list[str] = []
    for t in trips:
        if t.get("route_id") != route_id:
            continue
        sid = t.get("shape_id")
        if sid:
            candidates.append(sid)
    if not candidates:
        return None
    # nejdelší polyline
    best = None
    best_len = -1
    for sid in set(candidates):
        pts = shapes.get(sid)
        if pts and len(pts) > best_len:
            best = pts
            best_len = len(pts)
    return best


def build_geojson(needed: set[str]) -> dict:
    print(f"Stahuji GTFS: {GTFS_URL}")
    resp = requests.get(GTFS_URL, timeout=180)
    resp.raise_for_status()

    with zipfile.ZipFile(io.BytesIO(resp.content)) as zf:
        routes = read_csv_from_zip(zf, "routes.txt")
        trips = read_csv_from_zip(zf, "trips.txt")
        shape_rows = read_csv_from_zip(zf, "shapes.txt")

    shapes: dict[str, list[tuple[float, float, int]]] = defaultdict(list)
    for row in shape_rows:
        sid = row["shape_id"]
        lat = float(row["shape_pt_lat"])
        lon = float(row["shape_pt_lon"])
        seq = int(float(row["shape_pt_sequence"]))
        shapes[sid].append((lat, lon, seq))

    shapes_sorted: dict[str, list[tuple[float, float]]] = {
        sid: [(lat, lon) for lat, lon, _ in sorted(pts, key=lambda p: p[2])]
        for sid, pts in shapes.items()
    }

    # route_short_name → route_id(s)
    by_short: dict[str, list[dict[str, str]]] = defaultdict(list)
    for r in routes:
        short = (r.get("route_short_name") or "").strip()
        if short in needed:
            by_short[short].append(r)

    features = []
    missing = []
    for line in sorted(needed, key=lambda x: (len(x), x)):
        route_rows = by_short.get(line, [])
        if not route_rows:
            missing.append(line)
            continue
        # preferujeme tram/bus/trolley – bereme první s nejlepším shape
        chosen_geom = None
        meta = None
        for r in route_rows:
            geom = pick_shape_for_route(r["route_id"], trips, shapes_sorted)
            if geom and (chosen_geom is None or len(geom) > len(chosen_geom)):
                chosen_geom = geom
                meta = r
        if not chosen_geom or not meta:
            missing.append(line)
            continue

        # GeoJSON: [lon, lat]
        coords = [[lon, lat] for lat, lon in chosen_geom]
        route_type = int(meta.get("route_type") or 3)
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "line": line,
                    "route_id": meta.get("route_id"),
                    "route_long_name": meta.get("route_long_name"),
                    "route_type": route_type,
                    "route_color": meta.get("route_color") or None,
                },
                "geometry": {"type": "LineString", "coordinates": coords},
            }
        )

    if missing:
        print(f"Bez geometrie (v GTFS nenalezeno): {', '.join(missing)}")

    return {
        "type": "FeatureCollection",
        "features": features,
        "properties": {
            "source": GTFS_URL,
            "lines_requested": sorted(needed),
            "lines_missing": missing,
        },
    }


def write_geojson(geojson: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    DOCS_DATA.mkdir(parents=True, exist_ok=True)
    text = json.dumps(geojson, ensure_ascii=False)
    for folder in (DATA_DIR, DOCS_DATA):
        (folder / "routes.geojson").write_text(text + "\n", encoding="utf-8")
        print(f"Uloženo {folder / 'routes.geojson'} ({len(geojson['features'])} linek)")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fetch PID route shapes for Christmas lines")
    parser.add_argument("--lines", nargs="*", help="Volitelně konkrétní linky")
    args = parser.parse_args(argv)

    needed = set(args.lines) if args.lines else load_needed_lines()
    if not needed:
        print("Žádné linky k načtení. Nejdřív spusť scrape_dpp.py.", file=sys.stderr)
        return 1

    geojson = build_geojson(needed)
    write_geojson(geojson)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""
Stáhne jízdní řády vánoční flotily z https://www.dpp.cz/vanoce
a uloží je do data/schedules.json + schedules.csv.

Nové dny se přidají jen pokud v tabulce ještě nejsou (pokud není --force).
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
DOCS_DATA = ROOT / "docs" / "data"
SOURCE_URL = "https://www.dpp.cz/vanoce"

MONTHS_CS = {
    "ledna": 1,
    "února": 2,
    "března": 3,
    "dubna": 4,
    "května": 5,
    "června": 6,
    "července": 7,
    "srpna": 8,
    "září": 9,
    "října": 10,
    "listopadu": 11,
    "prosince": 12,
}

WEEKDAY_CS = {
    0: "Pondělí",
    1: "Úterý",
    2: "Středa",
    3: "Čtvrtek",
    4: "Pátek",
    5: "Sobota",
    6: "Neděle",
}

DATE_RE = re.compile(
    r"(?:Pondělí|Úterý|Středa|Čtvrtek|Pátek|Sobota|Neděle)\s+"
    r"(\d{1,2})\.\s*(\w+)\s+(\d{4})",
    re.IGNORECASE,
)
LINE_ORDER_RE = re.compile(r"(\d+)\s*/\s*(\d+)")
EV_RE = re.compile(r"ev\.\s*č\.\s*([^)]+)", re.IGNORECASE)


def season_bounds(today: date | None = None) -> tuple[date, date]:
    """Sezóna vánoční flotily: konec listopadu → začátek ledna."""
    today = today or date.today()
    year = today.year if today.month >= 11 else today.year - 1
    return date(year, 11, 28), date(year + 1, 1, 6)


def parse_concrete_date(text: str) -> date | None:
    m = DATE_RE.search(text.replace("\xa0", " "))
    if not m:
        return None
    day = int(m.group(1))
    month_name = m.group(2).lower()
    year = int(m.group(3))
    month = MONTHS_CS.get(month_name)
    if not month:
        return None
    return date(year, month, day)


def classify_vehicle(name: str) -> str:
    n = name.lower()
    if "autobus" in n or "sor" in n:
        return "bus"
    if "trolej" in n:
        return "trolleybus"
    if "mazací" in n or "mazack" in n:
        return "lubricator"
    return "tram"


def expand_recurring(
    label: str,
    start: date,
    end: date,
) -> list[date]:
    """Rozvine 'Pracovní dny', 'Soboty a neděle', 'Pondělí, středa a pátek'."""
    label_n = label.lower().replace("\xa0", " ")
    out: list[date] = []
    d = start
    while d <= end:
        wd = d.weekday()
        if "pracovní" in label_n and wd < 5:
            out.append(d)
        elif ("sobot" in label_n and "neděl" in label_n) and wd >= 5:
            out.append(d)
        elif "pondělí" in label_n and "středa" in label_n and "pátek" in label_n:
            if wd in (0, 2, 4):
                out.append(d)
        d += timedelta(days=1)
    return out


def scrape_page(html: str, base_url: str = SOURCE_URL) -> list[dict[str, Any]]:
    soup = BeautifulSoup(html, "lxml")
    start, end = season_bounds()
    rows: list[dict[str, Any]] = []

    for h3 in soup.find_all("h3"):
        vehicle_name = " ".join(h3.get_text(" ", strip=True).split())
        if not vehicle_name:
            continue
        # sekce jízdních řádů – přeskočit promo boxy
        if "vlastní jízdu" in vehicle_name.lower():
            continue

        ul = h3.find_next_sibling("ul")
        if ul is None:
            continue

        # ověř, že jsme v sekci jízdních řádů (odkazy na PDF flotily)
        links = ul.find_all("a", href=True)
        if not links:
            continue
        if not any("Vanocni_flotila" in a["href"] or a["href"].endswith(".pdf") for a in links):
            # historická 42 má i textové položky – bereme i bez PDF filtru, pokud je to známé vozidlo
            if not any(
                k in vehicle_name
                for k in ("Škoda", "T3", "Historická", "Tatra", "Autobus", "Trolej", "Mazací")
            ):
                continue

        ev_m = EV_RE.search(vehicle_name)
        ev_numbers = ev_m.group(1).strip() if ev_m else None
        vehicle_type = classify_vehicle(vehicle_name)

        for a in links:
            text = " ".join(a.get_text(" ", strip=True).split())
            href = urljoin(base_url, a["href"])
            line_m = LINE_ORDER_RE.search(text)
            line = line_m.group(1) if line_m else None
            order = line_m.group(2) if line_m else None

            concrete = parse_concrete_date(text)
            if concrete:
                dates = [concrete]
                pattern = None
            else:
                pattern = text.split("–")[0].strip() if "–" in text else text
                # mazací bez čísla linky
                if line is None and "–" in text:
                    # "Pracovní dny – 23/2" už by zachytil line_m; jinak jen pattern
                    pass
                dates = expand_recurring(pattern, start, end)
                if not dates:
                    # fallback: celý text jako pattern
                    dates = expand_recurring(text, start, end)

            for d in dates:
                rows.append(
                    {
                        "date": d.isoformat(),
                        "weekday": WEEKDAY_CS[d.weekday()],
                        "vehicle": vehicle_name,
                        "vehicle_type": vehicle_type,
                        "ev_numbers": ev_numbers,
                        "line": line,
                        "order": order,
                        "pattern": pattern,
                        "schedule_pdf": href,
                        "source": SOURCE_URL,
                    }
                )

    return rows


def row_key(row: dict[str, Any]) -> tuple:
    return (
        row["date"],
        row.get("vehicle") or "",
        row.get("line") or "",
        row.get("order") or "",
        row.get("schedule_pdf") or "",
    )


def load_existing(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8")).get("entries", [])


def merge_entries(
    existing: list[dict[str, Any]],
    scraped: list[dict[str, Any]],
    force: bool,
) -> tuple[list[dict[str, Any]], int]:
    """Přidá záznamy jen pro dny, které v datech ještě nejsou (nebo vše při force)."""
    if force:
        scraped_sorted = sorted(scraped, key=lambda r: (r["date"], r.get("line") or "", r.get("vehicle") or ""))
        return scraped_sorted, len(scraped_sorted)

    existing_dates = {r["date"] for r in existing}
    existing_keys = {row_key(r) for r in existing}
    added = 0
    merged = list(existing)

    for row in scraped:
        if row["date"] in existing_dates:
            continue
        k = row_key(row)
        if k in existing_keys:
            continue
        merged.append(row)
        existing_keys.add(k)
        added += 1

    merged.sort(key=lambda r: (r["date"], r.get("line") or "", r.get("vehicle") or ""))
    return merged, added


def write_outputs(entries: list[dict[str, Any]], scraped_at: str) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    DOCS_DATA.mkdir(parents=True, exist_ok=True)

    lines = sorted({e["line"] for e in entries if e.get("line")})
    dates = sorted({e["date"] for e in entries})
    vehicles = sorted({e["vehicle"] for e in entries})

    payload = {
        "source": SOURCE_URL,
        "scraped_at": scraped_at,
        "season": {
            "start": dates[0] if dates else None,
            "end": dates[-1] if dates else None,
        },
        "counts": {
            "entries": len(entries),
            "days": len(dates),
            "lines": len(lines),
            "vehicles": len(vehicles),
        },
        "lines": lines,
        "dates": dates,
        "vehicles": vehicles,
        "entries": entries,
    }

    for folder in (DATA_DIR, DOCS_DATA):
        json_path = folder / "schedules.json"
        json_path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

        csv_path = folder / "schedules.csv"
        fields = [
            "date",
            "weekday",
            "line",
            "order",
            "vehicle",
            "vehicle_type",
            "ev_numbers",
            "pattern",
            "schedule_pdf",
        ]
        with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
            writer.writeheader()
            for e in entries:
                writer.writerow(e)


def fetch_html() -> str:
    headers = {
        "User-Agent": "VanocniMHDBot/1.0 (+https://github.com/; educational; contact via repo)",
        "Accept-Language": "cs,en;q=0.8",
    }
    resp = requests.get(SOURCE_URL, headers=headers, timeout=60)
    resp.raise_for_status()
    resp.encoding = resp.apparent_encoding or "utf-8"
    return resp.text


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Scrape DPP vánoční flotilu")
    parser.add_argument(
        "--force",
        action="store_true",
        help="Přepsat všechna data (i dny, které už v tabulce jsou)",
    )
    parser.add_argument(
        "--html",
        type=Path,
        help="Volitelně načíst HTML ze souboru (offline test)",
    )
    args = parser.parse_args(argv)

    html = args.html.read_text(encoding="utf-8") if args.html else fetch_html()
    scraped = scrape_page(html)
    if not scraped:
        print("Žádná data se nepodařilo vytěžit.", file=sys.stderr)
        return 1

    existing_path = DATA_DIR / "schedules.json"
    existing = load_existing(existing_path)
    merged, added = merge_entries(existing, scraped, force=args.force)

    scraped_at = datetime.now().astimezone().isoformat(timespec="seconds")
    write_outputs(merged, scraped_at)

    print(f"Staženo záznamů: {len(scraped)}")
    print(f"V tabulce celkem: {len(merged)}")
    if args.force:
        print("Režim --force: data přepsána.")
    else:
        print(f"Nově přidaných (dny, které ještě nebyly): {added}")
    print(f"Uloženo do {DATA_DIR / 'schedules.json'} a {DOCS_DATA / 'schedules.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

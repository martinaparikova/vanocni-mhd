"""Orchestruje scrapování jízdních řádů a aktualizaci tras pro mapu."""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

AGENT = Path(__file__).resolve().parent


def run(script: str, extra: list[str] | None = None) -> None:
    cmd = [sys.executable, str(AGENT / script), *(extra or [])]
    print("+", " ".join(cmd))
    subprocess.run(cmd, check=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--skip-routes", action="store_true")
    parser.add_argument("--skip-timetables", action="store_true")
    args = parser.parse_args()

    scrape_args = ["--force"] if args.force else []
    run("scrape_dpp.py", scrape_args)

    if not args.skip_routes:
        run("fetch_routes.py")

    if not args.skip_timetables:
        pdf_args = ["--force-pdf"] if args.force else []
        run("parse_pdf_timetables.py", pdf_args)

    print("Hotovo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

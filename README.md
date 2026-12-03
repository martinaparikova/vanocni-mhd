# Vánoční MHD Praha

Neoficiální přehled vánoční flotily DPP: filtr podle linky, denní jízdní řády a mapa tras.

Zdroj dat: [dpp.cz/vanoce](https://www.dpp.cz/vanoce) · trasy: [PID GTFS](https://pid.cz/o-systemu/opendata/)

## Co umí web

- **Filtr linky** – např. `17`, `195` → uvidíš, jestli a kdy tam je vánoční vůz
- **Výběr dne** – přehled vozů + odkaz na oficiální PDF jízdní řád
- **Mapa** – trasy linek pro zvolený den (geometrie z PID GTFS)
- **Kolem tebe** – místo + den + čas → vánoční vozy poblíž + odjezdy ze zastávky (časy z PDF jízdních řádů)

## Struktura

```
agent/           # scraper + GTFS trasy + parser PDF časů
data/            # schedules, routes.geojson, timetables.json/.csv
docs/            # web pro GitHub Pages
```

## Lokální běh

```bash
pip install -r requirements.txt
python agent/update_data.py --force
```

Jen jízdní řády (bez mapových tras a PDF časů):

```bash
python agent/scrape_dpp.py
```

Jen časy z PDF:

```bash
python agent/parse_pdf_timetables.py
```

Statický web (z kořene `docs/`):

```bash
cd docs
python -m http.server 8080
```

Otevři [http://localhost:8080](http://localhost:8080).

### Chování agenta

- Stáhne stránku DPP a uloží záznamy do tabulky (`schedules.json` + `schedules.csv`)
- **Bez `--force`** přidá jen dny, které v datech ještě nejsou
- S `--force` přepíše celou tabulku aktuálním stavem webu DPP
- Opakující se provoz („Pracovní dny“, „Soboty a neděle“… ) se rozvine na konkrétní data sezóny

## GitHub Pages

1. Pushni repo na GitHub
2. **Settings → Pages → Source:** GitHub Actions
3. Workflow `.github/workflows/update-data.yml` denně scrapuje data a nasadí `docs/`

## Poznámka

Provoz se může změnit; vždy platí informace DPP. Trasy na mapě jsou orientační (běžná geometrie linky, ne konkrétní pořadí).

# Cumbuco Crew · December 2026

Trip site for Jen, Rob and Ted's visit to Cumbuco (Dec 15–20, 2026): airport arrival, Uber Black, live daily wind, dinners, emergency help, the property manager and fun facts.

Static HTML/CSS/JS. No build step. Hosted on GitHub Pages like Rory's Metro and Tom's Wine Cellar.

## Files
- `index.html` — all content. Edit text here.
- `app.js` — dates, map coordinates, Uber deep links, live forecast (Open-Meteo, knots) and the "today" highlighting. Preview any day with `?today=2026-12-18`.
- `styles.css` — ocean theme.
- `sw.js` — keeps a copy of the page on the phone for the airport (network first, cache fallback). Bump `CACHE` when shipping big changes.

## Test
```
cd tests && npm i leaflet@1.9.4 axe-core@4 && cd ..
python3 tests/run_tests.py
```
Mocks Open-Meteo, Leaflet and map tiles; checks content, links, forecast, offline fallback, phone layout and accessibility (axe). Screenshots land in `tests/out/`.

## Data
Forecast: Open-Meteo (CC BY 4.0). Maps: © OpenStreetMap contributors. Sources for every fact are listed in the page footer.

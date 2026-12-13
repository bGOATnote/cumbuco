"""End-to-end checks for the Cumbuco site.

Run:  python3 tests/run_tests.py
Serves the site on localhost, mocks Open-Meteo, the Leaflet CDN and map tiles,
then checks content, links, forecast rendering, offline fallback, layout and accessibility.
Screenshots go to tests/out/.
"""
import json, math, os, re, sys, threading, functools, http.server, socketserver

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'out'); os.makedirs(OUT, exist_ok=True)
NM = os.path.join(ROOT, 'tests', 'node_modules')
DAYS = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21']

def weather_fixture():
    times, spd, gst, dr = [], [], [], []
    for di, d in enumerate(DAYS):
        for h in range(24):
            times.append(f'{d}T{h:02d}:00')
            base = 9 + 13 * max(0, math.sin(math.pi * (h - 7) / 12)) + (di % 3) * 2 - (6 if di == 5 else 0)
            spd.append(round(max(3, base), 1)); gst.append(round(max(5, base + 6), 1)); dr.append(110 + di * 4)
    daily = {
        'time': DAYS,
        'wind_speed_10m_max': [max(spd[i*24:(i+1)*24]) for i in range(7)],
        'wind_gusts_10m_max': [max(gst[i*24:(i+1)*24]) for i in range(7)],
        'wind_direction_10m_dominant': [110 + i * 4 for i in range(7)],
        'sunrise': [f'{d}T05:1{i % 3}' for i, d in enumerate(DAYS)],
        'sunset': [f'{d}T17:3{i % 3}' for i, d in enumerate(DAYS)],
        'temperature_2m_max': [30.4, 30.1, 29.8, 30.6, 31.0, 30.2, 29.9],
        'precipitation_probability_max': [5, 10, 0, 15, 5, 20, 10],
        'uv_index_max': [11.2, 11.5, 10.9, 11.8, 12.1, 11.0, 11.3],
    }
    return {'latitude': -3.63, 'longitude': -38.72, 'timezone': 'America/Fortaleza',
            'hourly': {'time': times, 'wind_speed_10m': spd, 'wind_gusts_10m': gst, 'wind_direction_10m': dr},
            'daily': daily}

def marine_fixture():
    times = [f'{d}T{h:02d}:00' for d in DAYS for h in range(24)]
    return {'hourly': {'time': times, 'sea_surface_temperature': [27.6] * len(times)},
            'daily': {'time': DAYS, 'wave_height_max': [1.2, 1.3, 1.1, 1.4, 1.2, 1.0, 1.1]}}

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f'http://127.0.0.1:{httpd.server_address[1]}/'

PNG_1x1 = bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000'
                        '1f15c4890000000d49444154789c63f8ffff3f0005fe02fea7d6a4a90000000049454e44ae426082')

failures = []
def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg)
    if not cond: failures.append(msg)

def wire(page, api_ok=True):
    def leaflet(route):
        u = route.request.url
        path = os.path.join(NM, 'leaflet', 'dist', 'leaflet.css' if u.endswith('.css') else 'leaflet.js')
        route.fulfill(path=path)
    page.route('**/cdn.jsdelivr.net/npm/leaflet@1.9.4/**', leaflet)
    page.route('**/tile.openstreetmap.org/**', lambda r: r.fulfill(body=PNG_1x1, content_type='image/png'))
    page.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    page.route('**/fonts.gstatic.com/**', lambda r: r.abort())
    if api_ok:
        page.route('**/api.open-meteo.com/**', lambda r: r.fulfill(json=weather_fixture(), headers={'access-control-allow-origin': '*'}))
        page.route('**/marine-api.open-meteo.com/**', lambda r: r.fulfill(json=marine_fixture(), headers={'access-control-allow-origin': '*'}))
    else:
        page.route('**/api.open-meteo.com/**', lambda r: r.abort())
        page.route('**/marine-api.open-meteo.com/**', lambda r: r.abort())

def main():
    httpd, base = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()

        # ---------- phone, mid-trip ----------
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                            permissions=['clipboard-read', 'clipboard-write'])
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        wire(page)
        captured = {}
        page.on('request', lambda r: captured.setdefault('api', r.url) if 'api.open-meteo.com' in r.url else None)
        page.goto(base + '?today=2026-12-18', wait_until='networkidle')
        page.wait_for_selector('.day-card')

        check(not errors, f'no console/page errors ({errors[:3]})')
        check(page.locator('.day-card').count() == 7, '7 forecast days render')
        check('start_date=2026-12-15' in captured.get('api', '') and 'end_date=2026-12-21' in captured.get('api', '')
              and 'wind_speed_unit=kn' in captured.get('api', ''), 'forecast requests trip dates in knots')
        check(page.locator('.day-card.today[data-date="2026-12-18"]').count() == 1, 'today highlighted in forecast')
        check(page.locator('#timeline li.today[data-date="2026-12-18"]').count() == 1, 'today highlighted in timeline')
        check(page.locator('#timeline li.past').count() == 3, 'earlier days dimmed')
        check(page.locator('.card.today h3').first.inner_text() == 'Le Charme', 'Friday dinner card highlighted')
        check('Tonight: Le Charme' in page.locator('#status').inner_text(), 'status shows tonight’s dinner')
        check('Water' in page.locator('.day-card').first.inner_text(), 'water temp from marine data')
        check('5:10 am to 5:30 pm' in page.locator('#fact-sun').inner_text(), 'sun fact uses live sunrise')
        check(page.locator('.day-card').first.locator('.bar').count() == 13, '13 hourly bars, 6 am to 6 pm')

        addr = page.locator('#uber-address').inner_text()
        check(addr == 'R. Olinto Feitosa Costa, 32 - Praia de Cumbuco, Caucaia - CE, 61619-210, Brazil', 'Uber address matches the Uber receipt')
        uh = page.locator('#uber-home').get_attribute('href')
        ui = page.locator('#uber-ijf').get_attribute('href')
        check('dropoff[latitude]=-3.7344177' in ui and 'Bar%C3%A3o' in ui, 'Uber deep link to IJF')
        check(uh.startswith('https://m.uber.com/ul/?action=setPickup') and 'dropoff[latitude]=-3.6270522' in uh
              and 'Olinto' in uh and 'pickup[latitude]=-3.7787914' in uh, 'Uber deep link airport -> home')
        check('pickup=my_location' in ui, 'IJF link picks up where you are')
        page.mouse.wheel(0, 4000); page.wait_for_timeout(400)
        navtop = page.evaluate("document.querySelector('.nav').getBoundingClientRect().top")
        check(abs(navtop) < 2, f'nav stays pinned while scrolling (top {navtop})')
        help_r = page.evaluate("(() => { const r = document.querySelector('.nav-help').getBoundingClientRect(); return r.right <= window.innerWidth && r.left >= 0; })()")
        check(help_r, 'Help pill fully visible')
        page.mouse.wheel(0, -4000)
        for num in ['13363378532', '5585998555173', '5585992646580', '5585987505533', '5585981900055', '5585992527588', '5585999004024', '5585992439644', '5585987328318', '5585992147864']:
            check(page.locator(f'a[href="https://wa.me/{num}"]').count() >= 1, f'WhatsApp link {num}')
        for t in ['tel:192', 'tel:193', 'tel:190', 'tel:+558140420050', 'tel:+558134163050']:
            check(page.locator(f'a[href="{t}"]').count() == 1, f'dial link {t}')
        check(page.locator('a[data-maps]').count() >= 8 and all(
            (h or '').startswith('https://www.google.com/maps/search/?api=1&query=') for h in
            page.locator('a[data-maps]').evaluate_all('els => els.map(e => e.href)')), 'map links built')
        check(page.locator('a[href*="98555173"]').count() >= 2, 'Weidda reachable from Help and Home')
        check(page.locator('a[href^="https://www.instagram.com/"]').count() == 8, 'instagram links for all 8 places')

        page.click('#copy-address')
        page.wait_for_timeout(200)
        clip = page.evaluate('navigator.clipboard.readText()')
        check(clip == addr, 'copy button copies the Uber address')

        check(page.locator('#airport-map .leaflet-tile-pane').count() == 1, 'airport map renders')
        check(page.locator('#village-map .leaflet-tooltip').count() == 4 and page.locator('#village-map path.leaflet-interactive').count() == 8, 'village map: home, 3 dinners labeled, 4 more pins')

        overflow = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check(overflow <= 0, f'no horizontal scroll at 390px (overflow {overflow})')

        # accessibility
        page.add_script_tag(path=os.path.join(NM, 'axe-core', 'axe.min.js'))
        res = page.evaluate("""async () => { const r = await axe.run(document, {resultTypes:['violations']});
            return r.violations.map(v => ({id:v.id, impact:v.impact, n:v.nodes.length, t:v.nodes.slice(0,2).map(n=>n.target.join(' '))})); }""")
        serious = [v for v in res if v['impact'] in ('serious', 'critical')]
        check(not serious, f'axe: no serious/critical issues {serious}')
        if res: print('   axe minor:', res)

        page.screenshot(path=os.path.join(OUT, 'phone-full.png'), full_page=True)
        for sid in ['arrive', 'ride', 'wind', 'dinners', 'help']:
            page.locator('#' + sid).screenshot(path=os.path.join(OUT, f'phone-{sid}.png'))
        ctx.close()

        # ---------- small phone, before the trip ----------
        ctx = b.new_context(viewport={'width': 360, 'height': 740}, is_mobile=True, has_touch=True)
        page = ctx.new_page(); wire(page)
        page.goto(base + '?today=2026-12-13', wait_until='networkidle')
        page.wait_for_selector('.day-card')
        check('2 days to go' in page.locator('#status').inner_text(), 'countdown before arrival')
        check(page.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 0, 'no horizontal scroll at 360px')
        page.screenshot(path=os.path.join(OUT, 'phone360-top.png'))
        # offline: forecast is cached in localStorage from this visit
        page.unroute('**/api.open-meteo.com/**'); page.unroute('**/marine-api.open-meteo.com/**')
        page.route('**/api.open-meteo.com/**', lambda r: r.abort()); page.route('**/marine-api.open-meteo.com/**', lambda r: r.abort())
        page.reload(wait_until='networkidle'); page.wait_for_selector('.day-card')
        check('Offline' in page.locator('#forecast-meta').inner_text(), 'offline shows saved forecast')
        ctx.close()

        # ---------- no network, no cache, no Leaflet ----------
        ctx = b.new_context(viewport={'width': 390, 'height': 844})
        page = ctx.new_page(); errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
        page.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        page.route('**/open-meteo.com/**', lambda r: r.abort())
        page.goto(base + '?today=2026-12-20', wait_until='load'); page.wait_for_timeout(800)
        check('Can’t reach the forecast' in page.locator('#forecast').inner_text(), 'clear message when forecast is unreachable')
        check('Map needs a connection' in page.locator('#airport-map').inner_text(), 'map fallback without Leaflet')
        check(page.locator('#uber-ijf').get_attribute('href').startswith('https://m.uber.com/'), 'emergency Uber link works even if scripts fail')
        check(not errors, f'no page errors offline ({errors[:2]})')
        check('Rob flies out first' in page.locator('#timeline').inner_text(), 'Sunday note about Rob')
        ctx.close()

        # ---------- after the trip ----------
        ctx = b.new_context(); page = ctx.new_page(); wire(page)
        page.goto(base + '?today=2026-12-22', wait_until='networkidle')
        check('Come back soon' in page.locator('#status').inner_text(), 'after-trip status')
        ctx.close()

        # ---------- desktop ----------
        ctx = b.new_context(viewport={'width': 1280, 'height': 900})
        page = ctx.new_page(); wire(page)
        page.goto(base + '?today=2026-12-15', wait_until='networkidle'); page.wait_for_selector('.day-card')
        check('Arrival day' in page.locator('#status').inner_text(), 'arrival-day status')
        page.screenshot(path=os.path.join(OUT, 'desktop-full.png'), full_page=True)
        ctx.close()
        b.close()
    httpd.shutdown()
    print(f'\n{len(failures)} failure(s)')
    sys.exit(1 if failures else 0)

if __name__ == '__main__':
    main()

"""Drives the built page (docs/index.html) from disk with the network off.

    python test/ui.py [--shots DIR] [--chrome PATH]
"""
import argparse, io, json, os, sys, time, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--shots', default='/tmp/organizer-shots')
ap.add_argument('--chrome', default='/usr/bin/google-chrome')
args = ap.parse_args()
SHOTS = Path(args.shots)
SHOTS.mkdir(parents=True, exist_ok=True)
URL = (Path(__file__).resolve().parent.parent / 'docs' / 'index.html').as_uri()

failures, errors, requests = [], [], []


def check(ok, what):
    print(('ok    ' if ok else 'FAIL  ') + what)
    if not ok:
        failures.append(what)


# a number that changes whenever any triangle, plate or placement does
SIG = """() => { const m = window.organizerModel;
  const parts = m.parts.map((p) => p.id + ':' + p.bodies.map((b) => b.slot + b.triangles.length + ':' +
    b.vertices.reduce((s, v, i) => s + v * (i % 7 + 1), 0).toFixed(1)).join(','));
  return JSON.stringify([parts, m.plates]); }"""


def settle(g):
    g.wait_for_timeout(30)
    g.wait_for_selector('body[data-built]', timeout=90000)


def sig(g):
    settle(g)
    return g.evaluate(SIG)


def stored(g):
    return json.loads(g.evaluate("localStorage.getItem('parametric-organizer')"))


def changes(g, what, action):
    before = sig(g)
    action()
    after = sig(g)
    err = g.inner_text('#error') if g.is_visible('#error') else ''
    check(before != after and not err, f'{what} changes the model' + (f' ({err})' if err else ''))


def number(g, sel, value):
    g.fill(sel, str(value))
    g.press(sel, 'Tab')


def watch(g):
    g.on('console', lambda m: errors.append(m.text) if m.type in ('error', 'warning') and 'GL Driver Message' not in m.text else None)
    g.on('pageerror', lambda e: errors.append(str(e)))
    g.on('request', lambda r: requests.append(r.url[:100]) if not r.url.startswith(('file:', 'blob:', 'data:')) else None)


def wall_xy(g, key):
    b = g.locator(f'#plan [data-wall="{key}"]').evaluate('(n) => { const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }')
    return b


def download(g, button='#download'):
    with g.expect_download(timeout=90000) as d:
        g.click(button)
    path = d.value.path()
    return d.value.suggested_filename, Path(path).read_bytes()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chrome, args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True)
    ctx.set_offline(True)
    g = ctx.new_page()
    watch(g)
    g.goto(URL)
    t = time.time()
    settle(g)
    print(f'first build {time.time() - t:.1f}s, worker {g.evaluate("window.organizerModel.ms"):.0f} ms')
    check(not g.is_visible('#error'), 'first build has no error')

    # size
    for sel, v in [('#l', 130), ('#w', 90), ('#h', 30)]:
        changes(g, sel, lambda: number(g, sel, v))
    g.click('summary')
    changes(g, 'corner radius', lambda: number(g, '#corner', 5))
    changes(g, 'square corners by slider', lambda: g.locator('#corner-slide').fill('0'))
    check(g.input_value('#corner') == '0', 'slider and box agree')
    changes(g, 'round again', lambda: number(g, '#corner', 8))
    changes(g, 'floor', lambda: number(g, '#floor', 1.6))
    g.fill('#l', '1')
    g.wait_for_timeout(400)
    check(stored(g)['size']['l'] == 130, 'a half-typed number is not applied')
    g.press('#l', 'Tab')
    check(g.input_value('#l') == '40', 'an out-of-range number is clamped when left')
    g.click('#undo')
    check(g.input_value('#l') == '130', 'undo restores it')

    # bins
    number(g, '#ex', 3)
    number(g, '#ey', 2)
    changes(g, 'even grid', lambda: g.click('#evengrid'))
    check(g.locator('#plan .bin').count() == 6, 'even grid makes 3 x 2 bins')
    changes(g, 'label', lambda: g.fill('#label', 'M3 x10'))
    g.press('#label', 'End')
    g.press('#label', 'Enter')
    g.keyboard.type('screws')
    check(g.input_value('#label') == 'M3 x10\nscrews', 'Enter makes a new line in the label')
    changes(g, 'inside width', lambda: number(g, '#bw', 55))
    check(abs(float(g.input_value('#bw')) - 55) < 0.11, 'width is exactly as set')
    changes(g, 'inside depth', lambda: number(g, '#bd', 50))
    changes(g, 'split side by side', lambda: g.click('#splitx'))
    check(g.locator('#plan .bin').count() == 7, 'split adds a bin')
    changes(g, 'split front to back', lambda: g.click('#splity'))
    check(g.locator('#plan .bin').count() == 8, 'split adds a bin')
    changes(g, 'remove', lambda: g.click('#remove'))
    check(g.locator('#plan .bin').count() == 7, 'remove takes a bin away')

    # joining: drag over a 2 x 2 block of an even grid, then with the buttons, then split it back by undo
    def nbins():
        return g.locator('#plan path.bin').count()

    def middle(i):
        b = g.locator('#plan path.bin').nth(i).bounding_box()
        return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2

    number(g, '#ex', 5)
    number(g, '#ey', 4)
    g.click('#evengrid')
    settle(g)
    check(nbins() == 20, f'even grid of 20 ({nbins()})')
    g.locator('#plan').scroll_into_view_if_needed()

    def drag_join():
        (x0, y0), (x1, y1) = middle(6), middle(12)
        g.mouse.move(x0, y0)
        g.mouse.down()
        g.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, steps=4)
        g.mouse.move(x1, y1, steps=4)
        g.screenshot(path=str(SHOTS / 'join.png'))
        g.mouse.up()
    changes(g, 'drag across four bins joins them', drag_join)
    check(nbins() == 17, f'20 bins became 17 ({nbins()})')
    x, y = middle(0)
    g.mouse.move(x, y)
    g.mouse.down()
    g.mouse.move(x + 3, y + 2)
    g.mouse.up()
    check(nbins() == 17, 'a small slip while clicking joins nothing')
    changes(g, 'join with the bin on the right', lambda: g.click('#join-right'))
    check(nbins() == 16, f'one fewer ({nbins()})')
    check(g.is_disabled('#join-front') and g.is_disabled('#join-left'), 'no joining past the edge')
    changes(g, 'lid on this bin', lambda: g.click('#binlid'))
    g.click('#binlid')
    changes(g, 'snap-on lids', lambda: g.click('#lids'))
    check(g.is_disabled('#binlid'), 'bin lid box is off with lids off')
    g.click('#lids')

    # wall dragging
    g.click('#reset')
    settle(g)
    g.locator('#plan').scroll_into_view_if_needed()
    x, y = wall_xy(g, '0:0')
    before, layout = sig(g), json.dumps(stored(g)['layout'])
    g.mouse.move(x, y)
    g.mouse.down()
    for i in range(1, 9):
        g.mouse.move(x + i * 3, y)
        g.wait_for_timeout(40)
    check(g.locator('#plan .tag').count() == 2, 'live sizes show while dragging')
    g.screenshot(path=str(SHOTS / 'drag.png'))
    g.wait_for_timeout(1500)
    g.mouse.move(x + 30, y)
    g.mouse.up()
    check(sig(g) != before, 'dragging a wall changes the model')
    g.click('#undo')
    check(json.dumps(stored(g)['layout']) == layout, 'one undo takes back a whole drag, pause included')
    g.click('#redo')
    check(json.dumps(stored(g)['layout']) != layout, 'redo puts it back')
    g.click('#undo')

    # keyboard
    g.focus('#plan [data-wall="0:0"]')
    changes(g, 'arrow key on a wall', lambda: g.keyboard.press('ArrowRight'))
    check(g.evaluate('document.activeElement.dataset.wall') == '0:0', 'the wall keeps focus')
    g.focus('#plan')
    first = g.inner_text('#binname')
    g.keyboard.press('ArrowRight')
    g.keyboard.press('ArrowUp')
    check(g.inner_text('#binname') != first, 'arrow keys move the selection')
    g.keyboard.press('Control+z')
    check(json.dumps(stored(g)['layout']) == layout, 'Ctrl+Z undoes')
    g.keyboard.press('Control+Shift+Z')
    check(json.dumps(stored(g)['layout']) != layout, 'Ctrl+Shift+Z redoes')

    # labels
    g.click('#reset')
    g.fill('#label', 'Ag')
    g.locator('#plan .bin').nth(7).click()
    g.fill('#label', 'M3')
    settle(g)
    for style in ('engraved', 'embossed', 'embedded'):
        if style != 'embedded':
            changes(g, style, lambda: g.check(f'input[name=style][value={style}]'))
        else:
            changes(g, 'embedded', lambda: g.check('input[name=style][value=embedded]'))
    changes(g, 'second color off', lambda: g.click('#tcolor'))
    g.click('#tcolor')
    changes(g, 'letter size', lambda: (g.select_option('#sizemode', 'mm'), number(g, '#tsize', 3)))
    changes(g, 'font', lambda: g.select_option('#font', 'Oswald'))
    changes(g, 'depth', lambda: number(g, '#depth', 0.4))
    changes(g, 'bold', lambda: g.click('#bold'))

    # case
    changes(g, 'case off', lambda: g.click('#case'))
    check(not g.is_visible('#casebox'), 'case settings hide with the case off')
    changes(g, 'case on', lambda: g.click('#case'))
    changes(g, 'case title', lambda: g.fill('#title', 'SCREWS'))
    changes(g, 'latch snap', lambda: g.select_option('#snap', 'firm'))
    changes(g, 'play', lambda: (g.focus('#play'), g.keyboard.press('ArrowRight'), g.keyboard.press('ArrowRight')))
    low = g.input_value('#h')
    changes(g, 'a tall organizer', lambda: number(g, '#h', 60))  # a low one's lid is already as low as it can be
    changes(g, 'lid height', lambda: number(g, '#lidh', 24))
    changes(g, 'back to the low one', lambda: number(g, '#h', low))
    for sel in ('#ci-size', '#ci-latches', '#ci-fil'):
        check(bool(g.inner_text(sel).strip()), f'case info {sel}')

    # colors (the case lid is taken off so the bin lids are in sight)
    g.select_option('#caselid', 'hidden')
    for name in ('body', 'lid', 'text', 'case', 'latch'):
        shot = g.locator('#gl').screenshot()
        g.eval_on_selector(f'#c-{name}', "(n) => { n.value = '#20c060'; n.dispatchEvent(new Event('input', { bubbles: true })); }")
        settle(g)
        check(stored(g)['colors'][name] == '#20c060', f'color {name} is kept')
        if name in ('lid', 'case'):
            check(g.locator('#gl').screenshot() != shot, f'color {name} shows in the preview')

    g.select_option('#caselid', 'solid')

    # views
    shots = {}
    for mode in ('closed', 'open', 'exploded', 'plates'):
        g.check(f'input[name=mode][value={mode}]', force=True)
        g.wait_for_timeout(700)
        shots[mode] = g.locator('#gl').screenshot()
    check(len(set(shots.values())) == 4, 'the four views differ')
    check(g.locator('#platenames span').count() == g.evaluate('window.organizerModel.plates.length'), 'every plate is named')
    g.check('input[name=mode][value=closed]', force=True)
    g.wait_for_timeout(600)
    for v in ('see', 'hidden', 'solid'):
        shot = g.locator('#gl').screenshot()
        g.select_option('#caselid', v)
        g.wait_for_timeout(300)
        check(g.locator('#gl').screenshot() != shot, f'case lid {v}')

    # keeping settings
    kept = stored(g)
    g.reload()
    settle(g)
    check(stored(g) == kept and g.input_value('#title') == 'SCREWS', 'reload keeps settings')

    with g.expect_download() as d:
        g.click('#save')
    saved = Path(d.value.path()).read_text()
    check(json.loads(saved) == kept, 'Save writes the settings')
    g.click('#reset')
    settle(g)
    check(stored(g)['case']['title'] == '' and 'Undo' in g.inner_text('#flash'), 'Reset offers an undo')
    g.click('#flash button')
    settle(g)
    check(stored(g) == kept, 'and undo brings the settings back')
    g.click('#reset')
    g.set_input_files('#file', files=[{'name': 's.json', 'mimeType': 'application/json', 'buffer': saved.encode()}])
    g.wait_for_timeout(200)
    check(stored(g) == kept, 'Open reads a saved file')
    g.set_input_files('#file', files=[{'name': 'bad.json', 'mimeType': 'application/json', 'buffer': b'nope'}])
    g.wait_for_timeout(200)
    check('not a settings file' in g.inner_text('#flash') and stored(g) == kept, 'a bad file is refused in words')

    g.click('#link')
    g.wait_for_timeout(200)
    url = g.url if '#s=' in g.url else None
    if not url:
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
        url = g.evaluate('navigator.clipboard.readText()')
    check('#s=' in url, 'Copy link carries the settings')
    other = browser.new_context(viewport={'width': 1280, 'height': 800})
    other.set_offline(True)
    o = other.new_page()
    watch(o)
    o.goto(url)
    settle(o)
    check(stored(o) == kept and '#s=' not in o.url, 'the link opens with the same settings')
    other.close()

    # export
    name, data = download(g)
    z = zipfile.ZipFile(io.BytesIO(data))
    check(name.endswith('.3mf') and '3D/3dmodel.model' in z.namelist() and z.testzip() is None, f'download is a 3MF ({name}, {len(data)} bytes)')
    cfg = z.read('Metadata/model_settings.config').decode()
    check(cfg.count('<plate>') == g.evaluate('window.organizerModel.plates.length'), 'it has as many plates as the preview')
    g.select_option('#printer', 'P1S')
    settle(g)
    _, data2 = download(g)
    check(data2 != data, 'the printer changes the file')

    # big: the plates grow and the printer changes
    g.click('#reset')
    number(g, '#l', 240)
    number(g, '#w', 160)
    settle(g)
    counts, sw = g.inner_text('#counts'), g.inner_text('#switched') if g.is_visible('#switched') else ''
    print('     ', counts, '|', sw)
    check('bigger than 180' in counts, 'a big model says which part grew the plates')
    check('too big for the A1 mini' in sw, 'and why the printer changed')
    g.check('input[name=mode][value=plates]', force=True)
    g.wait_for_timeout(700)
    g.screenshot(path=str(SHOTS / 'big-plates.png'))
    g.check('input[name=mode][value=closed]', force=True)

    # other makers' printers
    groups = g.eval_on_selector_all('#printer optgroup', 'ns => ns.map((n) => n.label)')
    check(groups[0] == 'Bambu Lab' and groups[-1] == 'Other' and len(groups) == 10, f'printers are grouped by maker ({groups})')
    check(g.locator('#printer option').count() == 28, 'and there are 27 of them and a custom bed')

    def pick(printer):
        g.select_option('#printer', printer)
        settle(g)

    def buttons():
        return [g.inner_text(b) for b in ('#download', '#download2') if g.is_visible(b)]

    def plate_files(data):
        z = zipfile.ZipFile(io.BytesIO(data))
        return [(n, zipfile.ZipFile(io.BytesIO(z.read(n))).namelist()) for n in z.namelist()]

    g.click('#reset')
    settle(g)
    check(buttons() == ['Download 3MF'] and not g.is_visible('#printer-note') and not g.is_visible('#bedsize'), 'a Bambu printer has the one button')
    pick('k1c')
    check(buttons() == ['3MF project for OrcaSlicer', 'One 3MF per plate (.zip)'], f'a Creality has the project first ({buttons()})')
    check('Add the Creality K1C in OrcaSlicer' in g.inner_text('#printer-note'), 'and says to add the printer first')
    name, data = download(g)
    cfg = json.loads(zipfile.ZipFile(io.BytesIO(data)).read('Metadata/project_settings.config'))
    check(name.endswith('-k1c.3mf') and cfg['printer_settings_id'] == 'Creality K1C 0.4 nozzle', f'the project is for it ({name})')
    name, data = download(g, '#download2')
    files = plate_files(data)
    check(name.endswith('-k1c-plates.zip') and len(files) == g.evaluate('window.organizerModel.plates.length'), f'the zip has one file a plate ({name})')
    check(all('3D/3dmodel.model' in names and 'Metadata/project_settings.config' not in names for _, names in files), 'each a plain 3MF')
    check(g.inner_text('#download2') == 'One 3MF per plate (.zip)' and g.is_enabled('#download'), 'the buttons come back')
    pick('mk4s')
    check(buttons() == ['One 3MF per plate (.zip)', '3MF project for OrcaSlicer'], f'a Prusa has the zip first ({buttons()})')
    name, _ = download(g)
    check(name.endswith('-mk4s-plates.zip'), f'its main download is the zip ({name})')

    pick('custom')
    check(buttons() == ['One 3MF per plate (.zip)'] and g.is_visible('#bedw'), 'a custom bed has the zip alone and asks for its size')
    changes_before = g.evaluate('window.organizerModel.plate.size')
    number(g, '#bedw', 150)
    number(g, '#bedd', 160)
    settle(g)
    check(changes_before == 180 and g.evaluate('window.organizerModel.plate.size') == 150, 'the plates shrink to the custom bed')
    name, data = download(g)
    check(name.endswith('-custom-plates.zip') and plate_files(data), f'and it downloads ({name})')
    kept = stored(g)
    check(kept['printer'] == 'custom' and kept['bed'] == {'w': 150, 'd': 160}, 'the bed size is saved')

    # too small: only the same maker's printers are offered instead
    pick('ad5m')
    number(g, '#l', 240)
    number(g, '#w', 230)
    settle(g)
    check(g.input_value('#printer') == 'ad5m' and not g.is_visible('#switched') and 'for the Flashforge Adventurer 5M' in g.inner_text('#toobig'), f"a part too big for the maker's bed is said so ({g.inner_text('#toobig') if g.is_visible('#toobig') else ''})")
    pick('mini')
    check('This file is set up for the Prusa' in g.inner_text('#switched'), 'a Prusa MINI gives way to a bigger Prusa')

    for scheme, w, h in (('light', 1280, 800), ('dark', 1280, 800), ('light', 390, 844), ('dark', 390, 844)):
        c = browser.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme, device_scale_factor=1, has_touch=w < 500)
        c.set_offline(True)
        s = c.new_page()
        watch(s)
        s.goto(URL)
        settle(s)
        for printer in ('k1c', 'mk4s', 'custom'):
            s.select_option('#printer', printer)
            settle(s)
            s.screenshot(path=str(SHOTS / f'printer-{printer}-{scheme}-{w}.png'))
        check(s.evaluate('document.documentElement.scrollWidth') <= w, f'{scheme} {w}: the printer controls fit')
        c.close()

    # gridfinity
    g.click('#reset')
    changes(g, 'Gridfinity', lambda: g.click('#gf'))
    for sel, v in [('#cols', 4), ('#rows', 3), ('#units', 6)]:
        changes(g, sel, lambda: number(g, sel, v))
    check('168 × 126 × 42 mm' in g.inner_text('#gfmm'), 'Gridfinity size in mm')
    g.locator('#plan').scroll_into_view_if_needed()
    cells = g.locator('#plan .cell')
    a, b = cells.nth(0).bounding_box(), cells.nth(4).bounding_box()
    before = sig(g)
    g.mouse.move(a['x'] + a['width'] / 2, a['y'] + a['height'] / 2)
    g.mouse.down()
    g.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2, steps=8)
    check(g.locator('#plan .join').count() == 1, 'the squares being joined are marked')
    g.mouse.up()
    check(sig(g) != before and g.locator('#plan .bin').count() == 9, 'dragging across squares joins them')
    check('2 × 2 squares' in g.inner_text('#binname'), 'the joined bin is selected')
    changes(g, 'Gridfinity label', lambda: g.fill('#label', 'BITS'))
    changes(g, 'split into squares', lambda: g.click('#unmerge'))
    check(g.locator('#plan .bin').count() == 12, 'back to twelve bins')
    g.focus('#plan')
    changes(g, 'Shift+arrow join', lambda: g.keyboard.press('Shift+ArrowRight'))
    name, data = download(g)
    check(name.startswith('gridfinity-4x3x6') and len(data) > 10000, f'Gridfinity download ({name})')

    # speed: typing is never held up by a build
    t = time.time()
    g.fill('#label', 'quick')
    check(time.time() - t < 1.5, 'typing stays responsive while building')
    check(g.is_visible('#busy'), 'Updating shows while a change waits')
    settle(g)
    check(not g.is_visible('#busy'), 'and goes away after')

    # screenshots
    demo = dict(json.loads(saved))
    demo['colors'] = {'body': '#dcd8cf', 'lid': '#2f6db5', 'text': '#ffffff', 'case': '#2f62c9', 'latch': '#d8322a'}
    from_app = browser.new_context(viewport={'width': 1280, 'height': 800})
    s = from_app.new_page()
    s.goto(URL)
    settle(s)
    number(s, '#l', 160)
    number(s, '#w', 110)
    number(s, '#ex', 4)
    number(s, '#ey', 3)
    s.click('#evengrid')
    for i, word in enumerate(['M2', 'M3 x8', 'M3 x12', 'Nuts', 'Inserts', 'Washers', 'Zip ties', 'O-rings']):
        s.locator('#plan .bin').nth(i).click()
        s.fill('#label', word)
    s.locator('#plan .bin').nth(8).click()
    number(s, '#bw', 56)
    s.fill('#title', 'HARDWARE')
    settle(s)
    demo = stored(s)
    from_app.close()

    for scheme in ('light', 'dark'):
        for w, h in ((1280, 800), (390, 844)):
            c = browser.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme, device_scale_factor=1, has_touch=w < 500)
            c.set_offline(True)
            c.add_init_script(f"if (!sessionStorage.x) {{ localStorage.setItem('parametric-organizer', {json.dumps(json.dumps(demo))}); sessionStorage.x = 1; }}")
            s = c.new_page()
            watch(s)
            s.goto(URL)
            settle(s)
            for mode in ('closed', 'open', 'exploded', 'plates'):
                s.check(f'input[name=mode][value={mode}]', force=True)
                s.wait_for_timeout(800)
                s.screenshot(path=str(SHOTS / f'{scheme}-{w}-{mode}.png'))
            if w < 500:
                wide = s.evaluate('document.documentElement.scrollWidth')
                check(wide <= w, f'{scheme} 390 px: no sideways scroll ({wide})')
                s.check('input[name=mode][value=closed]', force=True)
                s.wait_for_timeout(500)
                s.screenshot(path=str(SHOTS / f'{scheme}-{w}-full.png'), full_page=True)
            else:
                s.locator('#h-labels').scroll_into_view_if_needed()
                s.evaluate("document.getElementById('scroll').scrollTop += 500")
                s.screenshot(path=str(SHOTS / f'{scheme}-{w}-settings.png'))
            c.close()
    browser.close()

check(not errors, f'no console errors {errors[:5]}')
check(not requests, f'no network requests {requests[:5]}')
print(f'\n{len(failures)} failed' if failures else '\nall passed')
sys.exit(1 if failures else 0)

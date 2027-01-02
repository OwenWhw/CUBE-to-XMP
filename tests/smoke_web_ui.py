"""Windows WebView2 smoke: render real pages and exercise Python bridge."""
from pathlib import Path
import sys
import tempfile
import time
import ctypes

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import webview
from web_studio import ROOT, StudioBridge
from window_chrome import color_webview_frame, prepare_webview_open, reveal_webview_window


with tempfile.TemporaryDirectory() as temp:
    bridge = StudioBridge(ROOT, Path(temp) / "library")
    source = Path(temp) / "imported.xmp"
    built_in = bridge._service.load_lut(ROOT / "built_in_luts" / "Fuji_Astia_Soft.cube")
    bridge._service.export(built_in, source, 16)
    bridge._library.import_paths([source])
    window = webview.create_window("CUBE TO XMP smoke", str(ROOT / "frontend" / "index.html"),
                                   js_api=bridge, width=1200, height=800,
                                   resizable=True, frameless=False)
    bridge._window = window
    window.events.before_show += prepare_webview_open
    window.events.shown += reveal_webview_window
    failures = []

    def check():
        try:
            deadline = time.time() + 10.0
            while time.time() < deadline:
                if window.evaluate_js("document.body.classList.contains('app-ready')"):
                    break
                time.sleep(0.2)
            window.evaluate_js("window.__smoke_errors=[]; window.addEventListener('unhandledrejection', e=>window.__smoke_errors.push(String(e.reason)))")
            assert window.evaluate_js("document.body.classList.contains('app-ready')")
            style = ctypes.windll.user32.GetWindowLongW(window.native.Handle.ToInt64(), -16)
            assert style & 0x00040000 and not style & 0x00C00000
            assert color_webview_frame(window) == (0, 0)
            assert window.native.Opacity == 1.0
            assert window.evaluate_js("typeof document.getElementById('import-hero').onclick") == "function"
            assert window.evaluate_js("document.getElementById('import-side') === null")
            assert window.evaluate_js("document.querySelectorAll('.sidebar .nav-shortcut').length") == 0
            assert window.evaluate_js("document.getElementById('target-format').textContent") == "XMP"
            # Empty-photo-first startup: dual-entry empty canvas shown & smart-default to Format Conversion
            assert window.evaluate_js("!document.getElementById('empty-photo-canvas').hidden && document.getElementById('compare-pan').hidden")
            assert window.evaluate_js("!document.getElementById('panel-convert').hidden && document.getElementById('panel-grade').hidden")
            assert window.evaluate_js("document.getElementById('empty-import-lut') !== null && document.getElementById('empty-batch-convert') !== null")
            assert window.evaluate_js("document.querySelector('#selected-card .selected-swatch-wrap img') !== null")
            assert window.evaluate_js("document.querySelector('.main-area').scrollHeight <= document.querySelector('.main-area').clientHeight")
            assert window.evaluate_js("getComputedStyle(document.querySelector('.app-shell')).animationName") == "studio-enter"
            # Verify first-run language welcome modal -> live language switch -> 3-step spotlight tour -> persist
            assert window.evaluate_js("!document.getElementById('welcome-layer').hidden")
            window.evaluate_js("document.querySelector('[data-welcome-lang] [data-lang=ja]').click()")
            time.sleep(.25)
            assert window.evaluate_js("document.documentElement.lang") == "ja"
            assert window.evaluate_js("document.getElementById('welcome-title').textContent") == "表示言語を選択"
            window.evaluate_js("document.querySelector('[data-welcome-lang] [data-lang=zh]').click()")
            time.sleep(.25)
            assert window.evaluate_js("document.documentElement.lang") == "zh-CN"
            window.evaluate_js("document.getElementById('welcome-start').click()")
            time.sleep(.25)
            assert window.evaluate_js("document.getElementById('welcome-layer').hidden")
            assert window.evaluate_js("!document.getElementById('tour-layer').hidden")
            assert window.evaluate_js("document.getElementById('tour-step-badge').textContent") == "01 / 04"
            window.evaluate_js("document.getElementById('tour-next').click()")
            time.sleep(.2)
            assert window.evaluate_js("document.getElementById('tour-step-badge').textContent") == "02 / 04"
            window.evaluate_js("document.getElementById('tour-next').click()")
            time.sleep(.2)
            assert window.evaluate_js("document.getElementById('tour-step-badge').textContent") == "03 / 04"
            assert window.evaluate_js("!document.getElementById('panel-grade').hidden")
            window.evaluate_js("document.getElementById('tour-next').click()")
            time.sleep(.2)
            assert window.evaluate_js("document.getElementById('tour-step-badge').textContent") == "04 / 04"
            assert window.evaluate_js("!document.getElementById('panel-convert').hidden")
            window.evaluate_js("document.getElementById('tour-next').click()")
            time.sleep(.25)
            assert window.evaluate_js("document.getElementById('tour-layer').hidden")
            assert window.evaluate_js("!document.getElementById('panel-convert').hidden")
            assert bridge._onboarding_done is True
            window.resize(1000, 700)
            time.sleep(.25)
            assert window.evaluate_js("getComputedStyle(document.querySelector('.sidebar .side-label')).display") == "none"
            assert window.evaluate_js("getComputedStyle(document.querySelector('.inspector .side-label')).display") != "none"
            window.resize(1200, 800)
            window.evaluate_js("document.getElementById('settings-toggle').click()")
            assert window.evaluate_js("!document.getElementById('settings-panel').hidden")
            window.evaluate_js("document.querySelector('[data-setting=language] [data-value=en]').click()")
            time.sleep(.35)
            assert window.evaluate_js("document.documentElement.lang") == "en"
            assert window.evaluate_js("document.querySelector('[data-i18n=filmInspiration]').textContent") == "LUT presets"
            window.evaluate_js("document.querySelector('[data-setting=theme] [data-value=dark]').click()")
            time.sleep(.35)
            assert window.evaluate_js("document.documentElement.dataset.theme") == "dark"
            assert color_webview_frame(window, "dark") == (0, 0)
            window.evaluate_js("document.querySelector('[data-setting=motion] [data-value=false]').click()")
            time.sleep(.35)
            assert window.evaluate_js("document.documentElement.dataset.motion") == "off"
            assert window.evaluate_js("getComputedStyle(document.querySelector('.app-shell')).animationName") == "none"
            assert bridge._settings == {"language": "en", "theme": "dark", "motion": False}
            window.evaluate_js("document.querySelector('[data-setting=language] [data-value=zh]').click()")
            time.sleep(.35)
            window.evaluate_js("document.querySelector('[data-setting=theme] [data-value=light]').click()")
            time.sleep(.35)
            window.evaluate_js("document.querySelector('[data-setting=motion] [data-value=true]').click()")
            time.sleep(.35)
            assert window.evaluate_js("document.documentElement.lang") == "zh-CN"
            window.evaluate_js("document.getElementById('settings-close').click()")
            assert window.evaluate_js("document.getElementById('settings-panel').hidden")
            assert window.evaluate_js("document.getElementById('check-updates-btn') !== null")
            assert window.evaluate_js("document.getElementById('current-version-label').textContent.includes('3.1.0')")
            assert bridge.state()["data"]["appVersion"] == "3.1.0"
            assert bridge.state()["data"]["rawSupported"] is True
            window.evaluate_js("document.querySelector('[data-view=library]').click()")
            time.sleep(.3)
            assert window.evaluate_js("document.querySelectorAll('#library-grid .library-tile').length") == 7
            assert window.evaluate_js("document.querySelector('#library-grid .tile-art').naturalWidth") >= 700
            assert window.evaluate_js("getComputedStyle(document.querySelector('#library-grid .tile-preview')).aspectRatio") == "3 / 2"
            # Verify editing LUT metadata & pinning an imported LUT to Studio dock
            window.evaluate_js("document.querySelector('[data-filter=imported]').click()")
            assert window.evaluate_js("document.querySelectorAll('#library-grid .library-tile').length") == 1
            window.evaluate_js("document.querySelector('#library-grid [data-edit]').click()")
            time.sleep(.15)
            assert window.evaluate_js("!document.getElementById('edit-layer').hidden")
            window.evaluate_js("document.getElementById('edit-name').value='My Custom Look'; document.getElementById('edit-note').value='Street'; document.getElementById('edit-save').click()")
            time.sleep(.25)
            assert window.evaluate_js("document.querySelector('#library-grid .tile-top strong').textContent") == "My Custom Look"
            window.evaluate_js("document.querySelector('#library-grid [data-toggle-pin]').click()")
            time.sleep(.2)
            window.evaluate_js("document.querySelector('#library-grid .tile-preview').click()")
            time.sleep(.4)
            assert window.evaluate_js("document.getElementById('target-format').textContent") == "CUBE"
            assert window.evaluate_js("document.querySelectorAll('#film-strip .film-card').length") == 7
            window.evaluate_js("document.querySelector('[data-view=library]').click()")
            window.evaluate_js("document.querySelector('#library-grid [data-remove]').click()")
            time.sleep(.3)
            assert window.evaluate_js("document.getElementById('library-count').textContent") == "6"
            assert window.evaluate_js("document.getElementById('target-format').textContent") == "—"
            assert window.evaluate_js("document.getElementById('output-size').disabled")
            # Verify zero JS errors before reload, then import a real test photo via backend helper
            errs_pre = window.evaluate_js("window.__smoke_errors")
            assert errs_pre == [], f"Pre-reload JS errors: {errs_pre}"
            bridge._add_photo_paths([ROOT / "assets" / "coastal-light.png"], append=True)
            # Load full state with photo into frontend
            window.evaluate_js("window.location.reload()")
            time.sleep(1.8)
            window.evaluate_js("window.__smoke_errors=[]; window.addEventListener('error', e=>window.__smoke_errors.push(String(e.message))); window.addEventListener('unhandledrejection', e=>window.__smoke_errors.push(String(e.reason)))")
            assert window.evaluate_js("document.getElementById('empty-photo-canvas').hidden && !document.getElementById('compare-pan').hidden")
            assert window.evaluate_js("!document.getElementById('panel-grade').hidden && document.getElementById('panel-convert').hidden")
            assert window.evaluate_js("!document.getElementById('graded-canvas').hidden")
            window.evaluate_js("const s=document.getElementById('sl-exposure'); s.value='65'; s.dispatchEvent(new Event('input'))")
            time.sleep(.15)
            assert window.evaluate_js("document.getElementById('val-exposure').textContent") == "+0.65"
            assert window.evaluate_js("!document.getElementById('divider').hidden")
            window.evaluate_js("document.querySelector('[data-preview-mode] [data-mode=final]').click()")
            assert window.evaluate_js("document.getElementById('divider').hidden")
            window.evaluate_js("document.querySelector('[data-preview-mode] [data-mode=split]').click()")
            window.evaluate_js("document.querySelector('[data-border-style] [data-border=film35]').click()")
            assert window.evaluate_js("document.getElementById('compare-frame').dataset.border") == "film35"
            assert window.evaluate_js("!document.getElementById('frame-customizer').hidden")
            window.evaluate_js("document.querySelector('[data-border-style] [data-border=film120]').click()")
            assert window.evaluate_js("document.getElementById('compare-frame').dataset.border") == "film120"
            window.evaluate_js("document.getElementById('auto-grade').click()")
            time.sleep(.25)
            window.evaluate_js("document.getElementById('zoom-toggle').click()")
            assert window.evaluate_js("document.getElementById('zoom-toggle').textContent") == "200%"
            window.evaluate_js("document.getElementById('zoom-toggle').click()")
            assert window.evaluate_js("document.getElementById('zoom-toggle').textContent") == "100%"
            window.evaluate_js("document.getElementById('zoom-out').click()")
            assert window.evaluate_js("document.getElementById('zoom-toggle').textContent") == "75%"
            window.evaluate_js("document.getElementById('zoom-in').click()")
            assert window.evaluate_js("document.getElementById('zoom-toggle').textContent") == "100%"
            # Verify collapsible dock, dock group tabs, spring gliders, stage backdrop, focus canvas, and camera preset chip
            assert window.evaluate_js("document.querySelectorAll('.seg-glider').length >= 5")
            window.evaluate_js("document.querySelector('[data-dock-tab] [data-dtab=all]').click()")
            assert window.evaluate_js("document.querySelectorAll('#film-strip .film-card').length >= 6")
            window.evaluate_js("document.querySelector('[data-dock-tab] [data-dtab=pinned]').click()")
            window.evaluate_js("document.getElementById('dock-collapse-toggle').click()")
            assert window.evaluate_js("document.getElementById('film-dock').classList.contains('is-collapsed')")
            window.evaluate_js("document.getElementById('dock-collapse-toggle').click()")
            window.evaluate_js("document.getElementById('focus-canvas-toggle').click()")
            assert window.evaluate_js("document.body.classList.contains('focus-canvas')")
            window.evaluate_js("document.getElementById('focus-canvas-toggle').click()")
            # Verify crop ratio + 90-degree rotate live canvas preview & export-only recent list
            assert window.evaluate_js("document.querySelector('#recent-list .recent-empty') !== null")
            window.evaluate_js("document.querySelector('[data-crop-aspect] [data-aspect=\"1:1\"]').click()")
            window.evaluate_js("document.getElementById('rotate-cw').click()")
            assert window.evaluate_js("!document.getElementById('original-canvas').hidden && document.getElementById('original-canvas').width === document.getElementById('original-canvas').height")
            window.evaluate_js("document.querySelector('[data-crop-aspect] [data-aspect=free]').click()")
            window.evaluate_js("document.querySelector('[data-border-style] [data-border=exif_dark]').click()")
            window.evaluate_js("document.querySelector('[data-camera-presets] [data-cam=\"FUJIFILM X-T5\"]').click()")
            assert window.evaluate_js("document.getElementById('fc-camera').textContent") == "FUJIFILM X-T5"
            # Verify new frames (gallery_mat, cinema, date_stamp), flip, clear LUT, & save recipe
            for b in ("gallery_mat", "cinema", "date_stamp"):
                window.evaluate_js(f"document.querySelector('[data-border-style] [data-border={b}]').click()")
                assert window.evaluate_js("document.getElementById('compare-frame').dataset.border") == b
            window.evaluate_js("document.getElementById('flip-h').click()")
            assert window.evaluate_js("document.getElementById('flip-h').classList.contains('active')")
            window.evaluate_js("document.getElementById('clear-lut-btn').click()")
            time.sleep(.2)
            assert window.evaluate_js("document.getElementById('clear-lut-btn').classList.contains('active')")
            window.evaluate_js("document.getElementById('recipe-save-toggle').click(); document.getElementById('recipe-name-input').value='SmokeLook'; document.getElementById('recipe-save-confirm').click()")
            time.sleep(.25)
            assert window.evaluate_js("document.querySelectorAll('#recipes-list .recipe-chip').length") == 1
            # Verify 6-band HSL, Undo/Redo, & Copy-Photo-to-Clipboard button enabled
            window.evaluate_js("document.querySelector('[data-hsl-band] [data-band=Orange]').click()")
            window.evaluate_js("const h=document.getElementById('sl-hsl-l'); h.dispatchEvent(new Event('pointerdown')); h.value='45'; h.dispatchEvent(new Event('input'))")
            assert window.evaluate_js("document.querySelector('[data-hsl-band] [data-band=Orange]').classList.contains('has-edit')")
            window.evaluate_js("document.getElementById('undo-grade').click()")
            time.sleep(.15)
            assert window.evaluate_js("!document.getElementById('redo-grade').disabled")
            window.evaluate_js("document.getElementById('redo-grade').click()")
            time.sleep(.15)
            assert window.evaluate_js("!document.getElementById('copy-photo-clip').disabled")
            # Strict zero-shift verification across Pinned (6) vs All (7+ imported) & aspect-locked tray resizing
            from ctypes import wintypes
            hwnd = wintypes.HWND(window.native.Handle.ToInt64())
            rect_before = wintypes.RECT()
            rect_after = wintypes.RECT()
            ctypes.windll.user32.GetWindowRect(hwnd, ctypes.byref(rect_before))
            vp_box = window.evaluate_js("JSON.stringify(document.getElementById('compare-viewport').getBoundingClientRect())")
            sl_w = window.evaluate_js("document.getElementById('sl-exposure').getBoundingClientRect().width")
            zoom_x = window.evaluate_js("document.getElementById('zoom-toggle').getBoundingClientRect().left")
            card_box_pinned = window.evaluate_js("(() => { const r = document.querySelector('#film-strip .film-card').getBoundingClientRect(); return {w: r.width, h: r.height}; })()")
            clear_x_pinned = window.evaluate_js("document.getElementById('clear-lut-btn').getBoundingClientRect().left")
            for cat in ("light", "color", "film", "frame", "all"):
                window.evaluate_js(f"document.querySelector('[data-grade-cat] [data-cat={cat}]').click()")
            assert abs(window.evaluate_js("document.getElementById('sl-exposure').getBoundingClientRect().width") - sl_w) <= 1.0
            assert window.evaluate_js("JSON.stringify(document.getElementById('compare-viewport').getBoundingClientRect())") == vp_box
            # Import a 2nd custom LUT via native drop hook so 'all' has 7 LUTs (2 rows) vs 'pinned' (6 LUTs, 1 row)
            extra_lut = Path(temp) / "extra_test.xmp"
            bridge._service.export(built_in, extra_lut, 16)
            import json
            drop_res = bridge.import_dropped_paths([str(extra_lut)])
            window.evaluate_js(f"window.__onNativeDrop({json.dumps(drop_res)})")
            time.sleep(.2)
            assert window.evaluate_js("document.querySelector('[data-dock-tab] [data-dtab=all]') !== null")
            vp_box = window.evaluate_js("JSON.stringify(document.getElementById('compare-viewport').getBoundingClientRect())")
            card_box_pinned = window.evaluate_js("(() => { const r = document.querySelector('#film-strip .film-card').getBoundingClientRect(); return {w: r.width, h: r.height}; })()")
            clear_x_pinned = window.evaluate_js("document.getElementById('clear-lut-btn').getBoundingClientRect().left")
            for tab in ("all", "imported", "pinned"):
                window.evaluate_js(f"document.querySelector('[data-dock-tab] [data-dtab={tab}]').click()")
                assert window.evaluate_js("JSON.stringify(document.getElementById('compare-viewport').getBoundingClientRect())") == vp_box
                assert abs(window.evaluate_js("document.getElementById('clear-lut-btn').getBoundingClientRect().left") - clear_x_pinned) <= 0.5
                if tab == "all":
                    assert window.evaluate_js("document.querySelectorAll('#film-strip .film-card').length") >= 7
                if tab in ("all", "pinned"):
                    cb = window.evaluate_js("(() => { const r = document.querySelector('#film-strip .film-card').getBoundingClientRect(); return {w: r.width, h: r.height}; })()")
                    assert abs(cb["w"] - card_box_pinned["w"]) <= 0.5 and abs(cb["h"] - card_box_pinned["h"]) <= 0.5, f"Card size jumped on {tab}: {cb} vs {card_box_pinned}"
            # Verify resizing dock tray taller keeps 3:2 thumbnail aspect ratio (NEVER stretches cards!)
            img_ratio_before = window.evaluate_js("(() => { const r = document.querySelector('#film-strip .film-card img').getBoundingClientRect(); return r.width / r.height; })()")
            window.evaluate_js("document.getElementById('film-dock').style.setProperty('--dock-tray-h', '260px')")
            time.sleep(.1)
            img_ratio_after = window.evaluate_js("(() => { const r = document.querySelector('#film-strip .film-card img').getBoundingClientRect(); return r.width / r.height; })()")
            assert abs(img_ratio_before - 1.5) < 0.08 and abs(img_ratio_after - 1.5) < 0.08, f"Thumbnail aspect distorted: before={img_ratio_before}, after={img_ratio_after}"
            window.evaluate_js("document.getElementById('dock-resizer').dispatchEvent(new MouseEvent('dblclick'))")
            time.sleep(.1)
            assert window.evaluate_js("JSON.stringify(document.getElementById('compare-viewport').getBoundingClientRect())") == vp_box
            window.evaluate_js("document.getElementById('dock-edit-toggle').click()")
            assert window.evaluate_js("JSON.stringify(document.getElementById('compare-viewport').getBoundingClientRect())") == vp_box
            window.evaluate_js("document.getElementById('dock-edit-toggle').click()")
            window.evaluate_js("document.querySelector('[data-preview-mode] [data-mode=final]').click()")
            assert abs(window.evaluate_js("document.getElementById('zoom-toggle').getBoundingClientRect().left") - zoom_x) <= 0.5
            window.evaluate_js("document.querySelector('[data-preview-mode] [data-mode=split]').click()")
            window.evaluate_js("document.getElementById('theme-toggle').click()")
            time.sleep(.2)
            window.evaluate_js("document.getElementById('theme-toggle').click()")
            time.sleep(.2)
            ctypes.windll.user32.GetWindowRect(hwnd, ctypes.byref(rect_after))
            assert (rect_before.left, rect_before.top, rect_before.right, rect_before.bottom) == (rect_after.left, rect_after.top, rect_after.right, rect_after.bottom)

            window.evaluate_js("document.querySelector('[data-view=photos]').click()")
            time.sleep(.15)
            assert window.evaluate_js("document.querySelectorAll('#photo-library-grid .photo-lib-card').length") == 1
            window.evaluate_js("document.querySelector('[data-inspector=convert]').click()")
            assert window.evaluate_js("!document.getElementById('panel-convert').hidden && document.getElementById('panel-grade').hidden")
            window.evaluate_js("document.querySelector('[data-inspector=grade]').click()")
            window.evaluate_js("document.querySelector('[data-view=history]').click()")
            assert window.evaluate_js("document.querySelector('#history-list .empty-state') !== null")
            errs_post = window.evaluate_js("window.__smoke_errors")
            assert errs_post == [], f"Post-reload JS errors: {errs_post}"
            print("PASS: animated opening, native resize frame, narrow layout, settings, library, selection, history")
        except BaseException as error:
            failures.append(error)
        finally:
            window.destroy()

    webview.start(check, gui="edgechromium")
    if failures:
        raise failures[0]

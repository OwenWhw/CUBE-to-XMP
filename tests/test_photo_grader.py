import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageChops

from conversion_service import ConversionService
from photo_grader import (
    BORDER_STYLES,
    DEFAULT_PARAMS,
    analyze_photo_auto_grade,
    encode_lut_rgba8,
    export_batch_photos,
    extract_exif_meta,
    grade_image,
    normalize_params,
)
from web_studio import ROOT, StudioBridge


class FakeWindow:
    def __init__(self, *choices):
        self.choices = iter(choices)

    def create_file_dialog(self, *args, **kwargs):
        return next(self.choices)


class PhotoGraderTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.tmp = Path(folder.name)
        self.service = ConversionService()
        self.mono = self.service.load_lut(ROOT / "built_in_luts" / "Fuji_Monochrome.cube")

    def test_neutral_without_lut_preserves_image(self):
        img = Image.new("RGB", (32, 24), (80, 140, 210))
        out = grade_image(img, DEFAULT_PARAMS, document=None)
        self.assertIsNone(ImageChops.difference(img, out).getbbox())

    def test_lut_strength_blends_smoothly(self):
        img = Image.new("RGB", (8, 8), (220, 60, 40))
        full = grade_image(img, {"strength": 1.0}, document=self.mono)
        half = grade_image(img, {"strength": 0.5}, document=self.mono)
        zero = grade_image(img, {"strength": 0.0}, document=self.mono)
        self.assertIsNone(ImageChops.difference(img, zero).getbbox())
        # Full monochrome should collapse RGB channels
        r_f, g_f, b_f = full.getpixel((0, 0))
        self.assertLessEqual(max(r_f, g_f, b_f) - min(r_f, g_f, b_f), 2)
        # Half strength should sit halfway between original and full
        r_h, _, _ = half.getpixel((0, 0))
        self.assertTrue(min(220, r_f) < r_h < max(220, r_f))

    def test_exposure_contrast_vignette_grain_apply_cleanly(self):
        img = Image.new("RGB", (64, 64), (110, 110, 110))
        brighter = grade_image(img, {"exposure": 1.2, "strength": 0.0})
        self.assertGreater(brighter.getpixel((32, 32))[0], 150)
        vig = grade_image(img, {"vignette": 1.0, "strength": 0.0})
        # Center must be brighter than corner with vignette
        self.assertGreater(vig.getpixel((32, 32))[0], vig.getpixel((0, 0))[0] + 20)
        grainy = grade_image(img, {"grain": 0.8, "strength": 0.0})
        self.assertIsNotNone(ImageChops.difference(img, grainy).getbbox())

    def test_whites_blacks_vibrance_sharpen_and_film_borders(self):
        img = Image.new("RGB", (240, 160), (160, 120, 100))
        meta = {"camera": "FUJIFILM X-T5", "specs": "35mm  f/2  1/250s  ISO 400", "lutName": "Classic Negative"}
        for style in BORDER_STYLES:
            with self.subTest(border=style):
                out = grade_image(img, {
                    "border": style, "borderScale": 1.3, "borderRadius": 0.3,
                    "frameBg": "auto", "customCamera": "LEICA Q3", "customSpecs": "28mm f/1.7 1/500s ISO 100",
                    "customCaption": "PORTRA 400", "strength": 0.0, "vibrance": 0.3, "sharpen": 0.3
                }, meta=meta)
                if style in ("none", "date_stamp"):
                    self.assertEqual(out.size, (240, 160))
                elif style == "cinema":
                    self.assertEqual(out.width, 240)
                    self.assertGreater(out.height, 160)
                else:
                    self.assertGreater(out.width, 240)
                    self.assertGreater(out.height, 160)

    def test_auto_grade_analyzes_dark_cool_and_flat_photos(self):
        dark = Image.new("RGB", (120, 90), (40, 48, 72))  # underexposed + cool blue cast + flat
        result = analyze_photo_auto_grade(dark)
        p = result["params"]
        self.assertGreater(p["exposure"], 0.2)
        self.assertGreater(p["temp"], 0.05)
        self.assertGreater(p["contrast"], 0.1)
        self.assertIn("brighten", result["tags"])

        photo_path = self.tmp / "dark.jpg"
        dark.save(photo_path)
        bridge = StudioBridge(ROOT, self.tmp / "library")
        # Before importing any photo, auto_grade returns clean error
        self.assertFalse(bridge.auto_grade()["ok"])
        bridge._window = FakeWindow((str(photo_path),))
        bridge.import_photos(True)
        bridge_res = bridge.auto_grade()
        self.assertTrue(bridge_res["ok"], bridge_res)
        self.assertIn("params", bridge_res["data"])
        self.assertTrue(len(bridge_res["data"]["tags"]) >= 1)

        # Moody night indoor scene with bright warm desk lamp: must NOT blow highlights or wash out shadows
        moody = Image.new("RGB", (160, 120), (22, 20, 18))
        for y in range(25, 55):
            for x in range(110, 150):
                moody.putpixel((x, y), (252, 224, 170))
        moody_res = analyze_photo_auto_grade(moody)
        mp = moody_res["params"]
        self.assertLessEqual(mp["exposure"], 0.25)
        self.assertLessEqual(mp["highlights"], -0.15)
        self.assertLessEqual(mp["shadows"], 0.28)
        self.assertLessEqual(mp["blacks"], -0.05)
        self.assertGreaterEqual(mp["temp"], -0.08)

    def test_exif_extraction_gracefully_handles_no_exif_and_real_exif(self):
        plain = self.tmp / "plain.png"
        Image.new("RGB", (40, 30), (120, 120, 120)).save(plain)
        self.assertEqual(extract_exif_meta(plain)["camera"], "")

        with_exif = self.tmp / "with_exif.jpg"
        img = Image.new("RGB", (40, 30), (120, 120, 120))
        exif = img.getexif()
        exif[271] = "FUJIFILM"
        exif[272] = "X-T5"
        img.save(with_exif, format="JPEG", exif=exif)
        parsed = extract_exif_meta(with_exif)
        self.assertEqual(parsed["camera"], "FUJIFILM X-T5")

        # Also verify XMP fallback extraction when EXIF IFD0 Make/Model is absent
        from photo_grader import _extract_xmp_tags, create_lut_swatch_card
        xmp_sample = b'<rdf:Description tiff:Make="RICOH" tiff:Model="GR IIIx" aux:Lens="18.3mm f/2.8"/>'
        tags = _extract_xmp_tags(xmp_sample)
        self.assertEqual(tags["make"], "RICOH")
        self.assertEqual(tags["model"], "GR IIIx")
        self.assertEqual(tags["lens"], "18.3mm f/2.8")

        swatch = create_lut_swatch_card(750, 500)
        self.assertEqual(swatch.size, (750, 500))
        self.assertEqual(swatch.mode, "RGB")

    def test_crop_rotate_and_dropped_mixed_import(self):
        img = Image.new("RGB", (240, 160), (140, 110, 90))
        rot90 = grade_image(img, {"rotate": 90})
        self.assertEqual(rot90.size, (160, 240))
        sq = grade_image(img, {"rotate": 90, "cropAspect": "1:1"})
        self.assertEqual(sq.size, (160, 160))
        wide = grade_image(img, {"cropAspect": "16:9"})
        self.assertEqual(wide.width, 240)
        self.assertEqual(wide.height, 135)

        photo_path = self.tmp / "drop_shot.jpg"
        img.save(photo_path)
        lut_path = self.tmp / "drop_look.xmp"
        self.service.export(self.mono, lut_path, 16)
        bridge = StudioBridge(ROOT, self.tmp / "library")
        res = bridge.import_dropped_paths([str(photo_path), str(lut_path)])
        self.assertTrue(res["ok"], res)
        self.assertEqual(res["data"]["addedCount"], 1)
        self.assertEqual(res["data"]["lutsAdded"], 1)
        self.assertEqual(len(res["data"]["photos"]), 1)
        pid = res["data"]["photos"][0]["id"]
        rem = bridge.remove_photos([pid])
        self.assertTrue(rem["ok"], rem)
        self.assertEqual(len(rem["data"]["photos"]), 0)

    def test_split_tone_halation_aberration_flip_recipes_prefs_and_batch_convert(self):
        img = Image.new("RGB", (180, 120), (40, 40, 40))
        for y in range(20, 60):
            for x in range(10, 50):
                img.putpixel((x, y), (245, 240, 230))
        fx = grade_image(img, {
            "splitHiHue": 42, "splitHiSat": 0.6,
            "splitShHue": 205, "splitShSat": 0.5,
            "halation": 0.7, "aberration": 0.6,
            "flipH": True,
        })
        self.assertEqual(fx.size, (180, 120))
        # Bright square flipped from left (x=10..50) to right (x=130..170)
        self.assertGreater(fx.getpixel((150, 40))[0], 180)

        # Export max_edge + strip EXIF
        src = self.tmp / "big_exif.jpg"
        big = Image.new("RGB", (1200, 800), (120, 100, 80))
        ex = big.getexif()
        ex[271] = "FUJIFILM"
        ex[272] = "X-T5"
        big.save(src, format="JPEG", exif=ex)
        out_strip = self.tmp / "stripped.jpg"
        from photo_grader import export_graded_photo
        res = export_graded_photo(src, out_strip, {}, max_edge=600, keep_exif=False)
        self.assertEqual((res.width, res.height), (600, 400))
        self.assertEqual(extract_exif_meta(out_strip)["camera"], "")

        # Bridge preferences, recipes, clear_lut, and batch CUBE -> XMP convert
        bridge = StudioBridge(ROOT, self.tmp / "library")
        p_res = bridge.update_preferences({"exportQuality": 88, "exportMaxEdge": 2048, "keepExif": False, "defaultSignature": "HaoWen"})
        self.assertTrue(p_res["ok"], p_res)
        self.assertEqual(StudioBridge(ROOT, self.tmp / "library").state()["data"]["preferences"]["defaultSignature"], "HaoWen")

        r_save = bridge.save_recipe("Night Film", "", {"exposure": 0.2, "halation": 0.5, "border": "cinema"})
        self.assertTrue(r_save["ok"] and len(r_save["data"]) == 1)
        rid = r_save["data"][0]["id"]
        r_del = bridge.delete_recipe(rid)
        self.assertTrue(r_del["ok"] and len(r_del["data"]) == 0)

        clr = bridge.clear_lut()
        self.assertTrue(clr["ok"] and clr["data"]["selected"] is None)

        out_luts = self.tmp / "batch_luts"
        c1 = ROOT / "built_in_luts" / "Fuji_Astia_Soft.cube"
        c2 = ROOT / "built_in_luts" / "Fuji_Velvia_Vivid.cube"
        bridge._window = FakeWindow((str(c1), str(c2)), (str(out_luts),))
        conv = bridge.batch_convert_luts(16, "Profiles", "Batch")
        self.assertTrue(conv["ok"], conv)
        self.assertEqual(conv["data"]["count"], 2)
        self.assertEqual(len(list(out_luts.glob("*.xmp"))), 2)

    def test_hsl_selective_color_and_bake_recipe_to_xmp_and_cube(self):
        # Pure orange (skin-like) brightens with hslOrangeL while neutral gray stays untouched
        orange = Image.new("RGB", (32, 32), (220, 130, 60))
        gray = Image.new("RGB", (32, 32), (128, 128, 128))
        o_lifted = grade_image(orange, {"hslOrangeL": 0.8})
        g_lifted = grade_image(gray, {"hslOrangeL": 0.8})
        self.assertGreater(o_lifted.getpixel((16, 16))[0], orange.getpixel((16, 16))[0] + 10)
        self.assertLessEqual(abs(g_lifted.getpixel((16, 16))[0] - 128), 2)

        # Bake grading + LUT into brand-new .XMP and .CUBE files and verify both load back cleanly
        bridge = StudioBridge(ROOT, self.tmp / "library")
        out_xmp = self.tmp / "baked_look.xmp"
        out_cube = self.tmp / "baked_look.cube"
        bridge._window = FakeWindow((str(out_xmp),), (str(out_cube),))
        res_xmp = bridge.export_recipe_lut({"exposure": 0.2, "hslBlueL": -0.4, "fade": 0.2}, "xmp", 17)
        self.assertTrue(res_xmp["ok"], res_xmp)
        self.assertEqual(self.service.load_lut(out_xmp).size, 17)

        res_cube = bridge.export_recipe_lut({"exposure": 0.2, "hslBlueL": -0.4, "fade": 0.2}, "cube", 17)
        self.assertTrue(res_cube["ok"], res_cube)
        self.assertEqual(self.service.load_lut(out_cube).size, 17)

    def test_centered_window_rect_fits_screen(self):
        from window_chrome import get_centered_window_rect
        x, y, w, h = get_centered_window_rect(1440, 860)
        self.assertGreaterEqual(w, 960)
        self.assertGreaterEqual(h, 640)
        if x is not None:
            self.assertGreaterEqual(x, 0)
            self.assertGreaterEqual(y, 0)

    def test_encode_lut_rgba8_matches_dimensions(self):
        size, raw = encode_lut_rgba8(self.mono)
        self.assertEqual(size, self.mono.size)
        self.assertEqual(len(raw), size ** 3 * 4)
        self.assertEqual(raw[3], 255)

    def test_batch_import_and_full_res_batch_export_via_bridge(self):
        p1 = self.tmp / "portrait_one.png"
        p2 = self.tmp / "landscape_two.jpg"
        Image.new("RGB", (600, 900), (180, 90, 60)).save(p1)
        Image.new("RGB", (1000, 650), (50, 120, 200)).save(p2)
        out_dir = self.tmp / "exported"

        bridge = StudioBridge(ROOT, self.tmp / "library")
        bridge._window = FakeWindow((str(p1), str(p2)), (str(out_dir),))

        imported = bridge.import_photos(True)
        self.assertTrue(imported["ok"], imported)
        self.assertEqual(imported["data"]["addedCount"], 2)
        photos = imported["data"]["photos"]
        self.assertEqual(len(photos), 2)

        # Export batch with distinct recipes per photo
        recipes = [
            {"photoId": photos[0]["id"], "lutId": "builtin:Fuji_Monochrome.cube",
             "params": normalize_params({"strength": 1.0, "exposure": 0.3})},
            {"photoId": photos[1]["id"], "lutId": "builtin:Fuji_Velvia_Vivid.cube",
             "params": normalize_params({"strength": 0.8, "contrast": 0.25, "vignette": 0.4})},
        ]
        exported = bridge.export_batch(recipes, fmt="jpg", quality=92)
        self.assertTrue(exported["ok"], exported)
        self.assertEqual(exported["data"]["count"], 2)
        files = [Path(f) for f in exported["data"]["files"]]
        self.assertTrue(all(f.is_file() for f in files))
        # Verify full original dimensions were preserved (portrait & landscape!)
        with Image.open(files[0]) as im0, Image.open(files[1]) as im1:
            self.assertEqual(im0.size, (600, 900))
            self.assertEqual(im1.size, (1000, 650))

    def test_raw_detection_mocked_decode_and_exif_export(self):
        from io import BytesIO
        from unittest import mock
        import numpy as np
        from photo_grader import export_graded_photo, is_raw_path, is_raw_supported, load_photo_image, _load_font

        self.assertTrue(is_raw_supported())
        for ext in (".RAF", ".arw", ".CR3", ".nef", ".dng", ".rw2", ".orf"):
            self.assertTrue(is_raw_path(f"sample{ext}"))
        self.assertFalse(is_raw_path("sample.jpg"))
        self.assertIsNotNone(_load_font(18, bold=True, mono=False))

        # Verify pywebview file dialog filter accepts PHOTO_DIALOG_FILTER
        from webview.util import parse_file_type
        from web_studio import PHOTO_DIALOG_FILTER
        for filt in PHOTO_DIALOG_FILTER:
            desc, exts = parse_file_type(filt)
            self.assertTrue(desc)
            self.assertIn("*.jpg", exts)
            self.assertIn("*.raf", exts)

        # Build a tiny JPEG thumb with EXIF camera model to simulate RAW embedded preview
        thumb_buf = BytesIO()
        sample_im = Image.new("RGB", (64, 48), (120, 150, 180))
        exif = sample_im.getexif()
        exif[271] = "FUJIFILM"
        exif[272] = "X-T5"
        sample_im.save(thumb_buf, format="JPEG", exif=exif.tobytes())
        thumb_bytes = thumb_buf.getvalue()

        fake_rgb = np.full((120, 160, 3), (100, 140, 180), dtype=np.uint8)
        raw_path = self.tmp / "DSCF0001.RAF"
        raw_path.write_bytes(b"FAKE_RAW_HEADER")
        out_jpg = self.tmp / "DSCF0001_out.jpg"

        class FakeRawCtx:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def postprocess(self, **kwargs):
                self.kwargs = kwargs
                return fake_rgb

            def extract_thumb(self):
                return mock.Mock(format=rawpy_mod.ThumbFormat.JPEG, data=thumb_bytes)

        import rawpy as rawpy_mod
        with mock.patch.object(rawpy_mod, "imread", return_value=FakeRawCtx()):
            decoded = load_photo_image(raw_path, full_res=False)
            self.assertEqual(decoded.size, (160, 120))
            res = export_graded_photo(raw_path, out_jpg, {"exposure": 0.1}, keep_exif=True)
            self.assertTrue(res.output_path.is_file())
            self.assertEqual((res.width, res.height), (160, 120))
            with Image.open(out_jpg) as saved:
                saved_exif = saved.getexif()
                self.assertEqual(saved_exif.get(272), "X-T5")

    def test_update_checker_parsing_fallback_offline_and_ignore(self):
        from unittest import mock
        import json
        import urllib.error
        from web_studio import APP_VERSION, _parse_version_tuple, fetch_latest_release_info, fetch_notices

        self.assertEqual(APP_VERSION, "3.1.0")
        self.assertGreater(_parse_version_tuple("v3.2.0"), _parse_version_tuple("3.1.0"))
        self.assertEqual(_parse_version_tuple("v3.1.0"), _parse_version_tuple("3.1.0"))

        # Simulate website version.json format
        payload = json.dumps({
            "version": "3.2.0",
            "releaseUrl": "https://github.com/OwenWhw/CUBE-to-XMP/releases/tag/v3.2.0",
            "notes": "Test update notes",
        }).encode("utf-8")

        class FakeResp:
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self): return payload

        with mock.patch("urllib.request.urlopen", return_value=FakeResp()):
            info = fetch_latest_release_info(urls=("https://example.com/version.json",))
            self.assertEqual(info["version"], "3.2.0")

        bridge = StudioBridge(ROOT, self.tmp / "library")
        with mock.patch("web_studio.fetch_latest_release_info", return_value={
            "version": "3.2.0",
            "releaseUrl": "https://github.com/OwenWhw/CUBE-to-XMP/releases/tag/v3.2.0",
            "notes": "New features",
        }), mock.patch("web_studio.fetch_notices", return_value=[]):
            res = bridge.check_updates(force=False)
            self.assertTrue(res["ok"])
            self.assertTrue(res["data"]["hasUpdate"])
            self.assertFalse(res["data"]["ignored"])

            bridge.update_preferences({"ignoredUpdateVersion": "3.2.0"})
            res_ignored = bridge.check_updates(force=False)
            self.assertTrue(res_ignored["data"]["ignored"])
            res_forced = bridge.check_updates(force=True)
            self.assertFalse(res_forced["data"]["ignored"])

        # Offline silent mode never errors
        with mock.patch("web_studio.fetch_latest_release_info", side_effect=RuntimeError("timeout")), \
                mock.patch("web_studio.fetch_notices", return_value=[]):
            res_off = bridge.check_updates(force=False)
            self.assertTrue(res_off["ok"])
            self.assertTrue(res_off["data"]["offline"])
            res_off_force = bridge.check_updates(force=True)
            self.assertFalse(res_off_force["ok"])

        # Notices feed: invalid entries dropped, non-http links stripped
        notice_payload = json.dumps({"notices": [
            {"id": "bad-link", "title": "Hi", "body": "There", "url": "javascript:alert(1)"},
            {"title": "No id", "body": "skip me"},
            {"id": "n1", "title": "T1", "body": "B1", "url": "https://example.com/a"},
            "not-an-object",
            {"id": "n2", "title": "", "body": "", "url": ""},
        ]}).encode("utf-8")

        class FakeNoticeResp:
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self): return notice_payload

        with mock.patch("urllib.request.urlopen", return_value=FakeNoticeResp()):
            notices = fetch_notices(urls=("https://example.com/notices.json",))
            self.assertEqual([n["id"] for n in notices], ["bad-link", "n1"])
            self.assertEqual(notices[0]["url"], "")
            self.assertEqual(notices[1]["url"], "https://example.com/a")
        with mock.patch("urllib.request.urlopen", side_effect=urllib.error.URLError("offline")):
            self.assertEqual(fetch_notices(urls=("https://example.com/missing.json",)), [])

        # check_updates payload carries notices alongside the update info
        sample_notice = {"id": "n1", "title": "T1", "body": "B1", "url": ""}
        with mock.patch("web_studio.fetch_latest_release_info", return_value={
            "version": "3.1.0",
            "releaseUrl": "https://github.com/OwenWhw/CUBE-to-XMP/releases/tag/v3.1.0",
            "notes": "",
        }), mock.patch("web_studio.fetch_notices", return_value=[sample_notice]):
            res = bridge.check_updates(force=False)
            self.assertEqual(res["data"]["notices"], [sample_notice])

    def test_update_direct_download_pipeline(self):
        from unittest import mock
        import sys
        import time
        from threading import Event
        from web_studio import _download_file, _select_release_asset

        assets = [
            {"name": "CUBE-TO-XMP-v3.2.0-windows-x64.zip", "browser_download_url": "https://example.com/win.zip", "size": 111},
            {"name": "CUBE-TO-XMP-v3.2.0-macos-arm64.zip", "browser_download_url": "https://example.com/mac-arm.zip", "size": 222},
            {"name": "CUBE-TO-XMP-v3.2.0-macos-x64.zip", "browser_download_url": "https://example.com/mac-x64.zip", "size": 333},
            {"name": "CUBE-TO-XMP-v3.2.0-linux-x64.zip", "browser_download_url": "https://example.com/linux.zip", "size": 444},
            {"name": "CUBE-TO-XMP-v3.2.0-windows-x64.zip.sha256", "browser_download_url": "https://example.com/win.zip.sha256", "size": 90},
        ]
        with mock.patch("web_studio.platform.machine", return_value="arm64"), \
                mock.patch.object(sys, "platform", "darwin"):
            picked = _select_release_asset(assets, "3.2.0")
            self.assertEqual(picked["name"], "CUBE-TO-XMP-v3.2.0-macos-arm64.zip")
        with mock.patch("web_studio._release_asset_suffix", return_value="windows-x64"):
            picked = _select_release_asset(assets, "3.2.0")
            self.assertEqual(picked["size"], 111)
            checksum = _select_release_asset(assets, "3.2.0", ext=".zip.sha256")
            self.assertEqual(checksum["url"], "https://example.com/win.zip.sha256")
        self.assertIsNone(_select_release_asset([], "3.2.0"))
        self.assertIsNone(_select_release_asset(None, "3.2.0"))

        class FakeDownloadResp:
            headers = {"Content-Length": "8"}

            def __init__(self):
                self._buf = b"abcdefgh"
                self._pos = 0

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self, n=-1):
                chunk = self._buf[self._pos:self._pos + n]
                self._pos += len(chunk)
                return chunk

        dest = self.tmp / "asset.zip"
        seen = []
        with mock.patch("urllib.request.urlopen", return_value=FakeDownloadResp()):
            total = _download_file("https://example.com/a.zip", dest,
                                   on_progress=lambda d, t: seen.append((d, t)))
        self.assertEqual(total, 8)
        self.assertEqual(dest.read_bytes(), b"abcdefgh")
        self.assertEqual(seen[-1], (8, 8))

        cancel = Event()
        cancel.set()
        with mock.patch("urllib.request.urlopen", return_value=FakeDownloadResp()):
            with self.assertRaises(InterruptedError):
                _download_file("https://example.com/a.zip", self.tmp / "no.zip", cancel_event=cancel)

        bridge = StudioBridge(ROOT, self.tmp / "library2")
        fake_home = self.tmp / "home"
        with mock.patch("web_studio.fetch_latest_release_info", return_value={
                "version": "3.2.0",
                "releaseUrl": "https://example.com/releases",
                "notes": "",
                "downloadUrl": "https://example.com/CUBE-TO-XMP-v3.2.0-windows-x64.zip",
                "assetName": "CUBE-TO-XMP-v3.2.0-windows-x64.zip",
                "assetSize": 8,
                "checksumUrl": ""}), \
             mock.patch("urllib.request.urlopen", return_value=FakeDownloadResp()), \
             mock.patch.object(Path, "home", return_value=fake_home):
            started = bridge.download_latest_update()
            self.assertTrue(started["ok"])
            state = {}
            deadline = time.time() + 5
            while time.time() < deadline:
                state = bridge.update_download_state()["data"]
                if state["status"] in ("done", "error", "cancelled"):
                    break
                time.sleep(0.05)
            self.assertEqual(state["status"], "done")
            saved = fake_home / "Downloads" / "CUBE-TO-XMP-v3.2.0-windows-x64.zip"
            self.assertEqual(saved.read_bytes(), b"abcdefgh")
            self.assertFalse(Path(str(saved) + ".part").exists())

    def test_perspective_straighten_stretch_and_custom_crop(self):
        # Solid bright image to verify zero black borders after perspective & straighten
        img = Image.new("RGB", (400, 300), (200, 160, 120))
        persp = grade_image(img, {"perspV": 0.6, "perspH": -0.4})
        self.assertEqual(persp.size, (400, 300))
        for px in (persp.getpixel((0, 0)), persp.getpixel((399, 0)), persp.getpixel((0, 299)), persp.getpixel((399, 299))):
            self.assertGreater(px[0], 170)

        rot = grade_image(img, {"straighten": 15.0})
        self.assertLess(rot.width, 400)
        self.assertLess(rot.height, 300)
        for px in (rot.getpixel((0, 0)), rot.getpixel((rot.width - 1, 0)), rot.getpixel((0, rot.height - 1)), rot.getpixel((rot.width - 1, rot.height - 1))):
            self.assertGreater(px[0], 170)

        stretched = grade_image(img, {"aspectStretch": 0.4})
        self.assertGreater(stretched.width, 400)
        self.assertLess(stretched.height, 300)

        custom = grade_image(img, {"cropAspect": "custom", "cropX": 0.1, "cropY": 0.2, "cropW": 0.5, "cropH": 0.5})
        self.assertEqual(custom.size, (200, 150))

        # Clamp crop box inside [0, 1] x [0, 1]
        from photo_grader import normalize_params
        clamped = normalize_params({"cropX": 0.8, "cropY": 0.7, "cropW": 0.5, "cropH": 0.6})
        self.assertLessEqual(clamped["cropX"] + clamped["cropW"], 1.0001)
        self.assertLessEqual(clamped["cropY"] + clamped["cropH"], 1.0001)

        # XPAN 65:24 ratio
        xpan = grade_image(img, {"cropAspect": "65:24"})
        self.assertAlmostEqual(xpan.width / xpan.height, 65.0 / 24.0, delta=0.05)


if __name__ == "__main__":
    unittest.main()

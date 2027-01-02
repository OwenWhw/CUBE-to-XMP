"""WebView2 desktop shell and typed bridge to the local conversion & photo grading service."""
import base64
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import sys
import tempfile
from threading import Event, RLock, Thread
import time
import urllib.error
import urllib.request
import uuid
import webbrowser

from PIL import Image
import webview

from conversion_service import ConversionService, LutDocument
from lut_library import LutLibrary
from photo_grader import (
    PHOTO_EXTS,
    analyze_photo_auto_grade,
    bake_recipe_to_samples,
    copy_image_to_clipboard,
    create_lut_swatch_card,
    encode_lut_rgba8,
    export_batch_photos,
    export_graded_photo,
    extract_exif_meta,
    grade_image,
    is_raw_path,
    is_raw_supported,
    normalize_params,
)
from window_chrome import (
    color_webview_frame,
    get_centered_window_rect,
    prepare_webview_open,
    reveal_webview_window,
)

ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
APP_VERSION = "3.1.0"
UPDATE_FEED_URLS = (
    "https://owenwhw.github.io/CUBE-to-XMP/version.json",
    "https://api.github.com/repos/OwenWhw/CUBE-to-XMP/releases/latest",
)
RELEASES_PAGE_URL = "https://github.com/OwenWhw/CUBE-to-XMP/releases/latest"
PREVIEW_CACHE_LIMIT = 16
PHOTO_DIALOG_FILTER = (
    "Photos and RAW (*.jpg;*.jpeg;*.png;*.tif;*.tiff;*.bmp;*.webp;*.raf;*.arw;*.cr2;*.cr3;*.nef;*.nrw;*.dng;*.rw2;*.orf;*.pef;*.srw)",
)


def _parse_version_tuple(text):
    clean = str(text or "").strip().lstrip("vV")
    parts = []
    for seg in clean.split("."):
        match = re.match(r"(\d+)", seg)
        if not match:
            break
        parts.append(int(match.group(1)))
    return tuple(parts) if parts else (0,)


def _release_asset_suffix():
    machine = platform.machine().lower()
    if sys.platform.startswith("win"):
        return "windows-x64"
    if sys.platform == "darwin":
        return "macos-arm64" if machine in ("arm64", "aarch64") else "macos-x64"
    return "linux-x64"


def _select_release_asset(assets, version, ext=".zip"):
    if not isinstance(assets, list):
        return None
    suffix = _release_asset_suffix()
    exact_name = f"CUBE-TO-XMP-v{version}-{suffix}{ext}"
    fallback = None
    for asset in assets:
        if not isinstance(asset, dict):
            continue
        name = str(asset.get("name") or "").strip()
        url = str(asset.get("browser_download_url") or "").strip()
        if not name or not url.startswith(("https://", "http://")):
            continue
        try:
            size = int(asset.get("size") or 0)
        except (TypeError, ValueError):
            size = 0
        candidate = {"name": name, "url": url, "size": size}
        if name == exact_name:
            return candidate
        if fallback is None and name.endswith(f"-{suffix}{ext}"):
            fallback = candidate
    return fallback


def _release_download_fields(data, version):
    fields = {"downloadUrl": "", "assetName": "", "assetSize": 0, "checksumUrl": ""}
    asset = _select_release_asset(data.get("assets"), version)
    if asset:
        fields.update(downloadUrl=asset["url"], assetName=asset["name"], assetSize=asset["size"])
    else:
        direct = str(data.get("downloadUrl") or "").strip()
        if direct.startswith(("https://", "http://")):
            try:
                size = int(data.get("assetSize") or 0)
            except (TypeError, ValueError):
                size = 0
            fields.update(downloadUrl=direct,
                          assetName=str(data.get("assetName") or "").strip(), assetSize=size)
    checksum = _select_release_asset(data.get("assets"), version, ext=".zip.sha256")
    if checksum:
        fields["checksumUrl"] = checksum["url"]
    return fields


def _download_file(url, dest, total_hint=0, on_progress=None, cancel_event=None, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": f"CUBE-TO-XMP/{APP_VERSION}"})
    downloaded = 0
    with urllib.request.urlopen(req, timeout=timeout) as resp, open(dest, "wb") as fh:
        total = total_hint or 0
        headers = getattr(resp, "headers", None)
        if headers is not None:
            try:
                total = int(headers.get("Content-Length") or 0) or total
            except (TypeError, ValueError):
                pass
        while True:
            if cancel_event is not None and cancel_event.is_set():
                raise InterruptedError("download cancelled")
            chunk = resp.read(256 * 1024)
            if not chunk:
                break
            fh.write(chunk)
            downloaded += len(chunk)
            if on_progress:
                on_progress(downloaded, total)
    return downloaded


def _verify_sha256(path, checksum_url):
    if not checksum_url:
        return True
    req = urllib.request.Request(checksum_url, headers={"User-Agent": f"CUBE-TO-XMP/{APP_VERSION}"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        expected = resp.read().decode("utf-8", "ignore").split()[0].lower()
    if len(expected) != 64 or any(c not in "0123456789abcdef" for c in expected):
        return True
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        while True:
            chunk = fh.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest() == expected


def fetch_latest_release_info(urls=UPDATE_FEED_URLS, timeout=5.0):
    """Fetch latest release metadata from website version.json first, GitHub API as fallback."""
    last_err = None
    for url in urls:
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": f"CUBE-TO-XMP/{APP_VERSION}", "Accept": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            if not isinstance(data, dict):
                continue
            raw_ver = data.get("version") or data.get("tag_name") or ""
            ver = str(raw_ver).strip().lstrip("vV")
            if not ver:
                continue
            release_url = str(data.get("releaseUrl") or data.get("html_url") or RELEASES_PAGE_URL).strip()
            if not (release_url.startswith("https://") or release_url.startswith("http://")):
                release_url = RELEASES_PAGE_URL
            notes = str(data.get("notes") or data.get("body") or "").strip()
            return {
                "version": ver,
                "releaseUrl": release_url,
                "notes": notes[:1200],
                "source": url,
                **_release_download_fields(data, ver),
            }
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
            last_err = exc
            continue
    raise RuntimeError(f"无法连接到更新服务器：{last_err}" if last_err else "无法获取更新信息。")


NOTICE_FEED_URLS = (
    "https://raw.githubusercontent.com/OwenWhw/CUBE-to-XMP/main/website/notices.json",
    "https://owenwhw.github.io/CUBE-to-XMP/notices.json",
)


def fetch_notices(urls=NOTICE_FEED_URLS, timeout=5.0):
    """Best-effort announcement feed; returns [] when every source fails."""
    for url in urls:
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": f"CUBE-TO-XMP/{APP_VERSION}", "Accept": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except Exception:
            continue
        if not isinstance(data, dict) or not isinstance(data.get("notices"), list):
            continue
        cleaned = []
        for item in data["notices"]:
            if not isinstance(item, dict):
                continue
            notice_id = str(item.get("id") or "").strip()[:80]
            title = str(item.get("title") or "").strip()[:80]
            body = str(item.get("body") or "").strip()[:200]
            if not notice_id or not (title or body):
                continue
            link = str(item.get("url") or "").strip()
            if link and not link.startswith(("https://", "http://")):
                link = ""
            cleaned.append({"id": notice_id, "title": title, "body": body, "url": link})
        return cleaned[-5:]
    return []


def open_local_folder(folder):
    if sys.platform == "win32":
        os.startfile(str(folder))
    else:
        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(folder)],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def image_data(image, maximum=(2560, 1920), quality=92):
    if image.width > maximum[0] or image.height > maximum[1]:
        preview = image.copy()
        preview.thumbnail(maximum, Image.Resampling.LANCZOS)
    else:
        preview = image
    output = BytesIO()
    preview.save(output, format="JPEG", quality=quality)
    return "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode("ascii")


class StudioBridge:
    def __init__(self, root=ROOT, data_root=None):
        self._root = Path(root)
        self._service = ConversionService()
        self._library = LutLibrary(self._root, data_root, self._service)
        self._settings_path = self._library.data_root.parent / "settings.json"
        self._onboarding_path = self._library.data_root.parent / "onboarding.json"
        self._prefs_path = self._library.data_root.parent / "preferences.json"
        self._recipes_path = self._library.data_root.parent / "recipes.json"
        self._settings = self._load_settings()
        self._onboarding_done = self._load_onboarding_done()
        self._prefs = self._load_preferences()
        self._recipes = self._load_recipes()
        self._update_download = {"status": "idle", "downloaded": 0, "total": 0,
                                 "path": "", "assetName": "", "error": ""}
        self._update_cancel = Event()
        self._lock = RLock()
        self._cache_lock = RLock()
        self._window = None
        # Internal editorial LUT color-science swatch card when no user photo is loaded
        self._swatch_thumb = create_lut_swatch_card(750, 500)
        self._photo_gen = 0
        self._photos = []
        self._active_photo_id = None
        self._photo = None
        self._thumbnail_photo = self._swatch_thumb
        self._photo_name = ""
        self._original_data = ""
        self._selected = None
        self._document = None
        self._after_data = ""
        self._initialized_default = False
        self._history = []
        self._thumbnails = {}
        self._preview_cache = OrderedDict()
        self._lut_rgba_cache = {}

    def _make_photo_entry(self, path):
        path = Path(path).resolve()
        photo = self._service.load_photo(path)
        thumb = image_data(photo, (480, 360), 86)
        original = image_data(photo)
        exif = extract_exif_meta(path)
        return {
            "id": uuid.uuid4().hex[:12],
            "path": path,
            "name": path.name,
            "image": photo,
            "thumb": thumb,
            "original": original,
            "exif": exif,
            "isRaw": is_raw_path(path),
            "width": photo.width,
            "height": photo.height,
        }

    def _clear_active_photo(self):
        self._active_photo_id = None
        self._photo = None
        self._thumbnail_photo = self._swatch_thumb
        self._photo_name = ""
        self._original_data = ""
        self._after_data = ""
        self._photo_gen += 1
        with self._cache_lock:
            self._preview_cache.clear()
        self._thumbnails.clear()

    def _activate_photo_entry(self, entry, clear_lut_thumbs=True):
        self._active_photo_id = entry["id"]
        self._photo = entry["image"]
        self._thumbnail_photo = self._make_thumbnail_photo(entry["image"])
        self._photo_name = entry["name"]
        self._original_data = entry["original"]
        self._photo_gen += 1
        with self._cache_lock:
            self._preview_cache.clear()
        if clear_lut_thumbs:
            self._thumbnails.clear()
        if self._document is not None and self._selected is not None:
            selected_item = self._library.get(self._selected)
            self._after_data = (self._get_cached_preview(selected_item)
                                if selected_item else image_data(self._service.preview(self._photo, self._document)))
        else:
            self._after_data = self._original_data

    @staticmethod
    def _make_thumbnail_photo(photo):
        thumbnail = photo.copy()
        thumbnail.thumbnail((800, 500), Image.Resampling.LANCZOS)
        return thumbnail

    def _load_settings(self):
        defaults = {"language": "zh", "theme": "light", "motion": True}
        try:
            saved = json.loads(self._settings_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return defaults
        if not isinstance(saved, dict):
            return defaults
        return {key: saved.get(key) if saved.get(key) in choices else value
                for key, value, choices in (("language", "zh", ("zh", "zh-TW", "en", "ja", "ko")),
                                             ("theme", "light", ("light", "dark")),
                                             ("motion", True, (True, False)))}

    def update_settings(self, changes):
        def action():
            if not isinstance(changes, dict):
                raise ValueError("无效的设置内容。")
            allowed = {"language": ("zh", "zh-TW", "en", "ja", "ko"), "theme": ("light", "dark"),
                       "motion": (True, False)}
            for key, value in changes.items():
                if key not in allowed or value not in allowed[key] or (key == "motion" and not isinstance(value, bool)):
                    raise ValueError("无效的设置内容。")
            updated = {**self._settings, **changes}
            self._settings_path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8",
                     dir=self._settings_path.parent, prefix=".settings-", suffix=".tmp",
                     delete=False) as stream:
                temporary = Path(stream.name)
                json.dump(updated, stream, ensure_ascii=False, indent=2)
            try:
                os.replace(temporary, self._settings_path)
            finally:
                temporary.unlink(missing_ok=True)
            self._settings = updated
            if "theme" in changes and self._window is not None:
                color_webview_frame(self._window, updated["theme"])
            return updated.copy()
        return self._reply(action)

    def _load_onboarding_done(self):
        try:
            saved = json.loads(self._onboarding_path.read_text(encoding="utf-8"))
            return bool(isinstance(saved, dict) and saved.get("done"))
        except (OSError, ValueError):
            return False

    def set_onboarding_done(self, done=True):
        def action():
            value = bool(done)
            self._onboarding_path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8",
                     dir=self._onboarding_path.parent, prefix=".onboarding-", suffix=".tmp",
                     delete=False) as stream:
                temporary = Path(stream.name)
                json.dump({"done": value}, stream, ensure_ascii=False, indent=2)
            try:
                os.replace(temporary, self._onboarding_path)
            finally:
                temporary.unlink(missing_ok=True)
            self._onboarding_done = value
            return value
        return self._reply(action)

    def _load_preferences(self):
        defaults = {
            "exportFormat": "jpg",
            "exportQuality": 94,
            "exportMaxEdge": 0,
            "keepExif": True,
            "filenameSuffix": "{lut}",
            "defaultSignature": "",
            "autoCheckUpdates": True,
            "ignoredUpdateVersion": "",
        }
        try:
            saved = json.loads(self._prefs_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return defaults
        if not isinstance(saved, dict):
            return defaults
        if saved.get("exportFormat") in ("jpg", "png"):
            defaults["exportFormat"] = saved["exportFormat"]
        try:
            q = int(saved.get("exportQuality", 94))
            if 75 <= q <= 100:
                defaults["exportQuality"] = q
        except (TypeError, ValueError):
            pass
        if saved.get("exportMaxEdge") in (0, 2048, 4096):
            defaults["exportMaxEdge"] = saved["exportMaxEdge"]
        if isinstance(saved.get("keepExif"), bool):
            defaults["keepExif"] = saved["keepExif"]
        if saved.get("filenameSuffix") in ("{lut}", "graded", ""):
            defaults["filenameSuffix"] = saved["filenameSuffix"]
        if isinstance(saved.get("defaultSignature"), str):
            defaults["defaultSignature"] = " ".join(saved["defaultSignature"].split())[:60]
        if isinstance(saved.get("autoCheckUpdates"), bool):
            defaults["autoCheckUpdates"] = saved["autoCheckUpdates"]
        if isinstance(saved.get("ignoredUpdateVersion"), str):
            defaults["ignoredUpdateVersion"] = saved["ignoredUpdateVersion"].strip().lstrip("vV")[:32]
        return defaults

    def _atomic_write_json(self, path, payload, prefix):
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8",
                 dir=path.parent, prefix=prefix, suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(payload, stream, ensure_ascii=False, indent=2)
        try:
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)

    def update_preferences(self, changes):
        def action():
            if not isinstance(changes, dict):
                raise ValueError("无效的偏好设置。")
            updated = dict(self._prefs)
            if "exportFormat" in changes:
                if changes["exportFormat"] not in ("jpg", "png"):
                    raise ValueError("无效的导出格式。")
                updated["exportFormat"] = changes["exportFormat"]
            if "exportQuality" in changes:
                q = int(changes["exportQuality"])
                updated["exportQuality"] = max(75, min(100, q))
            if "exportMaxEdge" in changes:
                edge = int(changes["exportMaxEdge"])
                if edge not in (0, 2048, 4096):
                    raise ValueError("无效的输出尺寸。")
                updated["exportMaxEdge"] = edge
            if "keepExif" in changes:
                updated["keepExif"] = bool(changes["keepExif"])
            if "filenameSuffix" in changes:
                if changes["filenameSuffix"] not in ("{lut}", "graded", ""):
                    raise ValueError("无效的命名后缀。")
                updated["filenameSuffix"] = changes["filenameSuffix"]
            if "defaultSignature" in changes:
                val = changes["defaultSignature"]
                updated["defaultSignature"] = " ".join(str(val or "").split())[:60]
            if "autoCheckUpdates" in changes:
                updated["autoCheckUpdates"] = bool(changes["autoCheckUpdates"])
            if "ignoredUpdateVersion" in changes:
                updated["ignoredUpdateVersion"] = str(changes["ignoredUpdateVersion"] or "").strip().lstrip("vV")[:32]
            self._atomic_write_json(self._prefs_path, updated, ".prefs-")
            self._prefs = updated
            return updated.copy()
        return self._reply(action)

    def _load_recipes(self):
        try:
            saved = json.loads(self._recipes_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return []
        if not isinstance(saved, list):
            return []
        cleaned = []
        for entry in saved[:24]:
            if isinstance(entry, dict) and isinstance(entry.get("id"), str) and isinstance(entry.get("name"), str):
                cleaned.append({
                    "id": entry["id"],
                    "name": entry["name"][:48],
                    "lutId": entry.get("lutId") or "",
                    "lutName": str(entry.get("lutName") or "")[:48],
                    "params": normalize_params(entry.get("params")),
                    "createdAt": str(entry.get("createdAt") or ""),
                })
        return cleaned

    def save_recipe(self, name, lut_id="", params=None):
        def action():
            clean_name = " ".join(str(name or "").split())[:48]
            if not clean_name:
                raise ValueError("请为配方输入名称。")
            lut_name = ""
            if lut_id:
                item = self._library.get(lut_id)
                if item:
                    lut_name = item.name
            entry = {
                "id": uuid.uuid4().hex[:10],
                "name": clean_name,
                "lutId": lut_id or "",
                "lutName": lut_name,
                "params": normalize_params(params),
                "createdAt": datetime.now().strftime("%Y.%m.%d"),
            }
            self._recipes = [entry, *self._recipes][:24]
            self._atomic_write_json(self._recipes_path, self._recipes, ".recipes-")
            return list(self._recipes)
        return self._reply(action)

    def delete_recipe(self, recipe_id):
        def action():
            self._recipes = [r for r in self._recipes if r["id"] != recipe_id]
            self._atomic_write_json(self._recipes_path, self._recipes, ".recipes-")
            return list(self._recipes)
        return self._reply(action)

    def _reply(self, action):
        try:
            with self._lock:
                return {"ok": True, "data": action()}
        except (OSError, ValueError, RuntimeError) as exc:
            return {"ok": False, "error": str(exc)}

    def _get_lut_table(self, item_id, document):
        if document is None or item_id is None:
            return None
        key = (item_id, id(document))
        with self._cache_lock:
            cached = self._lut_rgba_cache.get(key)
        if cached is not None:
            return cached
        size, raw = encode_lut_rgba8(document)
        payload = {"id": item_id, "size": size, "rgba8": base64.b64encode(raw).decode("ascii")}
        with self._cache_lock:
            if len(self._lut_rgba_cache) >= 32:
                self._lut_rgba_cache.pop(next(iter(self._lut_rgba_cache)))
            self._lut_rgba_cache[key] = payload
        return payload

    def _get_cached_preview(self, item, photo=None, photo_gen=None):
        source_photo = self._photo if photo is None else photo
        if source_photo is None:
            return ""
        gen = self._photo_gen if photo_gen is None else photo_gen
        key = (gen, item.id)
        with self._cache_lock:
            cached = self._preview_cache.get(key)
            if cached is not None:
                self._preview_cache.move_to_end(key)
                return cached
        document = self._service.load_lut(item.path)
        rendered = image_data(self._service.preview(source_photo, document))
        with self._cache_lock:
            if gen == self._photo_gen:
                self._preview_cache[key] = rendered
                self._preview_cache.move_to_end(key)
                while len(self._preview_cache) > PREVIEW_CACHE_LIMIT:
                    self._preview_cache.popitem(last=False)
        return rendered

    def _prewarm_items(self, items, photo, photo_gen):
        def worker():
            for item in items:
                if photo_gen != self._photo_gen:
                    return
                try:
                    doc = self._service.load_lut(item.path)
                    self._get_lut_table(item.id, doc)
                    if photo is not None:
                        self._get_cached_preview(item, photo=photo, photo_gen=photo_gen)
                except (OSError, ValueError, RuntimeError):
                    pass
        Thread(target=worker, daemon=True).start()

    def _ensure_thumbnails(self, items):
        missing = [item for item in items if item.id not in self._thumbnails]
        if not missing:
            return
        thumb_photo = self._thumbnail_photo
        def build(item):
            document = self._service.load_lut(item.path)
            image = self._service.preview(thumb_photo, document)
            return item.id, image_data(image, (800, 500), 90)

        if len(missing) == 1:
            item_id, uri = build(missing[0])
            self._thumbnails[item_id] = uri
            return
        workers = min(4, len(missing))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            for item_id, uri in pool.map(build, missing):
                self._thumbnails[item_id] = uri

    def _ensure_default_selection(self, items):
        if self._initialized_default or self._document is not None or not items:
            return
        self._initialized_default = True
        pins = self._library.pins()
        preferred = next((item for item in items if item.id == "builtin:Fuji_Classic_Negative_NC.cube"), None)
        if preferred is None and pins:
            preferred = next((item for item in items if item.id == pins[0]), None)
        default_item = preferred or next((item for item in items if item.builtin), items[0])
        self._document = self._service.load_lut(default_item.path)
        self._selected = default_item.id
        self._after_data = self._get_cached_preview(default_item)

    def _document_payload(self, items):
        if not self._document:
            return None
        return {
            "title": self._document.title,
            "displayName": next((item.name for item in items if item.id == self._selected),
                                self._document.title.replace("_", " ")),
            "source": self._document.source,
            "target": self._document.target,
            "size": self._document.size,
            "filename": next((item.original_name or item.path.name for item in items
                              if item.id == self._selected), self._document.path.name),
        }

    def _items_payload(self, items):
        return [{**item.public(), "thumbnail": self._thumbnails.get(item.id, "")} for item in items]

    def _photos_payload(self):
        return [
            {"id": p["id"], "name": p["name"], "thumb": p["thumb"],
             "width": p["width"], "height": p["height"],
             "isRaw": bool(p.get("isRaw")),
             "exif": p.get("exif") or {}}
            for p in self._photos
        ]

    def _state(self, include_thumbnails=False):
        items = self._library.items()
        if include_thumbnails:
            self._ensure_thumbnails(items)
        return {
            "items": self._items_payload(items),
            "pins": self._library.pins(),
            "selected": self._selected,
            "document": self._document_payload(items),
            "lutTable": self._get_lut_table(self._selected, self._document),
            "photos": self._photos_payload(),
            "activePhotoId": self._active_photo_id,
            "photoName": self._photo_name,
            "photoGen": self._photo_gen,
            "original": self._original_data,
            "processed": self._after_data,
            "history": self._history,
            "settings": self._settings.copy(),
            "preferences": self._prefs.copy(),
            "recipes": list(self._recipes),
            "onboardingDone": self._onboarding_done,
            "libraryPath": str(self._library.data_root),
            "appVersion": APP_VERSION,
            "rawSupported": is_raw_supported(),
        }

    def state(self):
        def action():
            items = self._library.items()
            self._ensure_default_selection(items)
            payload = self._state(True)
            pin_set = set(payload["pins"])
            warm_targets = [item for item in items if item.id in pin_set and item.id != self._selected]
            if warm_targets:
                self._prewarm_items(warm_targets, self._photo, self._photo_gen)
            return payload
        return self._reply(action)

    def select(self, item_id, light=False, skip_image=False):
        def action():
            items = self._library.items()
            item = next((entry for entry in items if entry.id == item_id), None)
            if item is None:
                raise ValueError("这份 LUT 已不在库中。")
            self._initialized_default = True
            self._document = self._service.load_lut(item.path)
            self._selected = item_id
            lut_table = self._get_lut_table(item_id, self._document)
            if not skip_image and self._photo is not None:
                self._after_data = self._get_cached_preview(item)
            if light:
                return {
                    "selected": self._selected,
                    "document": self._document_payload(items),
                    "lutTable": lut_table,
                    "processed": None if skip_image else self._after_data,
                    "photoGen": self._photo_gen,
                }
            return self._state(True)
        return self._reply(action)

    def clear_lut(self):
        """Deselect current LUT so the user can grade or frame the raw photo directly."""
        def action():
            self._initialized_default = True
            self._selected = None
            self._document = None
            self._after_data = self._original_data
            return {
                "selected": None,
                "document": None,
                "lutTable": None,
                "processed": self._after_data,
                "photoGen": self._photo_gen,
            }
        return self._reply(action)

    def set_pins(self, item_ids):
        def action():
            pins = self._library.set_pins(item_ids)
            items = self._library.items()
            pin_set = set(pins)
            warm_targets = [item for item in items if item.id in pin_set and item.id != self._selected]
            if warm_targets:
                self._prewarm_items(warm_targets, self._photo, self._photo_gen)
            return {"pins": pins}
        return self._reply(action)

    def reset_pins(self):
        def action():
            return {"pins": self._library.reset_pins()}
        return self._reply(action)

    def update_item(self, item_id, name=None, note=None):
        def action():
            if not self._library.update_item(item_id, name=name, note=note):
                raise ValueError("这份 LUT 已不在库中。")
            items = self._library.items()
            return {
                "items": self._items_payload(items),
                "document": self._document_payload(items),
            }
        return self._reply(action)

    def import_luts(self):
        def action():
            paths = self._window.create_file_dialog(webview.FileDialog.OPEN, allow_multiple=True,
                       file_types=("LUT files (*.cube;*.xmp)",))
            if not paths:
                return self._state()
            added = self._library.import_paths(paths)
            if added:
                item = self._library.get(added[-1])
                self._initialized_default = True
                self._document = self._service.load_lut(item.path)
                self._selected = item.id
                self._after_data = self._get_cached_preview(item)
            return self._state(True)
        return self._reply(action)

    def _add_photo_paths(self, paths, append=True):
        existing_paths = {p["path"] for p in self._photos}
        new_paths = []
        seen = set()
        for raw in paths:
            resolved = Path(raw).resolve()
            if resolved.is_file() and resolved.suffix.lower() in PHOTO_EXTS and resolved not in existing_paths and resolved not in seen:
                seen.add(resolved)
                new_paths.append(resolved)
        if not new_paths:
            return {**self._state(False), "addedCount": 0, "addedIds": []}
        workers = min(4, len(new_paths))
        if workers > 1:
            with ThreadPoolExecutor(max_workers=workers) as pool:
                added = list(pool.map(self._make_photo_entry, new_paths))
        else:
            added = [self._make_photo_entry(new_paths[0])]
        had_photos = bool(self._photos)
        if not append:
            self._photos = added
        else:
            self._photos.extend(added)
        if not had_photos or not append or len(added) == 1:
            self._activate_photo_entry(added[0], clear_lut_thumbs=True)
        payload = self._state(True)
        items = self._library.items()
        pin_set = set(payload["pins"])
        warm_targets = [item for item in items if item.id in pin_set and item.id != self._selected]
        if warm_targets:
            self._prewarm_items(warm_targets, self._photo, self._photo_gen)
        return {**payload, "addedCount": len(added), "addedIds": [entry["id"] for entry in added]}

    def choose_photo(self):
        """Single-photo chooser (kept backward compatible for tests)."""
        def action():
            paths = self._window.create_file_dialog(webview.FileDialog.OPEN,
                       file_types=PHOTO_DIALOG_FILTER)
            if not paths:
                return self._state()
            return self._add_photo_paths([paths[0]], append=False)
        return self._reply(action)

    def import_photos(self, append=True):
        """Import one or multiple photos into the Lightroom-style photo library."""
        def action():
            paths = self._window.create_file_dialog(webview.FileDialog.OPEN, allow_multiple=True,
                       file_types=PHOTO_DIALOG_FILTER)
            if not paths:
                return {"cancelled": True}
            return self._add_photo_paths(paths, append=append)
        return self._reply(action)

    def import_photo_folder(self):
        """Import all supported photos inside a chosen folder."""
        def action():
            folders = self._window.create_file_dialog(webview.FileDialog.FOLDER)
            if not folders:
                return {"cancelled": True}
            folder = Path(folders[0]).resolve()
            if not folder.is_dir():
                raise ValueError("所选文件夹不存在。")
            paths = sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in PHOTO_EXTS)
            if not paths:
                raise ValueError("该文件夹中没有可导入的照片文件。")
            return self._add_photo_paths(paths[:120], append=True)
        return self._reply(action)

    def select_photo(self, photo_id):
        def action():
            entry = next((p for p in self._photos if p["id"] == photo_id), None)
            if entry is None:
                raise ValueError("该照片已不在照片库中。")
            if entry["id"] != self._active_photo_id:
                self._activate_photo_entry(entry, clear_lut_thumbs=False)
            return {
                "activePhotoId": self._active_photo_id,
                "photoName": self._photo_name,
                "photoGen": self._photo_gen,
                "original": self._original_data,
                "processed": self._after_data,
                "photos": self._photos_payload(),
            }
        return self._reply(action)

    def remove_photos(self, photo_ids):
        def action():
            ids = photo_ids if isinstance(photo_ids, list) else [photo_ids]
            remove_set = set(ids)
            if not remove_set:
                return self._state(False)
            was_active = self._active_photo_id in remove_set
            self._photos = [p for p in self._photos if p["id"] not in remove_set]
            if not self._photos:
                self._clear_active_photo()
                return self._state(True)
            if was_active:
                self._activate_photo_entry(self._photos[0], clear_lut_thumbs=False)
            return {
                "activePhotoId": self._active_photo_id,
                "photoName": self._photo_name,
                "photoGen": self._photo_gen,
                "original": self._original_data,
                "processed": self._after_data,
                "photos": self._photos_payload(),
            }
        return self._reply(action)

    def remove_photo(self, photo_id):
        return self.remove_photos([photo_id])

    def clear_photos(self):
        def action():
            self._photos = []
            self._clear_active_photo()
            return self._state(True)
        return self._reply(action)

    def auto_grade(self, current_params=None):
        """Analyze current photo luminance, dynamic range, WB, and saturation to suggest edits."""
        def action():
            if self._photo is None:
                raise ValueError("请先导入照片后再使用智能分析。")
            return analyze_photo_auto_grade(self._photo, current_params)
        return self._reply(action)

    def export_photo(self, params=None, fmt=None, quality=None, lut_id=None):
        def action():
            entry = next((p for p in self._photos if p["id"] == self._active_photo_id), None)
            if entry is None:
                raise ValueError("请先导入照片后再导出。")
            use_fmt = fmt if fmt in ("jpg", "png") else self._prefs["exportFormat"]
            use_q = int(quality) if quality is not None else int(self._prefs["exportQuality"])
            ext = ".png" if str(use_fmt).lower() == "png" else ".jpg"
            label = "PNG" if ext == ".png" else "JPEG"
            doc = self._document
            lut_name = None
            if lut_id is not None:
                if lut_id == "":
                    doc = None
                else:
                    item = self._library.get(lut_id)
                    doc = self._service.load_lut(item.path) if item else None
                    lut_name = item.name if item else None
            elif self._selected:
                item = self._library.get(self._selected)
                lut_name = item.name if item else None
            stem = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", Path(entry["name"]).stem).strip(" .") or "photo"
            suffix_pref = self._prefs["filenameSuffix"]
            if suffix_pref == "{lut}" and lut_name:
                tag = "_" + re.sub(r'[<>:"/\\|?*\x00-\x1f\s]+', "_", lut_name).strip("_")
            elif suffix_pref:
                tag = f"_{suffix_pref}" if suffix_pref != "{lut}" else "_graded"
            else:
                tag = ""
            path = self._window.create_file_dialog(webview.FileDialog.SAVE,
                       save_filename=f"{stem}{tag}{ext}",
                       file_types=(f"{label} image (*{ext})",))
            if not path:
                return {"cancelled": True}
            meta = dict(entry.get("exif") or {})
            if lut_name:
                meta["lutName"] = lut_name
            if self._prefs["defaultSignature"]:
                meta["defaultSignature"] = self._prefs["defaultSignature"]
            result = export_graded_photo(
                entry["path"],
                path[0],
                normalize_params(params),
                document=doc,
                quality=use_q,
                meta=meta,
                max_edge=self._prefs["exportMaxEdge"],
                keep_exif=self._prefs["keepExif"],
            )
            record = {
                "path": str(result.output_path),
                "filename": result.output_path.name,
                "source": "PHOTO",
                "target": label,
                "size": f"{result.width}×{result.height}",
                "createdAt": datetime.now().strftime("%H:%M:%S"),
            }
            self._history.insert(0, record)
            return record
        return self._reply(action)

    def export_batch(self, recipes, fmt=None, quality=None, photo_ids=None):
        """Export all or selected photos in the library to a chosen folder at full resolution."""
        def action():
            if not self._photos:
                raise ValueError("照片库中还没有照片。")
            target_photos = (
                [p for p in self._photos if p["id"] in set(photo_ids)]
                if photo_ids else list(self._photos)
            )
            if not target_photos:
                raise ValueError("没有可导出的照片。")
            folder = self._window.create_file_dialog(webview.FileDialog.FOLDER)
            if not folder:
                return {"cancelled": True}
            target_dir = Path(folder[0]).resolve()
            use_fmt = fmt if fmt in ("jpg", "png") else self._prefs["exportFormat"]
            use_q = int(quality) if quality is not None else int(self._prefs["exportQuality"])
            recipe_map = {r.get("photoId"): r for r in (recipes or []) if isinstance(r, dict)}
            jobs = []
            for entry in target_photos:
                rec = recipe_map.get(entry["id"], {})
                lut_id = rec.get("lutId", self._selected)
                doc = None
                lut_name = None
                if lut_id:
                    item = self._library.get(lut_id)
                    if item:
                        doc = self._service.load_lut(item.path)
                        lut_name = item.name
                meta = dict(entry.get("exif") or {})
                if lut_name:
                    meta["lutName"] = lut_name
                if self._prefs["defaultSignature"]:
                    meta["defaultSignature"] = self._prefs["defaultSignature"]
                jobs.append({
                    "path": entry["path"],
                    "params": normalize_params(rec.get("params")),
                    "document": doc,
                    "meta": meta,
                })
            results = export_batch_photos(
                jobs,
                target_dir,
                fmt=use_fmt,
                quality=use_q,
                suffix_tag=self._prefs["filenameSuffix"],
                max_edge=self._prefs["exportMaxEdge"],
                keep_exif=self._prefs["keepExif"],
            )
            label = "PNG" if str(use_fmt).lower() == "png" else "JPEG"
            now = datetime.now().strftime("%H:%M:%S")
            for res in results:
                self._history.insert(0, {
                    "path": str(res.output_path),
                    "filename": res.output_path.name,
                    "source": "BATCH",
                    "target": label,
                    "size": f"{res.width}×{res.height}",
                    "createdAt": now,
                })
            return {
                "count": len(results),
                "folder": str(target_dir),
                "files": [str(res.output_path) for res in results],
            }
        return self._reply(action)

    def batch_convert_luts(self, size=16, group="Profiles", description=""):
        """Batch convert multiple .CUBE <-> .XMP files into a selected output folder."""
        def action():
            sources = self._window.create_file_dialog(
                webview.FileDialog.OPEN,
                allow_multiple=True,
                file_types=("3D LUT files (*.cube;*.xmp)",),
            )
            if not sources:
                return {"cancelled": True}
            folder = self._window.create_file_dialog(webview.FileDialog.FOLDER)
            if not folder:
                return {"cancelled": True}
            out_dir = Path(folder[0]).resolve()
            out_dir.mkdir(parents=True, exist_ok=True)
            converted = []
            for raw_src in sources:
                src_path = Path(raw_src).resolve()
                if not src_path.is_file():
                    continue
                doc = self._service.load_lut(src_path)
                ext = "." + doc.target.lower()
                stem = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", doc.title).strip(" .") or src_path.stem
                target_path = out_dir / f"{stem}{ext}"
                idx = 2
                while target_path.exists():
                    target_path = out_dir / f"{stem}_{idx}{ext}"
                    idx += 1
                res = self._service.export(doc, target_path, int(size), group, description)
                record = {
                    "path": str(res.path),
                    "filename": res.path.name,
                    "source": res.source,
                    "target": res.target,
                    "size": res.size,
                    "createdAt": res.created_at,
                }
                self._history.insert(0, record)
                converted.append(record)
            if not converted:
                raise ValueError("所选文件中没有有效的 CUBE / XMP 文件。")
            return {
                "count": len(converted),
                "folder": str(out_dir),
                "files": [r["path"] for r in converted],
            }
        return self._reply(action)

    def copy_photo_clipboard(self, params=None, lut_id=None):
        """Render active photo with grading + frame and copy directly to Windows clipboard."""
        def action():
            entry = next((p for p in self._photos if p["id"] == self._active_photo_id), None)
            if entry is None:
                raise ValueError("请先导入照片后再复制。")
            doc = self._document
            lut_name = None
            if lut_id is not None:
                if lut_id == "":
                    doc = None
                else:
                    item = self._library.get(lut_id)
                    doc = self._service.load_lut(item.path) if item else None
                    lut_name = item.name if item else None
            elif self._selected:
                item = self._library.get(self._selected)
                lut_name = item.name if item else None
            meta = dict(entry.get("exif") or {})
            if lut_name:
                meta["lutName"] = lut_name
            if self._prefs["defaultSignature"]:
                meta["defaultSignature"] = self._prefs["defaultSignature"]
            rendered = grade_image(entry["image"], normalize_params(params), document=doc, meta=meta)
            copy_image_to_clipboard(rendered)
            return {"width": rendered.width, "height": rendered.height}
        return self._reply(action)

    def export_recipe_lut(self, params=None, target_format="xmp", size=32, lut_id=None,
                          title="", group="Profiles", description=""):
        """Bake current LUT + all color adjustments (exposure/WB/HSL/split-tone/fade) into a new CUBE or XMP."""
        def action():
            fmt = "XMP" if str(target_format).lower() == "xmp" else "CUBE"
            grid = int(size or 32)
            if fmt == "XMP":
                grid = min(32, max(16, grid))
            else:
                grid = min(33, max(16, grid))
            doc = self._document
            base_name = title.strip() if isinstance(title, str) else ""
            if lut_id is not None:
                if lut_id == "":
                    doc = None
                else:
                    item = self._library.get(lut_id)
                    doc = self._service.load_lut(item.path) if item else None
                    if not base_name and item:
                        base_name = f"{item.name}_Custom"
            elif not base_name and doc is not None:
                base_name = f"{doc.title}_Custom"
            base_name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", base_name or "Custom_Grade").strip(" .") or "Custom_Grade"
            ext = ".xmp" if fmt == "XMP" else ".cube"
            path = self._window.create_file_dialog(
                webview.FileDialog.SAVE,
                save_filename=f"{base_name}{ext}",
                file_types=(f"{fmt} LUT (*{ext})",),
            )
            if not path:
                return {"cancelled": True}
            samples = bake_recipe_to_samples(normalize_params(params), document=doc, grid_size=grid)
            # LutDocument.target is opposite of .source, so set source to opposite of desired fmt
            synthetic = LutDocument(
                path=Path(path[0]).resolve().parent / "__baked_grade_recipe__.lut",
                title=Path(path[0]).stem,
                size=grid,
                samples=samples,
                source="CUBE" if fmt == "XMP" else "XMP",
            )
            result = self._service.export(synthetic, path[0], grid, group or "Profiles", description or "")
            record = {
                "path": str(result.path),
                "filename": result.path.name,
                "source": "GRADE",
                "target": fmt,
                "size": result.size,
                "createdAt": result.created_at,
            }
            self._history.insert(0, record)
            return record
        return self._reply(action)

    def export(self, size, group="Profiles", description=""):
        def action():
            if self._document is None:
                raise ValueError("请先选择一份 LUT。")
            suffix = "." + self._document.target.lower()
            proposed_name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", self._document.title).strip(" .") or "LUT"
            path = self._window.create_file_dialog(webview.FileDialog.SAVE,
                       save_filename=proposed_name + suffix,
                       file_types=(self._document.target + " files (*" + suffix + ")",))
            if not path:
                return {"cancelled": True}
            result = self._service.export(self._document, path[0], size, group, description)
            item = {"path": str(result.path), "filename": result.path.name,
                    "source": result.source, "target": result.target,
                    "size": result.size, "createdAt": result.created_at}
            self._history.insert(0, item)
            return item
        return self._reply(action)

    def remove(self, item_id):
        def action():
            if not self._library.remove(item_id):
                raise ValueError("仅能移除已导入的 LUT。")
            if self._selected == item_id:
                self._initialized_default = True
                self._selected = None
                self._document = None
                self._after_data = self._original_data
            self._thumbnails.pop(item_id, None)
            with self._cache_lock:
                self._preview_cache.pop((self._photo_gen, item_id), None)
                for key in [k for k in self._lut_rgba_cache if k[0] == item_id]:
                    self._lut_rgba_cache.pop(key, None)
            return self._state()
        return self._reply(action)

    def import_dropped_paths(self, raw_paths):
        """Import mixed files/folders dropped onto the window (photos and/or CUBE/XMP LUTs)."""
        def action():
            if not isinstance(raw_paths, list) or not raw_paths:
                return {"cancelled": True}
            lut_paths = []
            photo_paths = []
            from_folder = False
            for raw in raw_paths:
                if not isinstance(raw, str) or not raw.strip():
                    continue
                p = Path(raw)
                if p.is_dir():
                    from_folder = True
                    for child in sorted(p.iterdir()):
                        if not child.is_file():
                            continue
                        ext = child.suffix.lower()
                        if ext in (".cube", ".xmp"):
                            lut_paths.append(child)
                        elif ext in PHOTO_EXTS:
                            photo_paths.append(child)
                elif p.is_file():
                    ext = p.suffix.lower()
                    if ext in (".cube", ".xmp"):
                        lut_paths.append(p)
                    elif ext in PHOTO_EXTS:
                        photo_paths.append(p)

            luts_added = 0
            if lut_paths:
                added_luts = self._library.import_paths(lut_paths)
                luts_added = len(added_luts)
                if added_luts:
                    item = self._library.get(added_luts[-1])
                    if item is not None:
                        self._document = self._service.load_lut(item.path)
                        self._selected = item.id
                        self._after_data = self._get_cached_preview(item)
            photos_added = 0
            if photo_paths:
                photo_res = self._add_photo_paths(photo_paths, append=True)
                photos_added = photo_res.get("addedCount", 0)
            if luts_added == 0 and photos_added == 0:
                raise ValueError("未检测到支持的照片或 LUT 文件（支持 JPG/PNG/WebP/TIFF 与 CUBE/XMP）。")
            data = self._state(True)
            data["lutsAdded"] = luts_added
            data["addedCount"] = photos_added
            data["fromFolder"] = from_folder
            return data
        return self._reply(action)

    def open_folder(self, path):
        def action():
            p = Path(path).resolve()
            folder = p if p.is_dir() else p.parent
            if not folder.is_dir():
                raise ValueError("文件夹不存在。")
            open_local_folder(folder)
            return True
        return self._reply(action)

    def open_library_folder(self):
        return self._reply(lambda: open_local_folder(self._library.data_root) or True)

    def check_updates(self, force=False):
        notices = fetch_notices()
        try:
            latest = fetch_latest_release_info()
        except RuntimeError as exc:
            if force:
                return {"ok": False, "error": str(exc)}
            return {"ok": True, "data": {"hasUpdate": False, "offline": True, "currentVersion": APP_VERSION, "error": str(exc), "notices": notices}}
        with self._lock:
            ignored = self._prefs.get("ignoredUpdateVersion", "")
        has_update = _parse_version_tuple(latest["version"]) > _parse_version_tuple(APP_VERSION)
        return {
            "ok": True,
            "data": {
                "hasUpdate": has_update,
                "ignored": bool(has_update and not force and ignored == latest["version"]),
                "currentVersion": APP_VERSION,
                "latestVersion": latest["version"],
                "releaseUrl": latest["releaseUrl"],
                "notes": latest["notes"],
                "notices": notices,
                "downloadUrl": latest.get("downloadUrl") or "",
                "assetName": latest.get("assetName") or "",
                "assetSize": latest.get("assetSize") or 0,
            },
        }

    def _set_update_download(self, **changes):
        with self._lock:
            self._update_download.update(changes)
            return dict(self._update_download)

    def download_latest_update(self):
        with self._lock:
            if self._update_download.get("status") == "downloading":
                return {"ok": True, "data": dict(self._update_download)}
        try:
            latest = fetch_latest_release_info()
        except RuntimeError as exc:
            return {"ok": False, "error": str(exc)}
        url = str(latest.get("downloadUrl") or "")
        if not url.startswith(("https://", "http://")):
            return {"ok": False, "error": "no-direct-asset",
                    "data": {"releaseUrl": latest.get("releaseUrl") or RELEASES_PAGE_URL}}
        asset_name = Path(str(latest.get("assetName") or "CUBE-TO-XMP-update.zip")).name
        dest_dir = Path.home() / "Downloads"
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest = dest_dir / asset_name
        self._update_cancel.clear()
        state = self._set_update_download(status="downloading", downloaded=0,
                                          total=int(latest.get("assetSize") or 0),
                                          path=str(dest), assetName=asset_name, error="")
        Thread(target=self._run_update_download,
               args=(url, dest, str(latest.get("checksumUrl") or "")), daemon=True).start()
        return {"ok": True, "data": state}

    def _run_update_download(self, url, dest, checksum_url):
        part = dest.with_name(dest.name + ".part")
        try:
            def progress(done, total):
                self._set_update_download(downloaded=done, total=total or self._update_download["total"])

            downloaded = _download_file(url, part, total_hint=self._update_download["total"],
                                        on_progress=progress, cancel_event=self._update_cancel)
            if self._update_cancel.is_set():
                raise InterruptedError("download cancelled")
            if not _verify_sha256(part, checksum_url):
                raise RuntimeError("checksum mismatch")
            part.replace(dest)
            self._set_update_download(status="done", downloaded=downloaded,
                                      total=downloaded or self._update_download["total"], error="")
        except InterruptedError:
            part.unlink(missing_ok=True)
            self._set_update_download(status="cancelled", downloaded=0, error="")
        except Exception as exc:
            part.unlink(missing_ok=True)
            self._set_update_download(status="error", error=str(exc))

    def update_download_state(self):
        with self._lock:
            return {"ok": True, "data": dict(self._update_download)}

    def cancel_update_download(self):
        self._update_cancel.set()
        return self.update_download_state()

    def open_downloaded_update(self):
        with self._lock:
            saved = self._update_download.get("path") or ""
        folder = Path(saved).parent if saved else Path.home() / "Downloads"
        return self._reply(lambda: open_local_folder(folder) or True)

    def open_external_url(self, url):
        def action():
            target = str(url or "").strip()
            if not (target.startswith("https://") or target.startswith("http://")):
                raise ValueError("仅支持打开 http/https 链接。")
            webbrowser.open(target)
            return True
        return self._reply(action)

    def window_action(self, command):
        def action():
            if command == "minimize":
                self._window.minimize()
            elif command == "maximize":
                self._window.maximize()
            elif command == "restore":
                self._window.restore()
            elif command == "close":
                self._window.destroy()
            else:
                raise ValueError("Unknown window action")
            return True
        return self._reply(action)


def _watch_frontend(window, frontend_dir):
    def snapshot():
        result = {}
        for path in frontend_dir.rglob("*"):
            if path.is_file():
                try:
                    result[str(path)] = path.stat().st_mtime_ns
                except OSError:
                    pass
        return result

    previous = snapshot()
    while True:
        time.sleep(0.45)
        current = snapshot()
        if current != previous:
            previous = current
            try:
                window.evaluate_js(
                    "Promise.all(['index.html','style.css','gpu_grader.js','app.js'].map(u=>fetch(u,{cache:'reload'})))"
                    ".finally(()=>window.location.reload())"
                )
                print("[DEV] frontend updated -> cache-busted reload", flush=True)
            except Exception:
                return


def _install_native_drop(window, bridge):
    """Enable native Windows Explorer drag-and-drop via pywebview DOMEventHandler."""
    try:
        from webview.dom import DOMEventHandler
    except Exception:
        return

    def on_drop(event):
        try:
            files = (event or {}).get("dataTransfer", {}).get("files") or []
            paths = [f.get("pywebviewFullPath") for f in files if isinstance(f, dict) and f.get("pywebviewFullPath")]
            if not paths:
                return
            res = bridge.import_dropped_paths(paths)
            payload = json.dumps(res, ensure_ascii=False)
            window.evaluate_js(f"window.__onNativeDrop && window.__onNativeDrop({payload})")
        except Exception:
            pass

    try:
        window.dom.document.events.drop += DOMEventHandler(on_drop, True, True)
    except Exception:
        pass


def main(dev=False):
    bridge = StudioBridge()
    x, y, width, height = get_centered_window_rect(1440, 860)
    bg = "#1b1b1a" if bridge._settings.get("theme") == "dark" else "#f5f5f2"
    window = webview.create_window("CUBE TO XMP", str(ROOT / "frontend" / "index.html"),
             js_api=bridge, x=x, y=y, width=width, height=height, min_size=(960, 640),
             resizable=True, frameless=sys.platform != "win32", easy_drag=False,
             shadow=sys.platform == "win32",
             background_color=bg, text_select=True)
    bridge._window = window
    if bridge._settings["motion"]:
        window.events.before_show += prepare_webview_open
    # WinForms applies its border style during Show(), so change it afterwards.
    window.events.shown += lambda *_args: reveal_webview_window(
        window, bridge._settings["motion"], bridge._settings["theme"], center=True)
    window.events.loaded += lambda *_args: _install_native_drop(window, bridge)
    if dev:
        frontend_dir = ROOT / "frontend"
        print(f"[DEV] Hot-reload watching {frontend_dir} (press F12 for DevTools)", flush=True)
        window.events.shown += lambda *_args: Thread(
            target=_watch_frontend, args=(window, frontend_dir), daemon=True
        ).start()
    gui = "edgechromium" if sys.platform == "win32" else "qt" if sys.platform.startswith("linux") else None
    icon = str(ROOT / ("icon.ico" if sys.platform == "win32" else "icon.png"))
    webview.start(gui=gui, icon=icon, debug=dev)


if __name__ == "__main__":
    main()

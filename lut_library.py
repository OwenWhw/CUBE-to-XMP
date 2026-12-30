"""Persistent, app-owned LUT collection with editable metadata and pinned dock."""
from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import uuid

from conversion_service import ConversionService

FILMS = (
    ("Fuji_Astia_Soft.cube", "Astia", "柔和人像"),
    ("Fuji_Classic_Chrome.cube", "Classic Chrome", "克制纪实"),
    ("Fuji_Classic_Negative_NC.cube", "Classic Negative", "复古负片"),
    ("Fuji_Monochrome.cube", "Monochrome", "黑白层次"),
    ("Fuji_Provia_Standard.cube", "Provia", "自然标准"),
    ("Fuji_Velvia_Vivid.cube", "Velvia", "鲜明风景"),
)

MAX_PINNED = 24


def default_library_root():
    if sys.platform == "win32":
        base = Path(os.getenv("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.getenv("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    return base / "CUBE TO XMP" / "Library"


@dataclass(frozen=True)
class LibraryItem:
    id: str
    path: Path
    name: str
    source: str
    size: int
    builtin: bool
    note: str = ""
    original_name: str = ""
    custom_note: bool = False

    def public(self):
        return {"id": self.id, "name": self.name, "source": self.source,
                "size": self.size, "builtin": self.builtin, "note": self.note,
                "customNote": self.custom_note,
                "filename": self.original_name or self.path.name}


class LutLibrary:
    def __init__(self, bundle_root, data_root=None, service=None):
        self.bundle_root = Path(bundle_root)
        default_root = default_library_root()
        self.data_root = (Path(data_root) if data_root else default_root).resolve()
        self.files = self.data_root / "files"
        self.index_path = self.data_root / "library.json"
        self.meta_path = self.data_root / "overrides.json"
        self.pins_path = self.data_root / "pins.json"
        self.service = service or ConversionService()
        self.files.mkdir(parents=True, exist_ok=True)
        self._records = self._read_index()
        self._overrides = self._read_overrides()
        self._builtin_meta = self._scan_builtins()
        self._pins = self._read_pins()

    def _scan_builtins(self):
        scanned = []
        for filename, label, note in FILMS:
            path = self.bundle_root / "built_in_luts" / filename
            if path.is_file():
                document = self.service.load_lut(path)
                scanned.append(("builtin:" + filename, path, label, document.source, document.size, note))
        return scanned

    def default_pins(self):
        return [entry[0] for entry in self._builtin_meta]

    @staticmethod
    def _atomic_write_json(path, payload, prefix):
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent,
                                         prefix=prefix, suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(payload, stream, ensure_ascii=False, indent=2)
        try:
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)

    def _read_index(self):
        if not self.index_path.exists():
            return []
        try:
            records = json.loads(self.index_path.read_text(encoding="utf-8"))
            if not isinstance(records, list):
                raise ValueError("Invalid library index")
            return [record for record in records if isinstance(record, dict)]
        except (ValueError, OSError):
            raise ValueError(f"LUT 库索引无法读取：{self.index_path}")

    def _read_overrides(self):
        if not self.meta_path.exists():
            return {}
        try:
            data = json.loads(self.meta_path.read_text(encoding="utf-8"))
            return {k: v for k, v in data.items() if isinstance(k, str) and isinstance(v, dict)} if isinstance(data, dict) else {}
        except (ValueError, OSError):
            return {}

    def _read_pins(self):
        if not self.pins_path.exists():
            return self.default_pins()
        try:
            data = json.loads(self.pins_path.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return [item for item in data if isinstance(item, str)][:MAX_PINNED]
        except (ValueError, OSError):
            pass
        return self.default_pins()

    def _save_index(self):
        self._atomic_write_json(self.index_path, self._records, ".library-")

    def _save_overrides(self):
        self._atomic_write_json(self.meta_path, self._overrides, ".overrides-")

    def _save_pins(self):
        self._atomic_write_json(self.pins_path, self._pins, ".pins-")

    def items(self):
        result = []
        for item_id, path, label, source, size, default_note in self._builtin_meta:
            ov = self._overrides.get(item_id, {})
            name = ov.get("name") or label
            has_custom_note = "note" in ov and isinstance(ov["note"], str)
            note = ov["note"] if has_custom_note else default_note
            result.append(LibraryItem(item_id, path, name, source, size, True, note,
                                      custom_note=has_custom_note))
        for record in self._records:
            filename = record.get("file", "")
            if not isinstance(filename, str) or Path(filename).name != filename:
                continue
            path = self.files / filename
            if path.is_file():
                item_id = record["id"]
                note = record.get("note", "") if isinstance(record.get("note"), str) else ""
                result.append(LibraryItem(item_id, path, record["name"].replace("_", " "),
                                          record["source"], record["size"], False, note=note,
                                          original_name=record.get("original_name") or
                                          record["name"].replace(" ", "_") + "." + record["source"].lower(),
                                          custom_note=bool(note)))
        return result

    def pins(self):
        valid = {item.id for item in self.items()}
        cleaned = []
        for item_id in self._pins:
            if item_id in valid and item_id not in cleaned:
                cleaned.append(item_id)
        return cleaned[:MAX_PINNED]

    def set_pins(self, item_ids):
        if not isinstance(item_ids, list):
            raise ValueError("无效的快捷栏配置。")
        valid = {item.id for item in self.items()}
        cleaned = []
        for item_id in item_ids:
            if isinstance(item_id, str) and item_id in valid and item_id not in cleaned:
                cleaned.append(item_id)
            if len(cleaned) >= MAX_PINNED:
                break
        self._pins = cleaned
        self._save_pins()
        return list(self._pins)

    def reset_pins(self):
        self._pins = self.default_pins()
        self._save_pins()
        return list(self._pins)

    def update_item(self, item_id, name=None, note=None):
        clean_name = None if name is None else " ".join(str(name).split())[:60]
        clean_note = None if note is None else " ".join(str(note).split())[:80]
        if clean_name is not None and not clean_name:
            raise ValueError("名称不能为空。")
        for entry in self._builtin_meta:
            if entry[0] == item_id:
                ov = dict(self._overrides.get(item_id, {}))
                if clean_name is not None:
                    ov["name"] = clean_name
                if clean_note is not None:
                    ov["note"] = clean_note
                self._overrides[item_id] = ov
                self._save_overrides()
                return True
        record = next((r for r in self._records if r.get("id") == item_id), None)
        if not record:
            return False
        if clean_name is not None:
            record["name"] = clean_name
        if clean_note is not None:
            record["note"] = clean_note
        self._save_index()
        return True

    def get(self, item_id):
        return next((item for item in self.items() if item.id == item_id), None)

    def import_paths(self, paths):
        added = []
        originals = list(self._records)
        fingerprints = {record.get("sha256") for record in self._records}
        copied = []
        candidates = []
        for path in paths:
            source = Path(path).resolve()
            document = self.service.load_lut(source)
            with source.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            if digest in fingerprints:
                continue
            fingerprints.add(digest)
            candidates.append((source, document, digest))
        try:
            for source, document, digest in candidates:
                item_id = uuid.uuid4().hex
                filename = item_id + source.suffix.lower()
                target = self.files / filename
                shutil.copyfile(source, target)
                copied.append(target)
                record = {"id": item_id, "file": filename,
                          "name": (document.title or source.stem).replace("_", " "),
                          "original_name": source.name,
                          "source": document.source, "size": document.size, "sha256": digest}
                self._records.append(record)
                added.append(item_id)
            if added:
                self._save_index()
        except OSError:
            self._records = originals
            for target in copied:
                target.unlink(missing_ok=True)
            raise
        return added

    def remove(self, item_id):
        record = next((r for r in self._records if r.get("id") == item_id), None)
        if not record:
            return False
        self._records.remove(record)
        self._save_index()
        if item_id in self._pins:
            self._pins = [pid for pid in self._pins if pid != item_id]
            self._save_pins()
        (self.files / record["file"]).unlink(missing_ok=True)
        return True

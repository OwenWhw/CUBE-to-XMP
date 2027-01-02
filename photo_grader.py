"""Photographic color grading, smart auto-analysis, 8 realistic film & EXIF frames
with rich customization, and high-speed full-resolution batch exporter.

Point-wise color adjustments are baked together with any 3D LUT into a single
33^3 Pillow Color3DLUT so full-resolution photos render at native C speed
without requiring NumPy, while matching the WebGL2 shader math 1:1.
"""
from concurrent.futures import ThreadPoolExecutor
import ctypes
from dataclasses import dataclass
from datetime import datetime
from io import BytesIO
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

try:
    import rawpy
except ImportError:
    rawpy = None

from lut_core import interpolate_3d

ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))

STANDARD_PHOTO_EXTS = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".bmp", ".webp"}
RAW_EXTS = {
    ".raf", ".arw", ".cr2", ".cr3", ".nef", ".nrw",
    ".dng", ".rw2", ".orf", ".pef", ".srw", ".3fr", ".iiq", ".rwl",
}
PHOTO_EXTS = STANDARD_PHOTO_EXTS | RAW_EXTS


def is_raw_supported():
    return rawpy is not None


def is_raw_path(path):
    return Path(path).suffix.lower() in RAW_EXTS


def load_photo_image(path, max_size=None, full_res=False):
    """Load standard bitmap or camera RAW image as an RGB Pillow Image."""
    target = Path(path)
    if is_raw_path(target):
        if rawpy is None:
            raise RuntimeError("当前环境未安装 rawpy，暂不支持读取相机 RAW 文件。")
        with rawpy.imread(str(target)) as raw:
            rgb = raw.postprocess(
                use_camera_wb=True,
                half_size=not full_res,
                highlight_mode=rawpy.HighlightMode.Blend,
                output_bps=8,
                no_auto_bright=False,
            )
        photo = Image.fromarray(rgb, mode="RGB")
        if max_size and (photo.width > max_size[0] or photo.height > max_size[1]):
            photo.thumbnail(max_size, Image.Resampling.LANCZOS)
        return photo.copy()
    with Image.open(target) as source:
        photo = ImageOps.exif_transpose(source).convert("RGB")
        if max_size and (photo.width > max_size[0] or photo.height > max_size[1]):
            photo.thumbnail(max_size, Image.Resampling.LANCZOS)
        return photo.copy()

BORDER_STYLES = (
    "none",
    "classic",
    "gallery_mat",
    "polaroid",
    "exif_light",
    "exif_dark",
    "film35",
    "film120",
    "blur_glass",
    "cinema",
    "date_stamp",
)

ACCENT_DOT_COLORS = {
    "red": (204, 68, 56),
    "amber": (218, 128, 44),
    "silver": (154, 154, 148),
    "none": None,
}

FRAME_BG_PRESETS = {
    "warm": (250, 249, 245),
    "white": (255, 255, 255),
    "stone": (236, 234, 228),
    "charcoal": (22, 22, 21),
    "obsidian": (12, 11, 10),
}

CROP_ASPECTS = {
    "free": None,
    "custom": None,
    "1:1": 1.0,
    "4:5": 4.0 / 5.0,
    "5:4": 5.0 / 4.0,
    "3:4": 3.0 / 4.0,
    "4:3": 4.0 / 3.0,
    "2:3": 2.0 / 3.0,
    "3:2": 3.0 / 2.0,
    "9:16": 9.0 / 16.0,
    "16:9": 16.0 / 9.0,
    "2.39:1": 2.39,
    "65:24": 65.0 / 24.0,
}

HSL_BANDS = (
    ("Red", 0.0, 35.0),
    ("Orange", 30.0, 30.0),
    ("Yellow", 60.0, 35.0),
    ("Green", 130.0, 55.0),
    ("Blue", 215.0, 55.0),
    ("Purple", 290.0, 50.0),
)
HSL_KEYS = tuple(f"hsl{name}{ch}" for name, _, _ in HSL_BANDS for ch in ("H", "S", "L"))

DEFAULT_PARAMS = {
    "strength": 1.0,    # 0.0 .. 1.0 (LUT intensity)
    "exposure": 0.0,    # -2.0 .. +2.0 EV
    "contrast": 0.0,    # -1.0 .. +1.0
    "highlights": 0.0,  # -1.0 .. +1.0
    "shadows": 0.0,     # -1.0 .. +1.0
    "whites": 0.0,      # -1.0 .. +1.0
    "blacks": 0.0,      # -1.0 .. +1.0
    "temp": 0.0,        # -1.0 .. +1.0 (cool .. warm)
    "tint": 0.0,        # -1.0 .. +1.0 (green .. magenta)
    "vibrance": 0.0,    # -1.0 .. +1.0 (smart saturation)
    "saturation": 0.0,  # -1.0 .. +1.0
    "splitHiHue": 38.0,   # 0 .. 360 deg (warm amber default)
    "splitHiSat": 0.0,    # 0.0 .. 1.0
    "splitShHue": 205.0,  # 0 .. 360 deg (cool teal-blue default)
    "splitShSat": 0.0,    # 0.0 .. 1.0
    "sharpen": 0.0,     # 0.0 .. 1.0 (micro clarity / sharpen)
    "halation": 0.0,    # 0.0 .. 1.0 (cinematic highlight glow / Pro-Mist)
    "aberration": 0.0,  # 0.0 .. 1.0 (vintage lens RGB edge fringing)
    "fade": 0.0,        # 0.0 .. 1.0 (filmic black lift)
    "vignette": 0.0,    # 0.0 .. 1.0
    "grain": 0.0,       # 0.0 .. 1.0
    "cropAspect": "free",
    "cropX": 0.0,       # 0.0 .. 0.95 (normalized left edge of crop box)
    "cropY": 0.0,       # 0.0 .. 0.95 (normalized top edge of crop box)
    "cropW": 1.0,       # 0.05 .. 1.0 (normalized width of crop box)
    "cropH": 1.0,       # 0.05 .. 1.0 (normalized height of crop box)
    "rotate": 0,        # 0 | 90 | 180 | 270 (degrees clockwise)
    "straighten": 0.0,  # -45.0 .. +45.0 (degrees clockwise fine rotation)
    "perspV": 0.0,      # -1.0 .. +1.0 (vertical keystone correction)
    "perspH": 0.0,      # -1.0 .. +1.0 (horizontal keystone correction)
    "aspectStretch": 0.0, # -0.4 .. +0.4 (horizontal/vertical stretch balance)
    "flipH": False,
    "flipV": False,
    "border": "none",
    "borderScale": 1.0,    # 0.5 .. 1.8 (frame margin thickness multiplier)
    "borderRadius": 0.0,   # 0.0 .. 1.0 (photo corner roundness ratio)
    "frameFontScale": 1.0, # 0.75 .. 1.35 (caption typography scale)
    "frameBg": "auto",     # "auto" | "warm" | "white" | "stone" | "charcoal" | "obsidian"
    "accentDot": "red",    # "red" | "amber" | "silver" | "none"
    "frameShadow": True,
    "showCamera": True,
    "showLens": False,
    "showExif": True,
    "showDate": True,
    "customCamera": "",
    "customSpecs": "",
    "customCaption": "",
    **{k: 0.0 for k in HSL_KEYS},
}

PARAM_BOUNDS = {
    "strength": (0.0, 1.0),
    "exposure": (-2.0, 2.0),
    "contrast": (-1.0, 1.0),
    "highlights": (-1.0, 1.0),
    "shadows": (-1.0, 1.0),
    "whites": (-1.0, 1.0),
    "blacks": (-1.0, 1.0),
    "temp": (-1.0, 1.0),
    "tint": (-1.0, 1.0),
    "vibrance": (-1.0, 1.0),
    "saturation": (-1.0, 1.0),
    "splitHiHue": (0.0, 360.0),
    "splitHiSat": (0.0, 1.0),
    "splitShHue": (0.0, 360.0),
    "splitShSat": (0.0, 1.0),
    "sharpen": (0.0, 1.0),
    "halation": (0.0, 1.0),
    "aberration": (0.0, 1.0),
    "fade": (0.0, 1.0),
    "vignette": (0.0, 1.0),
    "grain": (0.0, 1.0),
    "straighten": (-45.0, 45.0),
    "perspV": (-1.0, 1.0),
    "perspH": (-1.0, 1.0),
    "aspectStretch": (-0.4, 0.4),
    "cropX": (0.0, 0.95),
    "cropY": (0.0, 0.95),
    "cropW": (0.05, 1.0),
    "cropH": (0.05, 1.0),
    "borderScale": (0.5, 1.8),
    "borderRadius": (0.0, 1.0),
    "frameFontScale": (0.75, 1.35),
    **{k: (-1.0, 1.0) for k in HSL_KEYS},
}

POINT_KEYS = (
    "exposure", "contrast", "highlights", "shadows", "whites", "blacks",
    "temp", "tint", "vibrance", "saturation",
    "splitHiSat", "splitShSat", "fade",
) + HSL_KEYS


@dataclass(frozen=True)
class PhotoExportResult:
    source_path: Path
    output_path: Path
    width: int
    height: int


def normalize_params(raw=None):
    result = dict(DEFAULT_PARAMS)
    if not isinstance(raw, dict):
        return result
    for key, (low, high) in PARAM_BOUNDS.items():
        if key in raw:
            try:
                value = float(raw[key])
            except (TypeError, ValueError):
                continue
            if math.isfinite(value):
                result[key] = max(low, min(high, value))
    border = raw.get("border")
    if isinstance(border, str) and border in BORDER_STYLES:
        result["border"] = border
    crop_aspect = raw.get("cropAspect")
    if isinstance(crop_aspect, str) and crop_aspect in CROP_ASPECTS:
        result["cropAspect"] = crop_aspect
    if "rotate" in raw:
        try:
            rot = int(round(float(raw["rotate"]))) % 360
            rot = (rot // 90) * 90
            if rot in (0, 90, 180, 270):
                result["rotate"] = rot
        except (TypeError, ValueError):
            pass
    frame_bg = raw.get("frameBg")
    if isinstance(frame_bg, str) and (frame_bg == "auto" or frame_bg in FRAME_BG_PRESETS):
        result["frameBg"] = frame_bg
    accent_dot = raw.get("accentDot")
    if isinstance(accent_dot, str) and accent_dot in ACCENT_DOT_COLORS:
        result["accentDot"] = accent_dot
    for bkey in ("showCamera", "showLens", "showExif", "showDate", "frameShadow", "flipH", "flipV"):
        if bkey in raw:
            result[bkey] = bool(raw[bkey])
    for skey in ("customCamera", "customSpecs", "customCaption"):
        if skey in raw and isinstance(raw[skey], str):
            result[skey] = " ".join(raw[skey].split())[:80]
    # Keep normalized free-crop rectangle inside [0, 1] x [0, 1]
    result["cropW"] = max(0.05, min(1.0, result["cropW"]))
    result["cropH"] = max(0.05, min(1.0, result["cropH"]))
    result["cropX"] = max(0.0, min(1.0 - result["cropW"], result["cropX"]))
    result["cropY"] = max(0.0, min(1.0 - result["cropH"], result["cropY"]))
    return result


def is_neutral_params(params, has_lut=False):
    p = normalize_params(params)
    if has_lut and p["strength"] > 1e-4:
        return False
    if p["border"] != "none" or p["cropAspect"] != "free" or p["rotate"] != 0 or p["flipH"] or p["flipV"]:
        return False
    if (
        p["cropX"] > 1e-4
        or p["cropY"] > 1e-4
        or abs(p["cropW"] - 1.0) > 1e-4
        or abs(p["cropH"] - 1.0) > 1e-4
    ):
        return False
    ignored = {
        "strength", "borderScale", "borderRadius", "frameFontScale",
        "splitHiHue", "splitShHue", "cropX", "cropY", "cropW", "cropH",
    }
    return all(abs(p[k]) <= 1e-4 for k in PARAM_BOUNDS if k not in ignored)


def _clamp01(v):
    return 0.0 if v <= 0.0 else 1.0 if v >= 1.0 else v


def _smoothstep(edge0, edge1, x):
    t = _clamp01((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def _rational_to_float(val):
    if val is None:
        return None
    try:
        if isinstance(val, tuple) and len(val) == 2 and val[1]:
            return float(val[0]) / float(val[1])
        return float(val)
    except (TypeError, ValueError, ZeroDivisionError):
        return None


def _clean_exif_str(val):
    if val is None:
        return ""
    if isinstance(val, (bytes, bytearray)):
        for enc in ("utf-8", "latin-1"):
            try:
                val = val.decode(enc, errors="ignore")
                break
            except Exception:
                continue
    text = str(val).replace("\x00", " ").strip()
    return " ".join(text.split())


def _extract_xmp_tags(raw_xmp):
    """Parse camera Make/Model/Lens from embedded XMP XML packets if present."""
    found = {}
    if not raw_xmp:
        return found
    text = raw_xmp.decode("utf-8", errors="ignore") if isinstance(raw_xmp, (bytes, bytearray)) else str(raw_xmp)
    patterns = {
        "make": [
            r'tiff:Make\s*=\s*"([^"]+)"',
            r'<tiff:Make[^>]*>([^<]+)</tiff:Make>',
            r'MicrosoftPhoto:CameraManufacturer\s*=\s*"([^"]+)"',
            r'<MicrosoftPhoto:CameraManufacturer[^>]*>([^<]+)</MicrosoftPhoto:CameraManufacturer>',
        ],
        "model": [
            r'tiff:Model\s*=\s*"([^"]+)"',
            r'<tiff:Model[^>]*>([^<]+)</tiff:Model>',
            r'MicrosoftPhoto:CameraModel\s*=\s*"([^"]+)"',
            r'<MicrosoftPhoto:CameraModel[^>]*>([^<]+)</MicrosoftPhoto:CameraModel>',
        ],
        "lens": [
            r'(?:aux:Lens|exifEX:LensModel)\s*=\s*"([^"]+)"',
            r'<(?:aux:Lens|exifEX:LensModel)[^>]*>([^<]+)</(?:aux:Lens|exifEX:LensModel)>',
        ],
    }
    for key, regexes in patterns.items():
        for rx in regexes:
            m = re.search(rx, text, re.IGNORECASE)
            if m:
                cleaned = _clean_exif_str(m.group(1))
                if cleaned:
                    found[key] = cleaned
                    break
    return found


def _extract_exif_from_image(img, info):
    exif = img.getexif()
    legacy = {}
    if hasattr(img, "_getexif"):
        try:
            legacy = img._getexif() or {}
        except Exception:
            legacy = {}
    sub = {}
    if exif:
        try:
            sub = exif.get_ifd(0x8769) or {}
        except Exception:
            sub = {}

    xmp_raw = img.info.get("xmp") or img.info.get("XML:com.adobe.xmp")
    if not xmp_raw and hasattr(img, "applist"):
        for marker, payload in getattr(img, "applist", []) or []:
            if marker == "APP1" and payload.startswith(b"http://ns.adobe.com/xap/1.0/"):
                xmp_raw = payload
                break
    xmp = _extract_xmp_tags(xmp_raw)

    make = _clean_exif_str((exif.get(271) if exif else None) or legacy.get(271) or xmp.get("make"))
    model = _clean_exif_str(
        (exif.get(272) if exif else None)
        or legacy.get(272)
        or (exif.get(50708) if exif else None)
        or legacy.get(50708)
        or xmp.get("model")
    )
    lens_make = _clean_exif_str(sub.get(42035) or legacy.get(42035))
    lens_model = _clean_exif_str(sub.get(42036) or legacy.get(42036) or xmp.get("lens"))
    lens = lens_model
    if lens_make and lens_model and not lens_model.lower().startswith(lens_make.lower()):
        lens = f"{lens_make} {lens_model}"
    elif not lens:
        lens = lens_make

    focal_35 = _rational_to_float(sub.get(41989) or legacy.get(41989))
    focal_raw = _rational_to_float(sub.get(37386) or legacy.get(37386))
    focal_val = focal_35 if (focal_35 and focal_35 > 0) else focal_raw
    fnum = _rational_to_float(sub.get(33437) or legacy.get(33437))
    exp = _rational_to_float(sub.get(33434) or legacy.get(33434))
    iso_raw = sub.get(34855) or sub.get(34867) or legacy.get(34855) or legacy.get(34867)
    if isinstance(iso_raw, (list, tuple)) and iso_raw:
        iso_raw = iso_raw[0]
    date_raw = _clean_exif_str(
        sub.get(36867)
        or legacy.get(36867)
        or (exif.get(306) if exif else None)
        or legacy.get(306)
    )

    camera = model
    if make and model and not model.lower().startswith(make.lower()):
        camera = f"{make} {model}"
    elif not camera:
        camera = make

    focal = f"{int(round(focal_val))}mm" if focal_val and focal_val > 0 else ""
    aperture = f"f/{fnum:.1f}".rstrip("0").rstrip(".") if fnum and fnum > 0 else ""
    shutter = ""
    if exp and exp > 0:
        if exp >= 1.0:
            shutter = f"{exp:g}s"
        else:
            shutter = f"1/{max(1, int(round(1.0 / exp)))}s"
    iso = f"ISO {int(iso_raw)}" if isinstance(iso_raw, (int, float)) and iso_raw > 0 else ""
    date = date_raw[:10].replace(":", ".") if len(date_raw) >= 10 else ""

    specs = "  ".join(part for part in (focal, aperture, shutter, iso) if part)
    parsed = {
        "make": make, "model": model, "camera": camera, "lens": lens,
        "focal": focal, "aperture": aperture, "shutter": shutter,
        "iso": iso, "date": date, "specs": specs,
    }
    for k, v in parsed.items():
        if v and not info.get(k):
            info[k] = v


def _extract_raw_embedded_exif_bytes(source_path):
    """Extract embedded JPEG bytes & raw EXIF bytes from a camera RAW file when available."""
    if rawpy is None or not is_raw_path(source_path):
        return None, None
    try:
        with rawpy.imread(str(source_path)) as raw:
            thumb = raw.extract_thumb()
        if thumb is not None and getattr(thumb, "format", None) == rawpy.ThumbFormat.JPEG and thumb.data:
            with Image.open(BytesIO(thumb.data)) as img:
                return thumb.data, img.info.get("exif")
    except Exception:
        return None, None
    return None, None


def extract_exif_meta(source_path):
    """Extract clean camera/exposure EXIF + XMP metadata for standard images and camera RAWs."""
    info = {
        "make": "",
        "model": "",
        "camera": "",
        "lens": "",
        "focal": "",
        "aperture": "",
        "shutter": "",
        "iso": "",
        "date": "",
        "specs": "",
    }
    target = Path(source_path)
    if is_raw_path(target):
        thumb_bytes, _ = _extract_raw_embedded_exif_bytes(target)
        if thumb_bytes:
            try:
                with Image.open(BytesIO(thumb_bytes)) as img:
                    _extract_exif_from_image(img, info)
            except (OSError, ValueError, RuntimeError):
                pass
        if not info["camera"] or not info["specs"]:
            try:
                with Image.open(target) as img:
                    _extract_exif_from_image(img, info)
            except (OSError, ValueError, RuntimeError):
                pass
        return info
    try:
        with Image.open(target) as img:
            _extract_exif_from_image(img, info)
    except (OSError, ValueError, RuntimeError):
        pass
    return info


def create_lut_swatch_card(width=750, height=500):
    """Generate a minimalist editorial photographic color-calibration card (no demo photo).

    Top 70%: smooth 2D film spectrum & tonal luminance sweep (warm terracotta ->
    golden amber -> foliage green -> coastal teal -> cobalt sky -> soft plum).
    Bottom 30%: crisp 8-chip photographic reference palette (skin, foliage, sky,
    ochre, crimson, neutral) + tonal wedge so every LUT's color science is instant.
    """
    grad_h = int(round(height * 0.70))
    # Build smooth continuous 2D spectrum at compact resolution then upsample smoothly
    gw, gh = 150, 105
    stops = [
        (222, 128, 96),   # warm terracotta / sunset
        (224, 178, 114),  # golden sand / skin highlight
        (114, 166, 122),  # film foliage green
        (82, 152, 176),   # coastal teal
        (92, 128, 198),   # clear sky cobalt
        (158, 116, 162),  # soft twilight plum
    ]
    buf = bytearray(gw * gh * 3)
    seg_max = len(stops) - 1
    idx = 0
    for y in range(gh):
        v = y / max(1, gh - 1)
        # Top: luminous soft highlight lift; Mid: saturated pure chroma; Bottom: deep film shadow
        for x in range(gw):
            u = x / max(1, gw - 1)
            pos = u * seg_max
            i0 = min(seg_max - 1, int(pos))
            t = pos - i0
            c0, c1 = stops[i0], stops[i0 + 1]
            r = c0[0] + (c1[0] - c0[0]) * t
            g = c0[1] + (c1[1] - c0[1]) * t
            b = c0[2] + (c1[2] - c0[2]) * t
            if v < 0.45:
                lift = (0.45 - v) / 0.45
                lift = lift * lift * 0.72
                r = r + (248 - r) * lift
                g = g + (246 - g) * lift
                b = b + (242 - b) * lift
            else:
                shade = (v - 0.45) / 0.55
                factor = 1.0 - (shade ** 1.35) * 0.76
                r *= factor
                g *= factor
                b *= factor
            buf[idx] = max(0, min(255, int(r)))
            buf[idx + 1] = max(0, min(255, int(g)))
            buf[idx + 2] = max(0, min(255, int(b)))
            idx += 3
    grad = Image.frombytes("RGB", (gw, gh), bytes(buf)).resize((width, grad_h), Image.Resampling.BICUBIC)

    canvas = Image.new("RGB", (width, height), (238, 236, 231))
    canvas.paste(grad, (0, 0))
    draw = ImageDraw.Draw(canvas)

    # 8-chip classic film/skin/nature reference bar + 6-step grayscale wedge
    chips = [
        (214, 174, 148),  # light skin
        (168, 122, 94),   # warm skin
        (196, 152, 76),   # amber gold
        (84, 134, 88),    # pine foliage
        (68, 132, 168),   # sky blue
        (182, 76, 72),    # film crimson
        (134, 134, 132),  # 18% neutral gray
        (40, 40, 42),     # shadow black
    ]
    pad_x = int(width * 0.036)
    gap = int(width * 0.014)
    top_y = grad_h + int((height - grad_h) * 0.14)
    chip_h = int((height - grad_h) * 0.50)
    chip_w = (width - pad_x * 2 - gap * (len(chips) - 1)) / len(chips)
    rad = max(4, int(width * 0.008))
    for i, col in enumerate(chips):
        x0 = int(round(pad_x + i * (chip_w + gap)))
        x1 = int(round(x0 + chip_w))
        draw.rounded_rectangle((x0, top_y, x1, top_y + chip_h), radius=rad, fill=col)

    # Bottom clean 6-step luminance ramp
    wedge_y0 = top_y + chip_h + int((height - grad_h) * 0.12)
    wedge_y1 = height - int((height - grad_h) * 0.11)
    steps = [244, 206, 164, 122, 78, 34]
    sw = (width - pad_x * 2) / len(steps)
    for i, val in enumerate(steps):
        x0 = int(round(pad_x + i * sw))
        x1 = int(round(pad_x + (i + 1) * sw))
        draw.rectangle((x0, wedge_y0, x1, wedge_y1), fill=(val, val, val))
    return canvas


def analyze_photo_auto_grade(image, current_params=None):
    """Highlight-safe, mood-preserving photographic Auto-Tone analysis.

    Respects bright lamps/skies (highlight headroom) so low-key night or indoor
    photos are never washed out or clipped, anchors deep blacks when lifting
    shadows, and samples near-neutral pixels for restrained white balance.
    """
    base = normalize_params(current_params)
    small = image.convert("RGB")
    small.thumbnail((160, 160), Image.Resampling.BILINEAR)
    raw_bytes = small.tobytes()
    total = max(1, len(raw_bytes) // 3)

    lums = []
    sats = []
    nr_sum = ng_sum = nb_sum = 0.0
    neutral_count = 0
    mr_sum = mg_sum = mb_sum = 0.0
    mid_count = 0
    hi_bright = 0

    for i in range(0, len(raw_bytes), 3):
        r = raw_bytes[i] / 255.0
        g = raw_bytes[i + 1] / 255.0
        b = raw_bytes[i + 2] / 255.0
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        lums.append(lum)
        if lum > 0.88:
            hi_bright += 1
        cmax = max(r, g, b)
        cmin = min(r, g, b)
        sat = (cmax - cmin) / cmax if cmax > 1e-4 else 0.0
        sats.append(sat)
        if 0.14 <= lum <= 0.86:
            mr_sum += r
            mg_sum += g
            mb_sum += b
            mid_count += 1
            if sat < 0.36:
                nr_sum += r
                ng_sum += g
                nb_sum += b
                neutral_count += 1

    lums.sort()
    p02 = lums[int(total * 0.02)]
    p10 = lums[int(total * 0.10)]
    p50 = lums[int(total * 0.50)]
    p90 = lums[int(total * 0.90)]
    p98 = lums[int(total * 0.98)]
    mean_sat = sum(sats) / total
    hi_frac = hi_bright / total
    span = p98 - p02

    rec = dict(DEFAULT_PARAMS)
    # Preserve user's LUT strength, crop/rotate/flip, and frame configuration
    for keep in (
        "strength", "cropAspect", "rotate", "flipH", "flipV",
        "border", "borderScale", "borderRadius", "frameFontScale", "frameBg",
        "accentDot", "frameShadow",
        "showCamera", "showLens", "showExif", "showDate",
        "customCamera", "customSpecs", "customCaption",
    ):
        rec[keep] = base[keep]
    tags = []

    # 1. Highlight-safe exposure (never blow out lamps, windows, or skies)
    has_bright_highlights = p98 >= 0.84 or hi_frac >= 0.015
    if p50 < 0.38:
        raw_lift = (0.43 - p50) * 1.45
        if has_bright_highlights:
            # Low-key / high-contrast scene (e.g. night lamp, backlit portrait):
            # cap EV tightly using highlight headroom so bright zones stay intact
            headroom_ev = math.log2(0.95 / max(0.35, min(0.94, p98))) / 0.65
            ev = min(0.24, max(0.06, min(raw_lift * 0.55, headroom_ev + 0.16)))
        else:
            # Genuinely underexposed flat scene across the entire frame
            ev = min(0.58, raw_lift)
        if ev >= 0.06:
            rec["exposure"] = round(ev, 2)
            tags.append("brighten")
    elif p50 > 0.65:
        ev = -min(0.55, (p50 - 0.58) * 1.55)
        if ev <= -0.06:
            rec["exposure"] = round(ev, 2)
            tags.append("darken")

    # 2. Highlight recovery (triggered whenever bright spots exist OR EV lifted near top)
    projected_p98 = p98 * (2.0 ** (rec["exposure"] * 0.65))
    if p98 > 0.86 or projected_p98 > 0.92 or hi_frac > 0.02:
        hl_pull = min(0.46, max(0.16, (max(p98, projected_p98) - 0.78) * 1.8))
        rec["highlights"] = round(-hl_pull, 2)
        tags.append("highlights")

    # 3. Tasteful shadow opening + black-point anchor (prevents milky gray washout)
    if p10 < 0.14 and p50 < 0.54:
        # Attenuate shadow lift when EV already brightened the frame
        atten = max(0.40, 1.0 - max(0.0, rec["exposure"]) * 0.85)
        sh_lift = min(0.28, (0.16 - p10) * 1.75) * atten
        if sh_lift >= 0.06:
            rec["shadows"] = round(sh_lift, 2)
            tags.append("shadows")
            # Keep deep blacks anchored so the image stays rich & dimensional
            if p02 < 0.08:
                rec["blacks"] = round(-min(0.12, 0.05 + sh_lift * 0.25), 2)

    # 4. Contrast & dynamic-range endpoints
    if span < 0.68:
        rec["contrast"] = round(min(0.32, (0.74 - span) * 0.88), 2)
        if p02 > 0.07:
            rec["blacks"] = round(-min(0.26, (p02 - 0.03) * 1.25), 2)
        if p98 < 0.86:
            rec["whites"] = round(min(0.26, (0.91 - p98) * 1.1), 2)
        tags.append("contrast")
    elif has_bright_highlights and rec["shadows"] > 0.10:
        # Subtle micro-contrast keeps moody scenes crisp rather than flat
        rec["contrast"] = 0.06
    elif span > 0.94 and p10 < 0.08 and p90 > 0.84:
        rec["contrast"] = -0.06

    # 5. Mood-preserving white balance (prefer near-neutral pixels, gentle on warm light)
    if neutral_count >= 16:
        wr, wg, wb = nr_sum / neutral_count, ng_sum / neutral_count, nb_sum / neutral_count
    elif mid_count >= 20:
        wr, wg, wb = mr_sum / mid_count, mg_sum / mid_count, mb_sum / mid_count
    else:
        wr = wg = wb = 0.0
    avg = (wr + wg + wb) / 3.0
    if avg > 0.05:
        cool_bias = (wb - wr) / avg
        if cool_bias > 0.10:
            # Noticeable cool/blue cast -> warm up tastefully
            rec["temp"] = round(min(0.22, cool_bias * 0.48), 2)
            tags.append("wb_warm")
        elif cool_bias < -0.22:
            # Strong warm cast -> only very gentle cooling to preserve golden/tungsten mood
            rec["temp"] = round(max(-0.08, (cool_bias + 0.12) * 0.25), 2)
            tags.append("wb_cool")
        green_bias = (wg - (wr + wb) * 0.5) / avg
        if abs(green_bias) > 0.10:
            rec["tint"] = round(max(-0.14, min(0.14, green_bias * 0.45)), 2)

    # 6. Tasteful vibrance & micro-clarity
    if mean_sat < 0.26:
        rec["vibrance"] = round(min(0.24, (0.29 - mean_sat) * 1.15), 2)
        tags.append("vibrance")
    elif mean_sat > 0.58:
        rec["saturation"] = round(-min(0.14, (mean_sat - 0.54) * 0.45), 2)
        tags.append("tame_sat")

    rec["sharpen"] = 0.12 if span < 0.72 else 0.08

    if not tags:
        rec["contrast"] = 0.06
        rec["vibrance"] = 0.08
        tags.append("balanced")

    return {
        "params": normalize_params(rec),
        "tags": tags,
        "metrics": {
            "median": round(p50, 3),
            "span": round(span, 3),
            "saturation": round(mean_sat, 3),
        },
    }


def _sample_lut_trilinear(samples, size, r, g, b):
    scale = size - 1
    rx, gx, bx = r * scale, g * scale, b * scale
    r0 = int(rx)
    g0 = int(gx)
    b0 = int(bx)
    r1 = min(r0 + 1, scale)
    g1 = min(g0 + 1, scale)
    b1 = min(b0 + 1, scale)
    dr, dg, db = rx - r0, gx - g0, bx - b0
    s2 = size * size
    i000 = r0 + g0 * size + b0 * s2
    i100 = r1 + g0 * size + b0 * s2
    i010 = r0 + g1 * size + b0 * s2
    i110 = r1 + g1 * size + b0 * s2
    i001 = r0 + g0 * size + b1 * s2
    i101 = r1 + g0 * size + b1 * s2
    i011 = r0 + g1 * size + b1 * s2
    i111 = r1 + g1 * size + b1 * s2
    c000, c100 = samples[i000], samples[i100]
    c010, c110 = samples[i010], samples[i110]
    c001, c101 = samples[i001], samples[i101]
    c011, c111 = samples[i011], samples[i111]
    ir, ig, ib = 1.0 - dr, 1.0 - dg, 1.0 - db
    out = []
    for ch in range(3):
        c00 = c000[ch] * ir + c100[ch] * dr
        c10 = c010[ch] * ir + c110[ch] * dr
        c01 = c001[ch] * ir + c101[ch] * dr
        c11 = c011[ch] * ir + c111[ch] * dr
        c0 = c00 * ig + c10 * dg
        c1 = c01 * ig + c11 * dg
        out.append(c0 * ib + c1 * db)
    return out[0], out[1], out[2]


def grade_rgb_point(r, g, b, params, lut_samples=None, lut_size=0):
    """Exact shared math with frontend/gpu_grader.js fragment shader."""
    ev_mul = 2.0 ** (params["exposure"] * 0.65)
    r *= ev_mul
    g *= ev_mul
    b *= ev_mul

    temp = params["temp"]
    tint = params["tint"]
    if temp or tint:
        r += temp * 0.14 + tint * 0.06
        g += -tint * 0.10
        b += -temp * 0.14 + tint * 0.06

    hi = params["highlights"]
    sh = params["shadows"]
    wh = params["whites"]
    bl = params["blacks"]
    if hi or sh or wh or bl:
        r0, g0, b0 = _clamp01(r), _clamp01(g), _clamp01(b)
        lum = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0
        if sh:
            sm = (1.0 - _smoothstep(0.0, 0.55, lum)) * sh * 0.30
            r += sm * (1.0 - r0 * 0.5)
            g += sm * (1.0 - g0 * 0.5)
            b += sm * (1.0 - b0 * 0.5)
        if hi:
            hm = _smoothstep(0.45, 1.0, lum) * hi * 0.30
            r += hm * (0.5 + r0 * 0.5)
            g += hm * (0.5 + g0 * 0.5)
            b += hm * (0.5 + b0 * 0.5)
        if bl:
            bm = (1.0 - _smoothstep(0.0, 0.28, lum)) * bl * 0.18
            r += bm
            g += bm
            b += bm
        if wh:
            wm = _smoothstep(0.72, 1.0, lum) * wh * 0.18
            r += wm
            g += wm
            b += wm

    con = params["contrast"]
    if con:
        factor = 1.0 + con * 0.55
        r = (r - 0.5) * factor + 0.5
        g = (g - 0.5) * factor + 0.5
        b = (b - 0.5) * factor + 0.5

    vib = params["vibrance"]
    if vib:
        c_max = max(r, g, b)
        c_min = min(r, g, b)
        sat_est = c_max - c_min
        avg = (r + g + b) / 3.0
        amt = vib * (1.0 - _clamp01(sat_est)) * 0.85
        r += (r - avg) * amt
        g += (g - avg) * amt
        b += (b - avg) * amt

    sat = params["saturation"]
    if sat:
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        s = 1.0 + sat
        r = lum + (r - lum) * s
        g = lum + (g - lum) * s
        b = lum + (b - lum) * s

    r, g, b = _clamp01(r), _clamp01(g), _clamp01(b)

    # 6-band photographic HSL selective color adjustment (matches WebGL2 1:1)
    if any(abs(params.get(k, 0.0)) > 1e-4 for k in HSL_KEYS):
        r, g, b = _apply_hsl_point(r, g, b, params)

    strength = params["strength"]
    if lut_samples is not None and lut_size >= 2 and strength > 1e-4:
        lr, lg, lb = _sample_lut_trilinear(lut_samples, lut_size, r, g, b)
        if strength >= 0.9999:
            r, g, b = lr, lg, lb
        else:
            inv = 1.0 - strength
            r = r * inv + lr * strength
            g = g * inv + lg * strength
            b = b * inv + lb * strength

    fade = params["fade"]
    if fade > 1e-4:
        lift = fade * 0.16
        scale = 1.0 - lift * 0.65
        r = lift + r * scale
        g = lift + g * scale
        b = lift + b * scale

    # Split toning (cinematic highlight & shadow tinting matching GPU shader 1:1)
    hi_sat = params.get("splitHiSat", 0.0)
    sh_sat = params.get("splitShSat", 0.0)
    if hi_sat > 1e-4 or sh_sat > 1e-4:
        lum_st = 0.2126 * r + 0.7152 * g + 0.0722 * b
        if hi_sat > 1e-4:
            tr, tg, tb = _hue_to_rgb(params.get("splitHiHue", 38.0))
            w = _smoothstep(0.42, 0.96, lum_st) * hi_sat * 0.28
            r += (tr - 0.5) * w
            g += (tg - 0.5) * w
            b += (tb - 0.5) * w
        if sh_sat > 1e-4:
            tr, tg, tb = _hue_to_rgb(params.get("splitShHue", 205.0))
            w = (1.0 - _smoothstep(0.04, 0.58, lum_st)) * sh_sat * 0.28
            r += (tr - 0.5) * w
            g += (tg - 0.5) * w
            b += (tb - 0.5) * w

    return _clamp01(r), _clamp01(g), _clamp01(b)


def _hue_to_rgb(deg):
    h = (float(deg) % 360.0) / 60.0
    x = 1.0 - abs((h % 2.0) - 1.0)
    if h < 1.0:
        return 1.0, x, 0.0
    if h < 2.0:
        return x, 1.0, 0.0
    if h < 3.0:
        return 0.0, 1.0, x
    if h < 4.0:
        return 0.0, x, 1.0
    if h < 5.0:
        return x, 0.0, 1.0
    return 1.0, 0.0, x


def _rgb_to_hsl(r, g, b):
    cmax = max(r, g, b)
    cmin = min(r, g, b)
    delta = cmax - cmin
    l = (cmax + cmin) * 0.5
    if delta < 1e-5:
        return 0.0, 0.0, l
    s = delta / (1.0 - abs(2.0 * l - 1.0) + 1e-6)
    if cmax == r:
        h = 60.0 * (((g - b) / delta) % 6.0)
    elif cmax == g:
        h = 60.0 * (((b - r) / delta) + 2.0)
    else:
        h = 60.0 * (((r - g) / delta) + 4.0)
    return h % 360.0, _clamp01(s), _clamp01(l)


def _hsl_to_rgb(h, s, l):
    c = (1.0 - abs(2.0 * l - 1.0)) * s
    hp = (h % 360.0) / 60.0
    x = c * (1.0 - abs((hp % 2.0) - 1.0))
    m = l - c * 0.5
    if hp < 1.0:
        rr, gg, bb = c, x, 0.0
    elif hp < 2.0:
        rr, gg, bb = x, c, 0.0
    elif hp < 3.0:
        rr, gg, bb = 0.0, c, x
    elif hp < 4.0:
        rr, gg, bb = 0.0, x, c
    elif hp < 5.0:
        rr, gg, bb = x, 0.0, c
    else:
        rr, gg, bb = c, 0.0, x
    return _clamp01(rr + m), _clamp01(gg + m), _clamp01(bb + m)


def _apply_hsl_point(r, g, b, params):
    h, s, l = _rgb_to_hsl(r, g, b)
    sat_gate = _smoothstep(0.03, 0.16, s)
    if sat_gate <= 1e-4:
        return r, g, b
    dh = ds = dl = 0.0
    for name, center, width in HSL_BANDS:
        bh = params.get(f"hsl{name}H", 0.0)
        bs = params.get(f"hsl{name}S", 0.0)
        bl = params.get(f"hsl{name}L", 0.0)
        if not (bh or bs or bl):
            continue
        dist = abs(((h - center + 180.0) % 360.0) - 180.0)
        if dist < width:
            w = 0.5 * (1.0 + math.cos(math.pi * dist / width))
            dh += bh * w
            ds += bs * w
            dl += bl * w
    if not (dh or ds or dl):
        return r, g, b
    h2 = (h + dh * 32.0 * sat_gate) % 360.0
    s2 = _clamp01(s * (1.0 + ds * 0.75 * sat_gate))
    l2 = _clamp01(l + dl * 0.28 * sat_gate * (1.0 - abs(2.0 * l - 1.0) * 0.65))
    return _hsl_to_rgb(h2, s2, l2)


def bake_recipe_to_samples(params, document=None, grid_size=32):
    """Bake active LUT + full color recipe into a 3D LUT sample tuple (for .CUBE/.XMP export)."""
    p = normalize_params(params)
    lut_samples = document.samples if document is not None else None
    lut_size = document.size if document is not None else 0
    inv = 1.0 / (grid_size - 1)
    coords = [i * inv for i in range(grid_size)]
    table = []
    append = table.append
    for bv in coords:
        for gv in coords:
            for rv in coords:
                append(grade_rgb_point(rv, gv, bv, p, lut_samples, lut_size))
    return tuple(table)


def bake_combined_lut(params, document=None, grid_size=33):
    """Bake all point-wise color adjustments + optional 3D LUT into one Color3DLUT."""
    p = normalize_params(params)
    lut_samples = document.samples if document is not None else None
    lut_size = document.size if document is not None else 0

    color_neutral = all(abs(p[k]) <= 1e-4 for k in POINT_KEYS)
    if color_neutral:
        if document is None or p["strength"] <= 1e-4:
            return None
        if p["strength"] >= 0.9999:
            return ImageFilter.Color3DLUT(document.size, document.samples, channels=3)

    table = bake_recipe_to_samples(p, document=document, grid_size=grid_size)
    return ImageFilter.Color3DLUT(grid_size, table, channels=3)


def copy_image_to_clipboard(image):
    """Copy a Pillow RGB image onto the system clipboard (Windows / macOS / Linux)."""
    if sys.platform == "darwin":
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as stream:
                tmp_path = Path(stream.name)
            image.convert("RGB").save(tmp_path, format="PNG")
            script = f'set the clipboard to (read (POSIX file "{tmp_path}") as «class PNGf»)'
            subprocess.run(["osascript", "-e", script], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return
        finally:
            if tmp_path and tmp_path.exists():
                tmp_path.unlink(missing_ok=True)
    if sys.platform != "win32":
        buf = BytesIO()
        image.convert("RGB").save(buf, format="PNG")
        png_bytes = buf.getvalue()
        if shutil.which("wl-copy"):
            subprocess.run(["wl-copy", "--type", "image/png"], input=png_bytes, check=True)
            return
        if shutil.which("xclip"):
            subprocess.run(["xclip", "-selection", "clipboard", "-t", "image/png"], input=png_bytes, check=True)
            return
        raise RuntimeError("当前 Linux 环境未找到 wl-copy 或 xclip 剪贴板工具。")
    buf = BytesIO()
    image.convert("RGB").save(buf, format="BMP")
    dib_data = buf.getvalue()[14:]  # Strip 14-byte BITMAPFILEHEADER -> pure CF_DIB

    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    kernel32.GlobalAlloc.argtypes = [ctypes.c_uint, ctypes.c_size_t]
    kernel32.GlobalAlloc.restype = ctypes.c_void_p
    kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalFree.argtypes = [ctypes.c_void_p]
    user32.OpenClipboard.argtypes = [ctypes.c_void_p]
    user32.SetClipboardData.argtypes = [ctypes.c_uint, ctypes.c_void_p]
    user32.SetClipboardData.restype = ctypes.c_void_p

    hglobal = kernel32.GlobalAlloc(0x0002, len(dib_data))  # GMEM_MOVEABLE
    if not hglobal:
        raise RuntimeError("无法分配剪贴板内存。")
    ptr = kernel32.GlobalLock(hglobal)
    if not ptr:
        kernel32.GlobalFree(hglobal)
        raise RuntimeError("无法锁定剪贴板内存。")
    ctypes.memmove(ptr, dib_data, len(dib_data))
    kernel32.GlobalUnlock(hglobal)

    if not user32.OpenClipboard(None):
        kernel32.GlobalFree(hglobal)
        raise RuntimeError("系统剪贴板正被占用，请稍后重试。")
    try:
        user32.EmptyClipboard()
        if not user32.SetClipboardData(8, hglobal):  # CF_DIB = 8
            kernel32.GlobalFree(hglobal)
            raise RuntimeError("写入剪贴板失败。")
        hglobal = None  # Ownership transferred to Windows clipboard
    finally:
        user32.CloseClipboard()
        if hglobal:
            kernel32.GlobalFree(hglobal)


def _load_font(size, bold=False, mono=False):
    px = max(10, int(size))
    candidates = []
    if mono:
        if sys.platform == "win32":
            win_fonts = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
            candidates.append(win_fonts / ("consolab.ttf" if bold else "consola.ttf"))
        elif sys.platform == "darwin":
            candidates.extend([
                Path("/System/Library/Fonts/Menlo.ttc"),
                Path("/System/Library/Fonts/SFNSMono.ttf"),
            ])
        else:
            candidates.extend([
                Path("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"),
            ])
    candidates.extend([
        ROOT / "fonts" / ("Inter-Bold.otf" if bold else "Inter-Regular.otf"),
        ROOT / "fonts" / "Inter-Medium.otf",
    ])
    if sys.platform == "win32":
        win_fonts = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
        candidates.extend([
            win_fonts / ("msyhbd.ttc" if bold else "msyh.ttc"),
            win_fonts / ("segoeuib.ttf" if bold else "segoeui.ttf"),
        ])
    elif sys.platform == "darwin":
        candidates.extend([
            Path("/System/Library/Fonts/PingFang.ttc"),
            Path("/System/Library/Fonts/SFNS.ttf"),
            Path("/System/Library/Fonts/HelveticaNeue.ttc"),
            Path("/Library/Fonts/Arial Unicode.ttf"),
        ])
    else:
        candidates.extend([
            Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc" if bold else "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
            Path("/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
        ])
    for path in candidates:
        if path.is_file():
            try:
                return ImageFont.truetype(str(path), px)
            except OSError:
                continue
    try:
        return ImageFont.load_default(size=px)
    except TypeError:
        return ImageFont.load_default()


def _apply_sharpen(image, strength):
    if strength <= 1e-4:
        return image
    percent = int(round(strength * 145))
    return image.filter(ImageFilter.UnsharpMask(radius=1.2, percent=percent, threshold=2))


def _apply_vignette(image, strength):
    if strength <= 1e-4:
        return image
    mw, mh = 160, 160
    mask_data = bytearray(mw * mh)
    idx = 0
    for y in range(mh):
        dy = (y + 0.5) / mh - 0.5
        dy2 = dy * dy
        for x in range(mw):
            dx = (x + 0.5) / mw - 0.5
            dist = math.sqrt(dx * dx + dy2) * 1.41421356
            v = 1.0 - strength * 0.65 * _smoothstep(0.32, 1.12, dist)
            mask_data[idx] = max(0, min(255, int(round(v * 255.0))))
            idx += 1
    mask = Image.frombytes("L", (mw, mh), bytes(mask_data)).resize(image.size, Image.Resampling.BILINEAR)
    dark = Image.new("RGB", image.size, (0, 0, 0))
    return Image.composite(image, dark, mask)


def _apply_grain(image, strength):
    if strength <= 1e-4:
        return image
    w, h = image.size
    tile_w, tile_h = min(w, 512), min(h, 512)
    sigma = max(4.0, strength * 38.0)
    noise_tile = Image.effect_noise((tile_w, tile_h), sigma)
    if tile_w == w and tile_h == h:
        noise = noise_tile
    else:
        noise = Image.new("L", (w, h))
        for y in range(0, h, tile_h):
            for x in range(0, w, tile_w):
                noise.paste(noise_tile, (x, y))
    noise_rgb = Image.merge("RGB", (noise, noise, noise))
    alpha = min(0.35, strength * 0.24)
    return Image.blend(image, ImageChops.soft_light(image, noise_rgb), alpha)


def _apply_halation(image, strength):
    """Cinematic warm highlight bloom (Cinestill 800T / Pro-Mist halation)."""
    if strength <= 1e-4:
        return image
    w, h = image.size
    bw = max(64, w // 4)
    bh = max(64, h // 4)
    small = image.resize((bw, bh), Image.Resampling.BILINEAR)
    # Extract bright pixels (> 188) and tint warm-amber/crimson
    r, g, b = small.split()
    lum = small.convert("L")
    hi_mask = lum.point(lambda v: 0 if v < 180 else int(min(255, (v - 180) * 3.4)))
    warm_r = ImageChops.multiply(r, hi_mask)
    warm_g = ImageChops.multiply(g, hi_mask).point(lambda v: int(v * 0.72))
    warm_b = ImageChops.multiply(b, hi_mask).point(lambda v: int(v * 0.42))
    bloom = Image.merge("RGB", (warm_r, warm_g, warm_b))
    radius = max(4.0, min(bw, bh) * 0.032)
    bloom = bloom.filter(ImageFilter.GaussianBlur(radius=radius)).resize((w, h), Image.Resampling.BICUBIC)
    screened = ImageChops.screen(image, bloom)
    return Image.blend(image, screened, min(0.85, strength * 0.78))


def _apply_aberration(image, strength):
    """Subtle vintage lens chromatic dispersion (horizontal R/B shift)."""
    if strength <= 1e-4:
        return image
    w, h = image.size
    shift = max(1, int(round(min(w, h) * 0.0038 * strength)))
    r, g, b = image.split()
    r_shifted = ImageChops.offset(r, shift, 0)
    b_shifted = ImageChops.offset(b, -shift, 0)
    # Clean edge wrap artifacts
    r_shifted.paste(r.crop((0, 0, shift, h)), (0, 0))
    b_shifted.paste(b.crop((w - shift, 0, w, h)), (w - shift, 0))
    return Image.merge("RGB", (r_shifted, g, b_shifted))


def _paste_rounded(canvas, photo, pos, radius, shadow=False):
    w, h = photo.size
    if shadow:
        off = max(2, int(round(min(w, h) * 0.005)))
        blur_r = max(4, int(round(min(w, h) * 0.012)))
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        x0, y0 = pos
        ImageDraw.Draw(layer).rounded_rectangle(
            (x0, y0 + off, x0 + w, y0 + h + off),
            radius=max(0, radius),
            fill=(0, 0, 0, 68),
        )
        layer = layer.filter(ImageFilter.GaussianBlur(radius=blur_r))
        composited = Image.alpha_composite(canvas.convert("RGBA"), layer).convert("RGB")
        canvas.paste(composited, (0, 0))
    if radius <= 0:
        canvas.paste(photo, pos)
        return
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w, h), radius=radius, fill=255)
    canvas.paste(photo, pos, mask)


def _resolve_frame_bg(style, frame_bg):
    if frame_bg in FRAME_BG_PRESETS:
        return FRAME_BG_PRESETS[frame_bg]
    if style in ("exif_dark",):
        return FRAME_BG_PRESETS["charcoal"]
    if style in ("film35", "film120", "cinema"):
        return FRAME_BG_PRESETS["obsidian"]
    return FRAME_BG_PRESETS["warm"]


def _is_dark_rgb(rgb):
    return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) < 128


def _apply_border(image, params, meta=None):
    """Render 11 realistic gallery / EXIF / 35mm / 120 / frosted / cinema / date-stamp frames."""
    style = params.get("border", "none")
    if style == "none":
        return image
    meta = meta or {}
    w, h = image.size
    short = min(w, h)
    scale = float(params.get("borderScale", 1.0))
    fscale = float(params.get("frameFontScale", 1.0))
    radius_px = int(round(float(params.get("borderRadius", 0.0)) * short * 0.045))
    use_shadow = bool(params.get("frameShadow", True))

    lut_name = str(meta.get("lutName") or "").strip()
    default_sig = str(meta.get("defaultSignature") or "").strip()
    auto_camera = str(meta.get("camera") or "").strip() or str(meta.get("lens") or "").strip() or "DIGITAL CAMERA"
    lens_str = str(meta.get("lens") or "").strip()
    auto_specs = str(meta.get("specs") or "").strip() or f"{w} × {h}"
    auto_date = str(meta.get("date") or "").strip() or datetime.now().strftime("%Y.%m.%d")

    camera = (params.get("customCamera") or auto_camera) if params.get("showCamera", True) else ""
    lens_show = lens_str if (params.get("showLens", False) and lens_str and lens_str.lower() != camera.lower()) else ""
    specs = (params.get("customSpecs") or auto_specs) if params.get("showExif", True) else ""
    caption = params.get("customCaption") or default_sig or lut_name
    date_text = auto_date if params.get("showDate", True) else ""

    bg = _resolve_frame_bg(style, params.get("frameBg", "auto"))
    dark = _is_dark_rgb(bg)
    ink = (242, 242, 238) if dark else (28, 28, 27)
    muted = (152, 152, 146) if dark else (128, 128, 122)
    accent = ACCENT_DOT_COLORS.get(params.get("accentDot", "red"), (204, 68, 56))

    if style == "date_stamp":
        # 90s quartz analog camera glowing orange-red date imprint directly on bottom-right
        stamp_str = params.get("customCaption") or ""
        if not stamp_str:
            parts = date_text.split(".") if date_text else datetime.now().strftime("%Y.%m.%d").split(".")
            if len(parts) == 3:
                stamp_str = f"'{parts[0][-2:]}  {parts[1]}  {parts[2]}"
            else:
                stamp_str = date_text or datetime.now().strftime("'%y  %m  %d")
        f_size = max(16, int(round(short * 0.044 * scale * fscale)))
        font = _load_font(f_size, bold=True, mono=True)
        pad_x = max(16, int(round(w * 0.055)))
        pad_y = max(14, int(round(h * 0.052)))
        glow_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        gdraw = ImageDraw.Draw(glow_layer)
        pos = (w - pad_x, h - pad_y)
        gdraw.text(pos, stamp_str, fill=(255, 76, 20, 210), font=font, anchor="rb")
        glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(radius=max(2, f_size * 0.14)))
        crisp_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(crisp_layer).text(pos, stamp_str, fill=(255, 138, 52, 240), font=font, anchor="rb")
        out_rgba = Image.alpha_composite(image.convert("RGBA"), glow_layer)
        out_rgba = Image.alpha_composite(out_rgba, crisp_layer)
        return out_rgba.convert("RGB")

    if style == "classic":
        pad = max(12, int(round(short * 0.052 * scale)))
        canvas = Image.new("RGB", (w + pad * 2, h + pad * 2), bg)
        _paste_rounded(canvas, image, (pad, pad), radius_px, shadow=use_shadow)
        return canvas

    if style == "gallery_mat":
        # Thick museum mat board with fine recessed bevel & centered exhibition plaque
        pad_x = max(28, int(round(short * 0.115 * scale)))
        pad_top = max(28, int(round(short * 0.110 * scale)))
        pad_bot = max(56, int(round(short * 0.185 * scale)))
        canvas = Image.new("RGB", (w + pad_x * 2, h + pad_top + pad_bot), bg)
        draw = ImageDraw.Draw(canvas)
        bevel = (56, 56, 52) if dark else (212, 210, 204)
        b_pad = max(2, int(round(short * 0.004)))
        draw.rounded_rectangle(
            (pad_x - b_pad, pad_top - b_pad, pad_x + w + b_pad, pad_top + h + b_pad),
            radius=max(0, radius_px + 1),
            outline=bevel,
            width=max(1, int(round(short * 0.002))),
        )
        _paste_rounded(canvas, image, (pad_x, pad_top), radius_px, shadow=use_shadow)
        draw = ImageDraw.Draw(canvas)
        f_title = _load_font(max(12, int(pad_bot * 0.16 * fscale)), bold=True)
        f_sub = _load_font(max(10, int(pad_bot * 0.11 * fscale)), bold=False)
        cy = pad_top + h + int(pad_bot * 0.46)
        title_line = camera or caption
        sub_line = "  ·  ".join(p for p in (lens_show, specs, date_text) if p)
        if title_line:
            draw.text((canvas.width // 2, cy), title_line.upper(), fill=ink, font=f_title, anchor="mm")
        if sub_line:
            draw.text((canvas.width // 2, cy + int(pad_bot * 0.21)), sub_line, fill=muted, font=f_sub, anchor="mm")
        return canvas

    if style == "cinema":
        # Widescreen cinema letterbox bars top & bottom with subtitle line
        bar = max(38, int(round(h * 0.125 * scale)))
        film_bg = bg if dark else (12, 11, 10)
        canvas = Image.new("RGB", (w, h + bar * 2), film_bg)
        canvas.paste(image, (0, bar))
        draw = ImageDraw.Draw(canvas)
        sub_text = params.get("customCaption") or "  ·  ".join(p for p in (camera, specs) if p) or caption
        if sub_text:
            f_sub = _load_font(max(12, int(bar * 0.25 * fscale)), bold=False)
            draw.text((w // 2, bar + h + bar // 2), sub_text, fill=(238, 232, 214), font=f_sub, anchor="mm")
        return canvas

    if style == "polaroid":
        side = max(12, int(round(short * 0.048 * scale)))
        bottom = max(48, int(round(short * 0.18 * scale)))
        canvas = Image.new("RGB", (w + side * 2, h + side + bottom), bg)
        _paste_rounded(canvas, image, (side, side), radius_px, shadow=use_shadow)
        draw = ImageDraw.Draw(canvas)
        title_line = caption or camera
        sub_parts = [p for p in (camera if camera != title_line else "", lens_show, specs, date_text) if p]
        sub_line = "  ·  ".join(sub_parts)
        f_title = _load_font(max(13, int(bottom * 0.21 * fscale)), bold=True)
        f_sub = _load_font(max(11, int(bottom * 0.14 * fscale)), bold=False)
        cy = side + h + int(bottom * (0.42 if sub_line else 0.52))
        if title_line:
            draw.text((canvas.width // 2, cy), title_line, fill=ink, font=f_title, anchor="mm")
        if sub_line:
            draw.text((canvas.width // 2, cy + int(bottom * 0.24)), sub_line, fill=muted, font=f_sub, anchor="mm")
        return canvas

    if style in ("exif_light", "exif_dark"):
        side = max(10, int(round(short * 0.032 * scale)))
        bar = max(50, int(round(short * 0.135 * scale)))
        canvas = Image.new("RGB", (w + side * 2, h + side + bar), bg)
        _paste_rounded(canvas, image, (side, side), radius_px, shadow=use_shadow)
        draw = ImageDraw.Draw(canvas)
        f_cam = _load_font(max(13, int(bar * 0.25 * fscale)), bold=True)
        f_sub = _load_font(max(11, int(bar * 0.17 * fscale)), bold=False)
        mid_y = side + h + bar // 2
        pad_x = side + max(8, int(bar * 0.16))
        if camera or caption:
            if accent is not None:
                dot_r = max(3, int(bar * 0.052))
                draw.ellipse((pad_x, mid_y - dot_r, pad_x + dot_r * 2, mid_y + dot_r), fill=accent)
                left_x = pad_x + dot_r * 2 + max(8, int(bar * 0.12))
            else:
                left_x = pad_x
            primary_left = camera or caption
            sub_parts = [p for p in (lens_show, caption if (camera and caption and caption != camera) else "") if p]
            sub_left = "  ·  ".join(sub_parts)
            if sub_left:
                draw.text((left_x, mid_y - int(bar * 0.11)), primary_left, fill=ink, font=f_cam, anchor="lm")
                draw.text((left_x, mid_y + int(bar * 0.15)), sub_left, fill=muted, font=f_sub, anchor="lm")
            else:
                draw.text((left_x, mid_y), primary_left, fill=ink, font=f_cam, anchor="lm")
        right_x = canvas.width - pad_x
        if specs and date_text:
            draw.text((right_x, mid_y - int(bar * 0.11)), specs, fill=ink, font=f_cam, anchor="rm")
            draw.text((right_x, mid_y + int(bar * 0.15)), date_text, fill=muted, font=f_sub, anchor="rm")
        elif specs or date_text:
            draw.text((right_x, mid_y), specs or date_text, fill=ink, font=f_cam, anchor="rm")
        return canvas

    if style == "film35":
        # Photorealistic 35mm celluloid negative border: tall rounded sprockets,
        # subtle recessed rims, camera-gate corner bevel, glowing amber edge imprint.
        rail = max(44, int(round(short * 0.145 * scale)))
        side = max(14, int(round(short * 0.032 * scale)))
        film_base = bg if dark else (13, 12, 11)
        canvas = Image.new("RGB", (w + side * 2, h + rail * 2), film_base)
        gate_r = max(radius_px, max(2, int(round(short * 0.005))))
        # Subtle warm darkroom gate outline around exposed frame
        draw = ImageDraw.Draw(canvas)
        draw.rounded_rectangle((side - 2, rail - 2, side + w + 2, rail + h + 2),
                               radius=gate_r + 1, outline=(46, 36, 26), width=max(1, int(short * 0.002)))
        _paste_rounded(canvas, image, (side, rail), gate_r)
        # Authentic 135 sprocket proportions: tall rounded rectangles (width ~ 0.72 * height)
        hole_h = max(16, int(round(rail * 0.44)))
        hole_w = max(11, int(round(hole_h * 0.72)))
        pitch = int(round(hole_w * 2.25))
        s_rad = max(3, int(round(hole_w * 0.26)))
        top_y = int(round(rail * 0.15))
        bot_y = rail + h + rail - top_y - hole_h
        # Center sprocket row symmetrically across width
        avail = canvas.width - side * 2
        count = max(3, (avail + pitch - hole_w) // pitch)
        row_w = (count - 1) * pitch + hole_w
        start_x = (canvas.width - row_w) // 2
        for i in range(count):
            hx = start_x + i * pitch
            # Dark rim + light-table ivory glow inside punched sprocket
            for hy in (top_y, bot_y):
                draw.rounded_rectangle((hx - 1, hy - 1, hx + hole_w + 1, hy + hole_h + 1),
                                       radius=s_rad + 1, fill=(5, 5, 5))
                draw.rounded_rectangle((hx, hy, hx + hole_w, hy + hole_h),
                                       radius=s_rad, fill=(239, 236, 228))
        # Glowing Kodak/Fuji amber rebate edge markings
        amber = (232, 156, 68)
        amber_dim = (196, 126, 52)
        f_mark = _load_font(max(11, int(rail * 0.21)), bold=True, mono=True)
        top_text_y = rail - int(rail * 0.20)
        bot_text_y = rail + h + int(rail * 0.20)
        stock_label = f"FILM 400  ·  {(caption or lut_name).upper()}"
        draw.text((side + 6, top_text_y), stock_label, fill=amber, font=f_mark, anchor="lm")
        draw.text((canvas.width // 2, top_text_y), "24", fill=amber_dim, font=f_mark, anchor="mm")
        draw.text((canvas.width - side - 6, top_text_y), "▶ 24A", fill=amber, font=f_mark, anchor="rm")
        left_bot = "  ·  ".join(p for p in (camera, specs) if p)
        if left_bot:
            draw.text((side + 6, bot_text_y), left_bot.upper(), fill=amber_dim, font=f_mark, anchor="lm")
        if date_text:
            draw.text((canvas.width - side - 6, bot_text_y), date_text, fill=amber, font=f_mark, anchor="rm")
        return canvas

    if style == "film120":
        # Authentic Hasselblad / Mamiya 120 medium-format border with iconic V-notches
        side = max(24, int(round(short * 0.068 * scale)))
        rail = max(36, int(round(short * 0.095 * scale)))
        film_base = bg if dark else (14, 13, 12)
        canvas = Image.new("RGB", (w + side * 2, h + rail * 2), film_base)
        gate_r = max(radius_px, max(2, int(round(short * 0.004))))
        _paste_rounded(canvas, image, (side, rail), gate_r)
        draw = ImageDraw.Draw(canvas)
        # Signature medium-format left-edge V-notches biting gently into the film gate
        nv = max(5, int(round(short * 0.012)))
        for frac in (0.19, 0.25):
            ny = rail + int(round(h * frac))
            draw.polygon([(side - 1, ny - nv), (side + nv, ny), (side - 1, ny + nv)], fill=film_base)
        # Subtle warm ivory/gold medium-format rebate markings
        mark = (224, 198, 148)
        mark_dim = (158, 144, 118)
        f_mark = _load_font(max(11, int(rail * 0.25)), bold=True, mono=True)
        top_y = rail // 2
        bot_y = rail + h + rail // 2
        draw.text((side, top_y), f"120  ·  {(caption or lut_name).upper()}", fill=mark, font=f_mark, anchor="lm")
        draw.text((canvas.width - side, top_y), "6×7  ·  08", fill=mark_dim, font=f_mark, anchor="rm")
        left_bot = "  ·  ".join(p for p in (camera, specs) if p)
        if left_bot:
            draw.text((side, bot_y), left_bot.upper(), fill=mark_dim, font=f_mark, anchor="lm")
        if date_text:
            draw.text((canvas.width - side, bot_y), date_text, fill=mark, font=f_mark, anchor="rm")
        return canvas

    if style == "blur_glass":
        pad_x = max(28, int(round(short * 0.088 * scale)))
        pad_top = max(28, int(round(short * 0.088 * scale)))
        pad_bot = max(58, int(round(short * 0.17 * scale)))
        cw, ch = w + pad_x * 2, h + pad_top + pad_bot
        bg_small = image.resize((max(32, cw // 8), max(32, ch // 8)), Image.Resampling.BILINEAR)
        backdrop = bg_small.filter(ImageFilter.GaussianBlur(radius=8)).resize((cw, ch), Image.Resampling.BICUBIC)
        backdrop = Image.blend(backdrop, Image.new("RGB", (cw, ch), (16, 16, 16)), 0.30).convert("RGBA")
        r = max(radius_px, max(8, int(round(short * 0.020))))
        shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        sdraw = ImageDraw.Draw(shadow)
        off = max(4, int(round(short * 0.012)))
        sdraw.rounded_rectangle((pad_x, pad_top + off, pad_x + w, pad_top + h + off),
                                radius=r, fill=(0, 0, 0, 130))
        shadow = shadow.filter(ImageFilter.GaussianBlur(radius=max(10, int(round(short * 0.028)))))
        backdrop = Image.alpha_composite(backdrop, shadow)
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, w, h), radius=r, fill=255)
        backdrop.paste(image.convert("RGBA"), (pad_x, pad_top), mask)
        result = backdrop.convert("RGB")
        draw = ImageDraw.Draw(result)
        f_title = _load_font(max(13, int(pad_bot * 0.21)), bold=True)
        f_sub = _load_font(max(11, int(pad_bot * 0.145)), bold=False)
        cy = pad_top + h + int(pad_bot * 0.43)
        title_line = camera or caption
        sub_line = "  ·  ".join(p for p in (specs, date_text) if p)
        if title_line:
            draw.text((cw // 2, cy), title_line, fill=(250, 250, 248), font=f_title, anchor="mm")
        if sub_line:
            draw.text((cw // 2, cy + int(pad_bot * 0.24)), sub_line, fill=(216, 216, 212), font=f_sub, anchor="mm")
        return result

    return image


def _solve_perspective_coeffs(dst_pts, src_pts):
    """Solve 8x8 linear system for Pillow Image.Transform.PERSPECTIVE coefficients (dst -> src)."""
    matrix = []
    rhs = []
    for (x, y), (u, v) in zip(dst_pts, src_pts):
        matrix.append([x, y, 1.0, 0.0, 0.0, 0.0, -u * x, -u * y])
        rhs.append(u)
        matrix.append([0.0, 0.0, 0.0, x, y, 1.0, -v * x, -v * y])
        rhs.append(v)
    n = 8
    # Gaussian elimination with partial pivoting (pure Python, zero extra dependencies)
    aug = [row + [val] for row, val in zip(matrix, rhs)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(aug[r][col]))
        if abs(aug[pivot][col]) < 1e-12:
            return (1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0)
        if pivot != col:
            aug[col], aug[pivot] = aug[pivot], aug[col]
        diag = aug[col][col]
        for j in range(col, n + 1):
            aug[col][j] /= diag
        for r in range(n):
            if r != col:
                factor = aug[r][col]
                if factor != 0.0:
                    for j in range(col, n + 1):
                        aug[r][j] -= factor * aug[col][j]
    return tuple(aug[i][n] for i in range(n))


def _largest_rotated_rect(w, h, angle_rad):
    """Compute maximum inscribed axis-aligned rectangle (cw, ch) inside a rotated w x h image."""
    if w <= 0 or h <= 0:
        return (1, 1)
    angle = abs(angle_rad) % math.pi
    if angle > math.pi / 2:
        angle = math.pi - angle
    if angle < 1e-6:
        return (w, h)
    sin_a = math.sin(angle)
    cos_a = math.cos(angle)
    # Standard closed-form inscribed rectangle inside rotated rectangle
    width_is_longer = w >= h
    side_long, side_short = (w, h) if width_is_longer else (h, w)
    if side_short <= 2.0 * sin_a * cos_a * side_long or abs(sin_a - cos_a) < 1e-6:
        x = 0.5 * side_short
        if width_is_longer:
            wr, hr = x / sin_a, x / cos_a
        else:
            wr, hr = x / cos_a, x / sin_a
    else:
        cos_2a = cos_a * cos_a - sin_a * sin_a
        wr = (w * cos_a - h * sin_a) / cos_2a
        hr = (h * cos_a - w * sin_a) / cos_2a
    return (max(1, min(w, int(math.floor(wr)))), max(1, min(h, int(math.floor(hr)))))


def _apply_geometry(image, params):
    """Apply 90° rotate/flip, perspective warp, black-edge-free straighten, stretch, and crop."""
    out = image
    rot = int(params.get("rotate", 0) or 0) % 360
    if rot == 90:
        out = out.transpose(Image.Transpose.ROTATE_270)
    elif rot == 180:
        out = out.transpose(Image.Transpose.ROTATE_180)
    elif rot == 270:
        out = out.transpose(Image.Transpose.ROTATE_90)
    if params.get("flipH"):
        out = ImageOps.mirror(out)
    if params.get("flipV"):
        out = ImageOps.flip(out)

    # Perspective (vertical / horizontal keystone) with guaranteed zero black borders
    pv = float(params.get("perspV", 0.0) or 0.0)
    ph = float(params.get("perspH", 0.0) or 0.0)
    if (abs(pv) > 1e-4 or abs(ph) > 1e-4) and out.width > 4 and out.height > 4:
        w, h = out.size
        # Inset source corners proportionally so every destination pixel lands inside the image
        inset_x = abs(pv) * 0.22 * w
        inset_y = abs(ph) * 0.22 * h
        tl = (inset_x if pv > 0 else 0.0, inset_y if ph > 0 else 0.0)
        tr = (w - inset_x if pv > 0 else float(w), inset_y if ph < 0 else 0.0)
        br = (w - inset_x if pv < 0 else float(w), h - inset_y if ph < 0 else float(h))
        bl = (inset_x if pv < 0 else 0.0, h - inset_y if ph > 0 else float(h))
        dst_pts = [(0.0, 0.0), (float(w), 0.0), (float(w), float(h)), (0.0, float(h))]
        src_pts = [tl, tr, br, bl]
        coeffs = _solve_perspective_coeffs(dst_pts, src_pts)
        out = out.transform((w, h), Image.Transform.PERSPECTIVE, coeffs, resample=Image.Resampling.BICUBIC)

    # Fine straighten rotation + centered max-inscribed rectangle crop (zero black borders)
    straighten = float(params.get("straighten", 0.0) or 0.0)
    if abs(straighten) > 1e-3 and out.width > 2 and out.height > 2:
        w, h = out.size
        # Positive straighten = clockwise, Pillow rotate() is counter-clockwise
        rotated = out.rotate(-straighten, resample=Image.Resampling.BICUBIC, expand=True)
        cw, ch = _largest_rotated_rect(w, h, math.radians(straighten))
        rx0 = (rotated.width - cw) // 2
        ry0 = (rotated.height - ch) // 2
        out = rotated.crop((rx0, ry0, rx0 + cw, ry0 + ch))

    # Area-balanced aspect stretch (-0.4 .. +0.4)
    stretch = float(params.get("aspectStretch", 0.0) or 0.0)
    if abs(stretch) > 1e-4 and out.width > 2 and out.height > 2:
        sx = max(0.6, 1.0 + stretch * 0.5)
        sy = max(0.6, 1.0 - stretch * 0.5)
        nw = max(1, int(round(out.width * sx)))
        nh = max(1, int(round(out.height * sy)))
        out = out.resize((nw, nh), resample=Image.Resampling.BICUBIC)

    # Custom free-box crop or centered preset aspect ratio crop
    aspect_key = params.get("cropAspect", "free")
    cx = float(params.get("cropX", 0.0) or 0.0)
    cy = float(params.get("cropY", 0.0) or 0.0)
    cw_n = float(params.get("cropW", 1.0) if params.get("cropW") is not None else 1.0)
    ch_n = float(params.get("cropH", 1.0) if params.get("cropH") is not None else 1.0)
    has_custom_box = cx > 1e-4 or cy > 1e-4 or abs(cw_n - 1.0) > 1e-4 or abs(ch_n - 1.0) > 1e-4

    if out.width > 1 and out.height > 1:
        w, h = out.size
        if aspect_key == "custom" or has_custom_box:
            x0 = max(0, min(w - 1, int(round(cx * w))))
            y0 = max(0, min(h - 1, int(round(cy * h))))
            bw = max(1, min(w - x0, int(round(cw_n * w))))
            bh = max(1, min(h - y0, int(round(ch_n * h))))
            out = out.crop((x0, y0, x0 + bw, y0 + bh))
        else:
            target_ratio = CROP_ASPECTS.get(aspect_key)
            if target_ratio:
                cur_ratio = w / h
                if abs(cur_ratio - target_ratio) > 1e-3:
                    if cur_ratio > target_ratio:
                        new_w = max(1, int(round(h * target_ratio)))
                        x0 = (w - new_w) // 2
                        out = out.crop((x0, 0, x0 + new_w, h))
                    else:
                        new_h = max(1, int(round(w / target_ratio)))
                        y0 = (h - new_h) // 2
                        out = out.crop((0, y0, w, y0 + new_h))
    return out


def grade_image(image, params, document=None, combined_lut=None, meta=None):
    """Apply geometry + full grading recipe + optical film FX + customizable frame."""
    p = normalize_params(params)
    rgb = image if image.mode == "RGB" else image.convert("RGB")
    rgb = _apply_geometry(rgb, p)
    lut_filter = combined_lut if combined_lut is not None else bake_combined_lut(p, document)
    result = rgb.filter(lut_filter) if lut_filter is not None else rgb.copy()
    if p["aberration"] > 1e-4:
        result = _apply_aberration(result, p["aberration"])
    if p["sharpen"] > 1e-4:
        result = _apply_sharpen(result, p["sharpen"])
    if p["halation"] > 1e-4:
        result = _apply_halation(result, p["halation"])
    if p["vignette"] > 1e-4:
        result = _apply_vignette(result, p["vignette"])
    if p["grain"] > 1e-4:
        result = _apply_grain(result, p["grain"])
    if p["border"] != "none":
        merged_meta = dict(meta or {})
        if document is not None and not merged_meta.get("lutName"):
            merged_meta["lutName"] = document.title.replace("_", " ")
        result = _apply_border(result, p, meta=merged_meta)
    return result


def export_graded_photo(
    source_path,
    output_path,
    params,
    document=None,
    combined_lut=None,
    quality=94,
    meta=None,
    max_edge=0,
    keep_exif=True,
):
    """Load original full-resolution photo, apply grading & frame, and atomically write output."""
    source_path = Path(source_path).resolve()
    output_path = Path(output_path).resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    exif_meta = extract_exif_meta(source_path)
    if meta:
        exif_meta.update({k: v for k, v in meta.items() if v})
    exif = None
    if is_raw_path(source_path):
        if keep_exif:
            _, exif = _extract_raw_embedded_exif_bytes(source_path)
        photo = load_photo_image(source_path, full_res=True)
    else:
        with Image.open(source_path) as raw:
            exif = raw.info.get("exif")
            photo = ImageOps.exif_transpose(raw).convert("RGB")
    graded = grade_image(photo, params, document=document, combined_lut=combined_lut, meta=exif_meta)
    if max_edge and max_edge > 0 and max(graded.size) > max_edge:
        graded.thumbnail((int(max_edge), int(max_edge)), Image.Resampling.LANCZOS)
    suffix = output_path.suffix.lower()
    fmt = "PNG" if suffix == ".png" else "JPEG"
    save_kwargs = {"format": fmt}
    if fmt == "JPEG":
        save_kwargs["quality"] = int(max(70, min(100, quality)))
        save_kwargs["subsampling"] = 0
        if keep_exif and exif:
            save_kwargs["exif"] = exif
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(dir=output_path.parent, prefix=".photo-",
                                         suffix=suffix or ".jpg", delete=False) as stream:
            temp_path = Path(stream.name)
        graded.save(temp_path, **save_kwargs)
        os.replace(temp_path, output_path)
    finally:
        if temp_path and temp_path.exists():
            temp_path.unlink(missing_ok=True)
    return PhotoExportResult(source_path, output_path, graded.width, graded.height)


def export_batch_photos(
    jobs,
    output_dir,
    fmt="jpg",
    quality=94,
    suffix_tag="graded",
    max_edge=0,
    keep_exif=True,
):
    """Export multiple photos in parallel using baked Color3DLUT caching per recipe."""
    output_dir = Path(output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    ext = ".png" if str(fmt).lower() == "png" else ".jpg"
    baked_cache = {}
    used_names = set()
    prepared = []

    for job in jobs:
        source = Path(job["path"]).resolve()
        params = normalize_params(job.get("params"))
        document = job.get("document")
        meta = job.get("meta")
        recipe_key = (
            id(document) if document is not None else None,
            tuple(round(params[k], 4) for k in POINT_KEYS + ("strength",)),
        )
        if recipe_key not in baked_cache:
            baked_cache[recipe_key] = bake_combined_lut(params, document)
        stem = source.stem
        if suffix_tag == "{lut}":
            lut_part = (meta or {}).get("lutName") or (document.title if document else "graded")
            clean_tag = re.sub(r'[<>:"/\\|?*\x00-\x1f\s]+', "_", str(lut_part)).strip("_") or "graded"
            tag = f"_{clean_tag}"
        else:
            tag = f"_{suffix_tag}" if suffix_tag else ""
        candidate = f"{stem}{tag}{ext}"
        counter = 2
        while candidate.lower() in used_names or (output_dir / candidate).exists():
            candidate = f"{stem}{tag}_{counter}{ext}"
            counter += 1
        used_names.add(candidate.lower())
        prepared.append((source, output_dir / candidate, params, document, baked_cache[recipe_key], meta))

    def run_one(entry):
        source, target, params, document, combined_lut, meta = entry
        return export_graded_photo(
            source,
            target,
            params,
            document=document,
            combined_lut=combined_lut,
            quality=quality,
            meta=meta,
            max_edge=max_edge,
            keep_exif=keep_exif,
        )

    if len(prepared) <= 1:
        return [run_one(entry) for entry in prepared]
    workers = min(4, len(prepared), os.cpu_count() or 2)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        return list(pool.map(run_one, prepared))


def encode_lut_rgba8(document):
    """Pack a LutDocument into a compact RGBA8 byte array for WebGL2 TEXTURE_3D."""
    if document is None:
        return 0, b""
    size = document.size
    samples = document.samples
    if size > 33:
        size = 33
        samples = interpolate_3d(samples, document.size, size)
    buf = bytearray(size * size * size * 4)
    offset = 0
    for r, g, b in samples:
        buf[offset] = max(0, min(255, int(round(_clamp01(r) * 255.0))))
        buf[offset + 1] = max(0, min(255, int(round(_clamp01(g) * 255.0))))
        buf[offset + 2] = max(0, min(255, int(round(_clamp01(b) * 255.0))))
        buf[offset + 3] = 255
        offset += 4
    return size, bytes(buf)

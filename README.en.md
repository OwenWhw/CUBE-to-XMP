# CUBE TO XMP

**Offline 3D LUT Bidirectional Converter × 120fps WebGL2 Film Grading Studio**

CUBE TO XMP is a local-first desktop studio built for photographers and colorists. It combines two seamless workflows in one lightweight app: **lossless single & batch `.CUBE` ↔ `.XMP` 3D LUT conversion**, and a **real-time WebGL2 photo grading & batch film-frame studio** with 6-band HSL, split toning, halation, EXIF watermark frames, and recipe baking.

Everything runs 100% locally on your computer — your photos and LUTs never leave your device.

[Download Latest v3.0.0](https://github.com/OwenWhw/CUBE-to-XMP/releases/latest) · [Platforms & Older Versions](docs/DOWNLOADS.md) · [简体中文](README.md) · [v3.0.0 Release Notes](docs/RELEASE_v3.0.0.md)

![CUBE TO XMP Darkroom Studio: real-time WebGL2 split comparison, live RGB histogram, and fixed 3:2 film dock](docs/images/studio.png)

---

## Key Features

### 1. Effortless CUBE ↔ XMP Conversion (Single & Batch)

Smart intent routing makes pure LUT conversion frictionless: when opened without photos, the right inspector defaults directly to **Convert**, ready to import or drag-and-drop `.CUBE` / `.XMP` files for instant export.

![Format Conversion workspace: dual-entry start canvas, compact swatch spec header, and CUBE to XMP converter](docs/images/studio-convert.png)

- **Bidirectional 3D LUT Conversion**: Convert between standard `.CUBE` (2³–65³, 0–1 domain) and Adobe Lightroom / Camera Raw `.XMP` profiles with `RGBTable`.
- **Custom Grid Resampling & Metadata**: Output grids from `16³` to `65³` (XMP capped at `32³` with trilinear resampling), plus custom XMP profile group and description.
- **Instant Swatch Preview Without Photos**: Compact 3:2 color calibration swatches let you evaluate any LUT's tonal curve and color cast even with no photo loaded.
- **Batch LUT Converter**: Select multiple `.CUBE` / `.XMP` files at once and convert the entire set into an output folder in one click.
- **Bake Custom Grades to LUT**: Turn your active LUT + tone, HSL, and split-toning edits into a brand-new `.CUBE` or `.XMP` LUT file for Lightroom, DaVinci Resolve, or Premiere.

---

### 2. Real-Time 120fps WebGL2 Photo Grading & Batch Export

Powered by a custom WebGL2 fragment shader for zero-lag editing, paired with a 1:1 full-resolution Python/Pillow export pipeline.

- **Light & Tone**: LUT strength, Exposure, Contrast, Highlights, Shadows, Whites, Blacks, plus a live 3-channel RGB histogram.
- **Pro Color & Film Look**: Temperature, Tint, Vibrance, Saturation, **6-Band Selective HSL** (Red / Orange / Yellow / Green / Blue / Purple), **Split Toning**, Sharpen, **Film Halation**, **Lens Fringe (Chromatic Aberration)**, Fade, Vignette, and Film Grain.
- **✦ Smart Auto-Grade**: Analyzes luminance headroom, shadow depth, and white balance cast to gently optimize photos while protecting highlights and preserving mood.
- **Crop, Rotate & Flip**: Aspect presets (`Original`, `1:1`, `4:5`, `3:4`, `3:2`, `16:9`, `2.39:1`), 90° rotation, and horizontal/vertical flip.
- **Batch Photo Library & Recipes**: Import multiple photos or full folders via dialog or drag-and-drop, manage them in the **Photo Library**, sync grades across selected shots, save reusable custom recipes, undo/redo (`Ctrl+Z`/`Ctrl+Y`), copy graded photos directly to clipboard (`Ctrl+Shift+C`), or batch export at full resolution.

---

### 3. 11 Photorealistic Film & EXIF Watermark Frames

Automatically extracts camera model, lens, focal length, aperture, shutter speed, ISO, and capture date from photo EXIF/XMP metadata:

![Film & EXIF frames: Darkroom frame with camera model, exposure specs, and Leica red dot accent](docs/images/studio-frame.png)

- **11 Built-in Styles**: None, Classic Border, Gallery Mat, Polaroid, EXIF White, Darkroom Black, 35mm Film Sprockets, 120 Medium Format, Frosted Glass, Cinema Letterbox, and Retro Date Stamp.
- **Deep Customization**: Frame width, corner roundness, font scale, 6 frame backdrops, accent dot colors (Leica Red / Film Amber / Titanium Silver / Hidden), recessed photo shadow, camera quick-presets, and click-to-edit text right on the preview.

---

### 4. Contact-Sheet LUT Library & Multi-Language Desktop UX

![LUT Library: crisp 3:2 contact-sheet previews with pinning and metadata editing](docs/images/library.png)

- **6 Built-in Film-Inspired Looks**: `Astia`, `Classic Chrome`, `Classic Negative`, `Monochrome`, `Provia`, and `Velvia`, plus unlimited local `.CUBE` / `.XMP` imports with custom names, notes, and up to 24 pinned favorites.
- **Fixed 3:2 Multi-Row Film Dock**: Switch cleanly across *Pinned / All / Imported* with zero layout shift; drag the dock handle upward to reveal more rows (never stretching thumbnails), or enter **Edit** mode for 2D drag-to-reorder.
- **5 Languages & Dual Themes**: Simplified Chinese, Traditional Chinese, English, Japanese, and Korean; Paper Light & Darkroom Dark themes; 3 stage backdrops; Focus Canvas (`F`); customizable export preferences; and a 4-step interactive spotlight guide.

---

## Download & Run

Download the portable archive for your OS from the [v3.0.0 release page](https://github.com/OwenWhw/CUBE-to-XMP/releases/tag/v3.0.0):

| System | Download | How to run |
| --- | --- | --- |
| **Windows x64** | `CUBE-TO-XMP-v3.0.0-windows-x64.zip` | Extract all files and launch `CUBE-TO-XMP.exe` (keep `_internal` beside it; requires Edge WebView2 Runtime). |
| **macOS Apple silicon** | `CUBE-TO-XMP-v3.0.0-macos-arm64.zip` | Extract and open `CUBE-TO-XMP.app`. |
| **macOS Intel** | `CUBE-TO-XMP-v3.0.0-macos-x64.zip` | Extract and open `CUBE-TO-XMP.app`. |
| **Linux x64** | `CUBE-TO-XMP-v3.0.0-linux-x64.zip` | Extract and run `CUBE-TO-XMP/CUBE-TO-XMP` (built on Ubuntu 24.04). |

macOS builds are unsigned and unnotarized, so macOS may ask for confirmation on first launch. Verify checksums using `SHA256SUMS.txt`. See [Downloads & Previous Versions](docs/DOWNLOADS.md).

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` (hold) | Peek original photo |
| `F` | Toggle Focus Canvas mode |
| `0` | Reset zoom to 100% |
| `←` / `→` | Previous / next photo in batch queue |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo grading adjustments |
| `Ctrl+C` / `Ctrl+V` | Copy / paste LUT & grading recipe |
| `Ctrl+Shift+C` | Copy graded photo to system clipboard |
| `Ctrl+O` / `Ctrl+P` | Import LUT / Import photos |
| `Ctrl+S` | Export graded photo or converted LUT |

---

## Run From Source

Requires Python 3.12 (zero NumPy dependency):

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe cube_to_xmp.py --dev
```

Run tests & build portable package:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py" -v
.\.venv\Scripts\python.exe cube_to_xmp.py --self-test
.\.venv\Scripts\python.exe tests\smoke_web_ui.py
.\.venv\Scripts\python.exe build.py
```

[MIT License](LICENSE) · [v3.0.0 Release Notes](docs/RELEASE_v3.0.0.md)

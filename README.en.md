# CUBE TO XMP

**Convert `.CUBE` and `.XMP` LUTs in both directions — or grade photos with real-time film looks and EXIF frames.**

Free, portable, and 100% offline. Your photos and LUT files stay on your computer and are never uploaded anywhere.

[**Official Website & Online Tryout**](https://owenwhw.github.io/CUBE-to-XMP/?lang=en) · [Download Latest v3.1.0](https://github.com/OwenWhw/CUBE-to-XMP/releases/latest) · [Older Versions & Checksums](docs/DOWNLOADS.md) · [简体中文](README.md)

![CUBE TO XMP Darkroom Studio: drag the divider to compare original and graded results in real time](docs/images/studio.webp)

---

## What You Can Do

### 1. Convert LUTs in Seconds (CUBE ↔ XMP)
Have `.CUBE` LUTs from DaVinci Resolve or online packs that you want to use in Lightroom / Photoshop Camera Raw — or `.XMP` profiles you want to turn back into `.CUBE`?

![Pure LUT conversion view: drag and drop LUTs and export directly from the right panel](docs/images/studio-convert.webp)

- **Ready right on launch**: With no photo loaded, the right panel automatically opens to **Convert** — just drop a `.CUBE` or `.XMP` file and export.
- **Batch conversion**: Select a whole folder of LUTs and convert them all in one click.
- **Preview looks without a photo**: Built-in color swatch cards show each LUT's tonal curve and color cast immediately.
- **Save your own edits as a new LUT**: Bake your active LUT plus your tone and color tweaks into a brand-new `.CUBE` or `.XMP` file.

---

### 2. Grade Photos in Real Time & Batch Export
Drop in your own photos to test LUTs, fine-tune the look, and export full-resolution images:

- **Smooth real-time preview**: GPU-accelerated sliders, split before/after comparison, and hold-`Space` to peek the original.
- **Complete everyday grading tools**:
  - **Light**: Exposure, Contrast, Highlights, Shadows, Whites, Blacks, plus a live RGB histogram.
  - **Color**: Temperature, Tint, Vibrance, Saturation, 6-band HSL (Red / Orange / Yellow / Green / Blue / Purple), and Split Toning.
  - **Film texture**: Sharpen, Halation glow, subtle chromatic aberration, Fade, Vignette, and Grain.
  - **✦ One-click Auto**: Gently balances brightness, shadows, and color cast while protecting highlights.
- **Crop, rotate & flip**: Quick aspect ratios (`1:1`, `4:5`, `3:4`, `3:2`, `16:9`, `2.39:1`), 90° rotate, and mirror flip.
- **Batch photo library**: Import multiple shots or an entire folder, sync your look across selected photos, and export them all at full resolution — or press `Ctrl+Shift+C` to copy the graded photo straight to your clipboard.

---

### 3. Add Film & Camera EXIF Frames
Choose from **11 built-in frame styles** that automatically read your camera model, lens, focal length, aperture, shutter speed, ISO, and date:

![Film & EXIF frames: camera model, exposure info, and customizable accent dot](docs/images/studio-frame.webp)

- **11 styles**: Classic Border, Gallery Mat, Polaroid, EXIF White, Darkroom Black, 35mm Film Sprockets, 120 Medium Format, Frosted Glass, Cinema Letterbox, and Retro Date Stamp.
- **Easy to customize**: Adjust border thickness, corner radius, text size, backdrop color, accent dot, or click any text right on the preview to edit it.

---

### 4. Keep Your LUT Library Organized

![LUT library: browse built-in and imported looks with large 3:2 previews](docs/images/library.webp)

- **6 built-in film-inspired looks**: Astia, Classic Chrome, Classic Negative, Monochrome, Provia, and Velvia.
- **Local library**: Import as many `.CUBE` / `.XMP` files as you like, search, rename, add notes, pin up to 24 favorites to the studio dock, and drag to reorder them.
- **Comfortable desktop UX**: 5 languages (Simplified Chinese, Traditional Chinese, English, Japanese, Korean), Light & Darkroom themes, and a quick 4-step walkthrough on first launch.

---

## Download & Run

No Python setup required — grab the ZIP for your system on the [v3.1.0 release page](https://github.com/OwenWhw/CUBE-to-XMP/releases/tag/v3.1.0):

| System | Download | How to open |
| --- | --- | --- |
| **Windows** | `CUBE-TO-XMP-v3.1.0-windows-x64.zip` | Extract the full folder and run `CUBE-TO-XMP.exe` (keep `_internal` next to it). |
| **Mac (Apple Silicon)** | `CUBE-TO-XMP-v3.1.0-macos-arm64.zip` | Extract and open `CUBE-TO-XMP.app`. |
| **Mac (Intel)** | `CUBE-TO-XMP-v3.1.0-macos-x64.zip` | Extract and open `CUBE-TO-XMP.app`. |
| **Linux (Ubuntu 24.04)** | `CUBE-TO-XMP-v3.1.0-linux-x64.zip` | Extract and run `CUBE-TO-XMP/CUBE-TO-XMP`. |

> **macOS note**: The app is unsigned, so macOS may ask you to confirm opening it under *System Settings → Privacy & Security* the first time.

---

## Handy Shortcuts

| Shortcut | Action |
| --- | --- |
| Hold `Space` | Peek original photo |
| `F` | Focus mode (hide sidebars and dock) |
| `0` | Reset zoom to 100% |
| `←` / `→` | Previous / next photo |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+C` / `Ctrl+V` | Copy / paste grading recipe |
| `Ctrl+Shift+C` | Copy graded photo to clipboard |
| `Ctrl+S` | Export photo or LUT |

---

## FAQ

- **Why can't some `.XMP` files be converted to `.CUBE`?**
  Lightroom uses `.XMP` for two different things: camera profiles containing a 3D `RGBTable` (convertible), and ordinary slider presets that only store adjustment numbers (not a LUT, so not convertible).
- **Which `.CUBE` files are supported?**
  Standard 3D LUTs (`2³–65³`, domain `0–1`). 1D LUTs are not supported. When exporting `.XMP`, grids larger than `32³` are automatically resampled to `32³` per Adobe's format limit.
- **If I delete the original file, do I lose my imported LUT?**
  No — imported LUTs are copied into your local library folder (accessible anytime from *Settings → LUT library*).

---

<details>
<summary><b>Developers: Run & Build From Source</b></summary>

Requires Python 3.12 (no NumPy required):

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe cube_to_xmp.py --dev
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py" -v
.\.venv\Scripts\python.exe build.py
```

</details>

[MIT License](LICENSE) · [v3.1.0 Release Notes](docs/RELEASE_v3.1.0.md) · [All Downloads](docs/DOWNLOADS.md)

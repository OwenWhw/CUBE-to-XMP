# CUBE TO XMP v3.0.0

这是一次大版本升级：**除了把 `.CUBE` 和 `.XMP` 滤镜互相转换，现在也可以直接在软件里给照片套 LUT 调色、加胶片相框并批量导出**。全程本地离线运行，不上传任何文件。

## 新版主要升级

### 1. 转 LUT 更省心
- **打开即转**：没导入照片时，右侧自动切到「格式转换」，把 `.CUBE` 或 `.XMP` 拖进窗口就能直接导出。
- **批量转换**：支持一次选多个 `.CUBE` / `.XMP` 文件批量转格式。
- **无图看色感**：右侧与底栏自带色卡缩略图，不导入照片也能一眼看出每个滤镜的色调。
- **把调色存成新 LUT**：修完图觉得色调好看，可以直接把当前整套调色导出成一份新的 `.CUBE` 或 `.XMP` 滤镜。

### 2. 新增实时调色修图与批量出图
- **流畅实时调色**：支持曝光、对比度、高光/阴影、黑白色阶、色温色调、6 色分区 HSL、分离色调、锐化、电影光晕、复古色差、褪色、暗角、颗粒，以及一键「✦ 自动」优化。
- **裁剪、旋转与翻转**：常用画幅比例、90° 旋转和镜像翻转都能实时预览。
- **照片库批量处理**：支持多图和整文件夹导入，一键把调色参数同步给多张照片并原图批量导出；支持撤销/重做、保存个人配方、一键复制成片到剪贴板。

### 3. 新增 11 款胶片与相机参数相框
- 内置留白、美术馆画框、拍立得、EXIF 白、暗房黑、35mm 胶片齿孔、120 中画幅、毛玻璃、电影黑边、复古日期印字等 11 种相框。
- 自动读取照片里的相机机型、镜头、焦距/光圈/快门/ISO 与日期，边框样式和文字都能自由改。

### 4. 界面与体验打磨
- 支持 **简体中文 / 繁體中文 / English / 日本語 / 한국어** 5 种语言，浅色纸面与深色暗房双主题，首次打开带 4 步新手引导。
- 底部滤镜栏支持最多固定 24 个常用 LUT、多行展开浏览（不拉伸变形）以及拖动排序。
- 修复 Windows 11 深色模式下窗口圆角缺口，并新增导出画质、分辨率上限、EXIF 隐私保护等实用设置。

## 下载与运行

| 系统 | 下载文件 |
| --- | --- |
| Windows x64 | `CUBE-TO-XMP-v3.0.0-windows-x64.zip` |
| macOS Apple 芯片 | `CUBE-TO-XMP-v3.0.0-macos-arm64.zip` |
| macOS Intel | `CUBE-TO-XMP-v3.0.0-macos-x64.zip` |
| Linux x64 | `CUBE-TO-XMP-v3.0.0-linux-x64.zip` |

解压时请保留完整目录；发布页附带 `SHA256SUMS.txt` 校验文件。Mac 版未做公证签名，首次打开在「系统设置 → 隐私与安全性」允许即可。

---

## English Summary (v3.0.0)

**CUBE TO XMP v3.0.0** upgrades the app into a complete offline **LUT Converter + Real-Time Photo Grading & Film Frame Studio**:

- **Faster LUT Conversion**: Auto-opens the Convert tab when no photo is loaded, adds batch `.CUBE` ↔ `.XMP` conversion, live color swatch previews, and **Bake Current Grade to `.CUBE`/`.XMP`**.
- **Real-Time Photo Grading**: Smooth GPU-accelerated sliders (Light, Color, 6-band HSL, Split Toning, Halation, Chromatic Aberration, Grain), one-click Auto-Grade, Crop/Rotate/Flip, Batch Photo Library, Saved Recipes, Undo/Redo, and Copy-to-Clipboard.
- **11 Film & EXIF Frames**: Classic, Gallery Mat, Polaroid, EXIF White/Dark, 35mm Sprockets, 120 Medium Format, Frosted Glass, Cinema Letterbox, and Date Stamp with automatic EXIF reading and click-to-edit labels.
- **Polished Desktop UX**: 5 languages (ZH / ZH-TW / EN / JA / KO), Light & Darkroom themes, fixed 3:2 multi-row LUT dock with drag-reorder, and customizable export preferences.

[中文介绍](../README.md) · [English Guide](../README.en.md) · [下载说明](DOWNLOADS.md)

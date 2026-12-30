# CUBE TO XMP v3.0.0

**全面进化：从轻量 LUT 转换工具升级为「专业级本地 LUT 双向转换器 × 120fps WebGL2 胶片调色工作台」。**

本次 `v3.0.0` 为重大架构与界面升级，同时打通了「纯 LUT 极速转换」与「实拍照片调色 / 胶片相框 / 批量出图」两大核心工作流，全部操作依然坚持 **100% 本地离线运行、零上传**。

## 核心更新内容

### 1. 纯 LUT 转换体验全面提速
- **智能意图分流**：未导入照片时默认停留在「格式转换」面板；导入或拖放 `.CUBE` / `.XMP` 即可一步导出，导入照片后自动切回「调色修图」。
- **新增批量 LUT 转换**：一次导入多个 `.CUBE` / `.XMP` 文件，批量完成格式互转。
- **紧凑色卡规格头**：不导入照片也能通过 3:2 色彩标定卡实时预览每个 LUT 的影调与色彩倾向。
- **调色配方烘焙导出**：可将当前「LUT + 全部光影/色彩/HSL/分离色调参数」烘焙导出为全新的 `.CUBE` 或 `.XMP` 预设文件。

### 2. 120fps WebGL2 实时调色引擎与照片库
- **GPU 实时调色**：新增 `gpu_grader.js` WebGL2 实时渲染引擎与实时 RGB 三通道直方图，配合高精度 Python/Pillow 1:1 全分辨率导出。
- **专业调色工具集**：覆盖曝光、对比度、高光、阴影、黑白场、色温色调、自然饱和度/饱和度、**6 色段 HSL 局部色彩**、**分离色调**、清晰锐化、**电影光晕（Halation）**、**复古色差**、褪色、暗角、颗粒。
- **✦ 智能一键自动分析**：保护高光余量、温和校正偏色与影调层次。
- **构图、裁切与批量照片库**：支持 7 种画幅比例、90° 旋转、水平/垂直镜像翻转，支持多图与整文件夹导入/拖放、批量同步调色与全分辨率批量导出。
- **高效编辑工作流**：自定义配方收藏、多步撤销/重做（`Ctrl+Z` / `Ctrl+Y`）、配方复制粘贴、一键复制成片到剪贴板（`Ctrl+Shift+C`）。

### 3. 11 款胶片与 EXIF 水印相框
- 内置无边框、留白、美术馆画框、拍立得、EXIF 白、暗房黑、35mm 齿孔胶片、120 中画幅、毛玻璃、电影黑边、复古胶片日期印字 11 种风格。
- 自动解析照片 EXIF/XMP 相机机型、镜头与曝光参数，支持调节边框厚度、圆角、字号、底色、标点颜色、内嵌阴影与点击直改文字。

### 4. 全新现代暗房 UI 与系统级打磨
- **5 种语言**：简体中文、繁體中文、English、日本語、한국어，支持首次启动即选语言与 4 步聚光灯新手引导。
- **固定 3:2 多行底栏**：支持「常用 / 全部 / 我的导入」零跳动切换、最多置顶 24 份 LUT、向上拉动自然展开多行（不拉伸缩略图）及 2D 拖拽排序。
- **Windows 11 视觉细节修复**：修复深色模式下窗口左上/右上角圆角缺口问题，全局采用临界阻尼原生动效与零布局跳动约束。
- **导出偏好与工作区定制**：支持配置默认格式、JPG 画质、长边分辨率上限、EXIF 隐私剥离、命名后缀与默认摄影师签名。

## 下载与运行

| 系统 | 下载文件 |
| --- | --- |
| Windows x64 | `CUBE-TO-XMP-v3.0.0-windows-x64.zip` |
| macOS Apple 芯片 | `CUBE-TO-XMP-v3.0.0-macos-arm64.zip` |
| macOS Intel | `CUBE-TO-XMP-v3.0.0-macos-x64.zip` |
| Linux x64 | `CUBE-TO-XMP-v3.0.0-linux-x64.zip` |

> 各平台均请完整解压后运行；发布页附带 `SHA256SUMS.txt` 校验文件。Windows 需 Edge WebView2 Runtime；macOS 应用未公证，首次打开可能需在系统设置中允许来源。

---

## English Highlights (v3.0.0)

**CUBE TO XMP v3.0.0** evolves into a full offline **3D LUT Bidirectional Converter × 120fps WebGL2 Film Grading Studio**:

- **Streamlined LUT Conversion**: Smart-default to the Convert tab when no photo is loaded, dual-entry start canvas, compact swatch preview header, batch `.CUBE` ↔ `.XMP` conversion, and **Bake Grade Recipe to `.CUBE`/`.XMP`**.
- **Real-Time WebGL2 Photo Studio**: 120fps GPU grading with live RGB histogram, 6-band selective HSL, split toning, film halation, chromatic aberration, highlight-safe Auto-Grade, crop/rotate/flip, multi-photo & folder batch library, saved custom recipes, Undo/Redo, and Copy-to-Clipboard.
- **11 Film & EXIF Frames**: Classic, Gallery Mat, Polaroid, EXIF White/Dark, 35mm Sprockets, 120 Medium Format, Frosted Glass, Cinema Letterbox, and Date Stamp with deep EXIF/XMP extraction and full customization.
- **Refined Cross-Platform Desktop UX**: 5 languages (ZH / ZH-TW / EN / JA / KO), Light & Darkroom themes, fixed 3:2 multi-row LUT dock with 2D drag-reorder and zero layout shift, Windows 11 smooth rounded corners, and configurable export preferences.

[中文说明](../README.md) · [English guide](../README.en.md) · [All downloads](DOWNLOADS.md)

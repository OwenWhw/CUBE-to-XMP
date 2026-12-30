# CUBE TO XMP

**专业级本地 LUT 双向转换器 × 120fps 实时胶片调色工作台**

CUBE TO XMP 是一款面向摄影师、调色师和视觉创作者的**全本地桌面应用**。它同时满足两大核心需求：既能把 `.CUBE` 3D LUT 与 Lightroom / Camera Raw 的 `.XMP` 配置文件**无损双向互转（单文件或批量）**，也能直接导入实拍照片进行 **WebGL2 GPU 实时调色、6 色段 HSL、胶片光晕与 11 款胶片 / EXIF 相框精修**，并一键批量出图。

所有文件、照片与 LUT 全程在你的电脑本地离线处理，绝不上传云端。

[下载最新版 v3.0.0](https://github.com/OwenWhw/CUBE-to-XMP/releases/latest) · [各平台与历史版本](docs/DOWNLOADS.md) · [English](README.en.md) · [v3.0.0 更新日志](docs/RELEASE_v3.0.0.md)

![CUBE TO XMP 暗房工作台：WebGL2 实时分屏对比、RGB 直方图与固定 3:2 胶片灵感栏](docs/images/studio.png)

---

## 核心功能亮点

### 1. 零门槛 CUBE ↔ XMP 双向转换（单文件 & 批量）

专为只需要快速转换 LUT 的场景做了**智能意图分流**：启动未导入照片时，右侧自动切至「格式转换」面板，拖放或点选 `.CUBE` / `.XMP` 即可一步导出。

![纯 LUT 转换模式：双入口引导画布、紧凑色卡规格头与双向格式转换](docs/images/studio-convert.png)

- **双向 3D LUT 互转**：支持标准 `.CUBE`（2³–65³，0–1 输入域）与含 Adobe `RGBTable` 的 `.XMP` 配置文件相互转换。
- **自定义网格重采样与元数据**：输出网格可选 `16³ / 17³ / 25³ / 32³ / 33³ / 64³ / 65³`（XMP 上限 32³，超限自动三线性重采样），支持设置 XMP 分组名称与用途描述。
- **无图也能看色感**：右侧转换规格头与底栏内置 3:2 色彩标定卡实时渲染，不导入照片也能直观判断每个 LUT 的影调与色彩倾向。
- **批量一键转换**：支持一次选择多个 `.CUBE` / `.XMP` 文件，批量统一转换并输出到目标文件夹。
- **调色配方烘焙为新 LUT**：在修图面板调好满意的色彩后，可将「原 LUT + 光影/色彩/HSL/分离色调」整体烘焙并导出为全新的 `.CUBE` 或 `.XMP` 预设文件，直接带进 Lightroom / DaVinci / Premiere 使用。

---

### 2. 120fps WebGL2 实时调色与照片库批量修图

前端基于自定义 WebGL2 着色器实时渲染，后端以纯 Python + Pillow 高精度 1:1 复现出图，拖滑块丝滑无卡顿，支持高分辨率原图导出。

| 模块 | 功能详情 |
| --- | --- |
| **光影控制** | LUT 强度、曝光、对比度、高光、阴影、白色色阶、黑色色阶，配合实时 RGB 三通道直方图。 |
| **色彩精修** | 色温、色调、自然饱和度、饱和度、**6 色段 HSL 局部色彩**（红 / 橙 / 黄 / 绿 / 蓝 / 紫的色相·饱和度·明度）、**分离色调**（高光/阴影独立色相与着色）。 |
| **胶片质感** | 清晰锐化、**电影光晕（Halation）**、**复古色差**、褪色、暗角、胶片颗粒。 |
| **✦ 智能自动优化** | 针对画面直方图、高光余量与色温偏移智能分析，一键提亮暗部、保护高光并自然润色。 |
| **构图与翻转** | 原比例 / `1:1` / `4:5` / `3:4` / `3:2` / `16:9` / `2.39:1` 裁切，支持 90° 顺逆时针旋转与水平/垂直镜像翻转。 |
| **照片库 & 批量工作流** | 支持一次多选或整文件夹导入（或直接拖放进窗口），在「照片库」统一管理、批量同步调色配方与相框，一键全分辨率批量导出。 |
| **配方管理与高效编辑** | 支持保存/套用个人自定义配方、配方复制/粘贴（`Ctrl+C` / `Ctrl+V`）、多步撤销/重做（`Ctrl+Z` / `Ctrl+Y`）、一键复制成片到系统剪贴板（`Ctrl+Shift+C`）。 |

---

### 3. 11 款胶片与 EXIF 水印相框

自动解析照片内嵌的 EXIF / XMP 信息（相机型号、镜头、焦距、光圈、快门、ISO、拍摄日期），并提供高度可定制的暗房装裱体验：

![胶片与 EXIF 相框精修：暗房黑边框、徕卡红标点与拍摄参数水印](docs/images/studio-frame.png)

- **11 种精选风格**：无边框、留白、美术馆画框、拍立得、EXIF 白、暗房黑、35mm 齿孔胶片、120 中画幅、毛玻璃、电影宽银幕黑边、复古胶片日期印字。
- **深度自定义**：自由调节边框厚度、画面圆角、文字大小、6 种边框底色、徕卡红 / 胶片橙 / 钛银灰标点、内嵌阴影，以及机型 / 镜头 / 参数 / 日期开关。
- **快捷机型与点击直改**：支持在预览图上直接点击机型或参数进行修改，内置富士 / 理光 / 索尼 / 徕卡 / 尼康 / 佳能 / iPhone 常用机型快捷标签，并可在设置中配置默认摄影师签名。

---

### 4. LUT 资料库与沉浸式摄影界面

![LUT 资料库：3:2 接触印相式预览与快速置顶管理](docs/images/library.png)

- **内置 6 款胶片灵感 LUT**：`Astia`（柔和人像）、`Classic Chrome`（克制纪实）、`Classic Negative`（复古负片）、`Monochrome`（黑白层次）、`Provia`（自然标准）、`Velvia`（鲜明风景），支持无限导入个人 `.CUBE` / `.XMP` 并持久保存于本地资料库。
- **固定 3:2 接触印相底栏**：工作台底栏支持「常用 / 全部 / 我的导入」零跳动切换，最多可置顶 24 份常用 LUT；向上拖动分隔条可自然展开多行浏览，进入「编辑」模式支持 **2D 自由拖拽排序**。
- **极致打磨的桌面体验**：
  - 5 种界面语言：**简体中文 / 繁體中文 / English / 日本語 / 한국어**（首次启动可选，随时切换）。
  - **浅色纸面 / 深色暗房**双主题，工作台画布提供浅灰 / 中性灰 / 暗黑三种背景底色与一键沉浸模式（`F`）。
  - 导出偏好完整可配：默认格式（JPG / PNG）、JPG 画质、导出长边上限、EXIF 隐私保留/去除、文件名后缀规则、默认摄影师签名。
  - 首次使用提供 4 步聚光灯新手引导，并支持在设置中随时重播或一键重置工作区布局。

---

## 下载与运行

在 [v3.0.0 发布页](https://github.com/OwenWhw/CUBE-to-XMP/releases/tag/v3.0.0) 按系统下载对应免安装包（统一命名 `CUBE-TO-XMP-v版本-系统-架构.zip`）：

| 系统 | 下载文件 | 解压后运行方式 |
| --- | --- | --- |
| **Windows x64** | `CUBE-TO-XMP-v3.0.0-windows-x64.zip` | 解压后运行 `CUBE-TO-XMP.exe`（需保留同级 `_internal` 目录，依赖系统内置 Edge WebView2）。 |
| **macOS Apple 芯片** | `CUBE-TO-XMP-v3.0.0-macos-arm64.zip` | 解压后打开 `CUBE-TO-XMP.app`。 |
| **macOS Intel** | `CUBE-TO-XMP-v3.0.0-macos-x64.zip` | 解压后打开 `CUBE-TO-XMP.app`。 |
| **Linux x64** | `CUBE-TO-XMP-v3.0.0-linux-x64.zip` | 解压后运行 `CUBE-TO-XMP/CUBE-TO-XMP`（基于 Ubuntu 24.04 桌面环境构建）。 |

> 解压时请保持完整文件夹结构。macOS 包暂未进行 Apple 公证签名，首次打开可能需要在「系统设置 → 隐私与安全性」中确认允许。发布页附带 `SHA256SUMS.txt` 供完整性校验，历史版本见 [下载说明](docs/DOWNLOADS.md)。

---

## 常用快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Space`（按住） | 临时查看原片 |
| `F` | 切换沉浸画布模式（隐藏侧栏与底栏） |
| `0` | 重置画布缩放至 100%（支持滚轮缩放与拖拽平移） |
| `←` / `→` | 在批量照片队列中切换上一张 / 下一张 |
| `Ctrl+Z` / `Ctrl+Y` | 撤销 / 重做调色与 LUT 变更 |
| `Ctrl+C` / `Ctrl+V` | 复制 / 粘贴当前 LUT 与调色配方 |
| `Ctrl+Shift+C` | 复制当前成片到系统剪贴板（可直接粘贴聊天/文档） |
| `Ctrl+O` / `Ctrl+P` | 导入 LUT / 导入照片 |
| `Ctrl+S` | 导出当前照片（修图模式）或导出转换后的 LUT（转换模式） |

---

## 格式与兼容性说明

- **CUBE 输入**：支持标准 3D LUT（网格 2³–65³，输入域 `0.0–1.0`）；不支持 1D LUT。
- **XMP 输入**：支持包含 Adobe `RGBTable`（3D 查找表）的相机配置文件；普通的 Lightroom 滑块参数预设不含 3D LUT 数据，不可直接转换为 CUBE。
- **输出网格**：支持 `16 / 17 / 25 / 32 / 33 / 64 / 65`；XMP 协议规范上限为 `32³`，超过时自动平滑重采样。
- **本地资料库位置**：导入的 LUT 会自动复制到本机独立目录（原文件删除后仍可正常使用）：
  - Windows：`%LOCALAPPDATA%\CUBE TO XMP\Library`
  - macOS：`~/Library/Application Support/CUBE TO XMP/Library`
  - Linux：`~/.local/share/CUBE TO XMP/Library`（遵循 `XDG_DATA_HOME`）

> 内置六款风格均为独立调校的胶片色彩灵感预设，与富士胶片官方无隶属关系。

---

## 从源码运行与打包

环境要求：Python 3.12（零 NumPy 依赖，仅需 Pillow 与 pywebview）。

```powershell
# 1. 创建虚拟环境并安装依赖
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 2. 启动应用（加 --dev 可开启前端修改热重载与 F12 开发者工具）
.\.venv\Scripts\python.exe cube_to_xmp.py
.\.venv\Scripts\python.exe cube_to_xmp.py --dev
```

运行测试与打包：

```powershell
# 单元测试 + 资源自检 + Windows WebView2 端到端冒烟测试
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py" -v
.\.venv\Scripts\python.exe cube_to_xmp.py --self-test
.\.venv\Scripts\python.exe tests\smoke_web_ui.py

# 打包绿色免安装可执行程序（需先 pip install pyinstaller）
.\.venv\Scripts\python.exe build.py
```

项目结构：`frontend/`（HTML / CSS / `app.js` / `gpu_grader.js` WebGL2 引擎）、`web_studio.py`（桌面桥接与状态管理）、`photo_grader.py`（图像调色、EXIF 解析、相框渲染与配方烘焙）、`conversion_service.py` & `lut_core.py`（3D LUT 编解码与重采样）、`lut_library.py`（本地持久化资料库）。详见 [转换原理说明](docs/CONVERSION.md) 与 [测试清单](docs/TESTING.md)。

[MIT License](LICENSE) · [v3.0.0 更新日志](docs/RELEASE_v3.0.0.md)

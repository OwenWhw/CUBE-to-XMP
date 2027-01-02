# CUBE TO XMP

**把 `.CUBE` 和 `.XMP` 滤镜互相转换，也可以直接给照片套 LUT 调色、加胶片相框。**

免费、免安装、纯本地运行——你的照片和滤镜文件全程留在自己电脑里，不会上传到任何服务器。

[**访问官方网站 & 在线试转**](https://owenwhw.github.io/CUBE-to-XMP/) · [下载最新版 v3.1.0](https://github.com/OwenWhw/CUBE-to-XMP/releases/latest) · [历史版本与校验](docs/DOWNLOADS.md) · [English](README.en.md)

![CUBE TO XMP 暗房调色工作台：左右拖动即可实时对比原片与调色效果](docs/images/studio.webp)

---

## 这款软件能帮你做什么？

### 1. 只想快速转滤镜格式（CUBE ↔ XMP）
平时从达芬奇、剪映、相机或网上拿到的 `.CUBE` 滤镜，Lightroom 和 Photoshop（Camera Raw）没法直接用。
用它可以直接把 **`.CUBE` 转成 `.XMP`**，也可以把 **`.XMP` 转回 `.CUBE`**。

![纯 LUT 转换界面：打开就能直接导入或拖入滤镜，右侧一键导出](docs/images/studio-convert.webp)

- **打开就能转**：不导入照片时，右侧会自动切到「格式转换」，把文件拖进窗口就能直接导出。
- **支持批量转换**：手头有一堆滤镜时，可以一次全选，批量转换到指定文件夹。
- **没照片也能看颜色**：每个滤镜都自带色卡预览，一眼就能看出偏暖、偏冷还是黑白。
- **调好的颜色也能导出成新 LUT**：在修图时微调出喜欢的色调，可以直接打包导出成一份新的 `.CUBE` 或 `.XMP` 滤镜。

---

### 2. 导入照片，实时套 LUT 调色与批量出图
不只是转格式，你也可以直接把照片拖进来调色、修图并导出高清成片：

- **拖动实时预览**：内置 GPU 加速，拉滑块和切滤镜都很流畅，支持左右分屏对比或按住空格看原片。
- **常用调色功能齐全**：
  - **基础光影**：曝光、对比度、高光、阴影、黑白色阶、实时直方图。
  - **色彩微调**：色温、色调、自然饱和度、饱和度、6 色分区调色（红橙黄绿蓝紫）、高光/阴影分离色调。
  - **胶片质感**：锐化、电影光晕、复古色差、褪色、暗角、颗粒。
  - **一键自动修图**：点一下「✦ 自动」，软件会根据画面明暗和偏色帮你先调好一个舒服的底子。
- **裁剪与翻转**：支持 `1:1`、`4:5`、`3:4`、`3:2`、`16:9`、`2.39:1` 等常用画幅，以及旋转和镜像翻转。
- **一次处理一整批照片**：支持一次导入多张照片或整个文件夹，在「照片库」里把调好的参数一键同步给其他照片，再全分辨率批量导出；也可以 `Ctrl+Shift+C` 直接复制成片粘贴发给朋友。

---

### 3. 给照片加上胶片边框与相机参数水印
自带 **11 种相框样式**，会自动读取照片里的拍摄机型、镜头、焦距、光圈、快门、ISO 和日期：

![胶片与 EXIF 相框效果：自动显示相机型号、曝光参数与自定义签名](docs/images/studio-frame.webp)

- **11 款风格**：留白、美术馆画框、拍立得、EXIF 白、暗房黑、35mm 胶片齿孔、120 中画幅、毛玻璃、电影宽银幕黑边、复古日期印字等。
- **细节自由调**：边框粗细、圆角大小、字号、底色、红点颜色都能调；预览图上的相机型号和参数文字**点一下就能自己改**。

---

### 4. 管理你自己的 LUT 滤镜库

![LUT 资料库：大图浏览所有内置和导入的滤镜，支持改名和置顶](docs/images/library.webp)

- **自带 6 款胶片风格**：柔和人像（Astia）、克制纪实（Classic Chrome）、复古负片（Classic Negative）、黑白层次（Monochrome）、自然标准（Provia）、鲜明风景（Velvia）。
- **轻松整理自己的滤镜**：导入后的 `.CUBE` / `.XMP` 会保存在本机，支持搜索、改名、写备注；可以把最常用的最多 24 个固定到底部快捷栏，还能拖动调整顺序。
- **顺手的小细节**：支持简体中文 / 繁體中文 / English / 日本語 / 한국어 5 种语言，浅色/深色主题随时切，首次打开有 4 步简单引导。

---

## 下载与使用

不需要安装 Python 或配置环境，去 [v3.1.0 发布页](https://github.com/OwenWhw/CUBE-to-XMP/releases/tag/v3.1.0) 下载对应系统的压缩包即可：

| 你的电脑 | 下载哪个文件 | 怎么打开 |
| --- | --- | --- |
| **Windows** | `CUBE-TO-XMP-v3.1.0-windows-x64.zip` | 完整解压后，双击 `CUBE-TO-XMP.exe`（不要把旁边的 `_internal` 文件夹删掉）。 |
| **Mac（M1/M2/M3/M4 芯片）** | `CUBE-TO-XMP-v3.1.0-macos-arm64.zip` | 解压后打开 `CUBE-TO-XMP.app`。 |
| **Mac（Intel 芯片）** | `CUBE-TO-XMP-v3.1.0-macos-x64.zip` | 解压后打开 `CUBE-TO-XMP.app`。 |
| **Linux（Ubuntu 等）** | `CUBE-TO-XMP-v3.1.0-linux-x64.zip` | 解压后运行 `CUBE-TO-XMP/CUBE-TO-XMP`。 |

> **Mac 用户提示**：因为软件没有购买苹果开发者签名，首次打开如果提示“无法验证开发者”，在「系统设置 → 隐私与安全性」里点一下「仍要打开」即可。

---

## 常用快捷键

| 按键 | 作用 |
| --- | --- |
| 按住 `Space`（空格） | 临时看原片 |
| `F` | 沉浸看图（隐藏左右和底部栏） |
| `0` | 缩放还原 100%（滚轮可放大缩小） |
| `←` / `→` | 切换上一张 / 下一张照片 |
| `Ctrl+Z` / `Ctrl+Y` | 撤销 / 重做 |
| `Ctrl+C` / `Ctrl+V` | 复制 / 粘贴当前调色配方 |
| `Ctrl+Shift+C` | 复制成片到剪贴板 |
| `Ctrl+S` | 导出照片或导出 LUT |

---

## 常见问题

- **为什么我导入的某些 `.XMP` 不能转换成 `.CUBE`？**
  Lightroom 里有两种 `.XMP`：一种是带 3D 色彩查找表（`RGBTable`）的配置文件，这种可以互转；另一种只是记录了曝光、饱和度等滑块数值的普通预设，本身不包含 LUT 数据，所以无法直接转换。
- **支持哪些 `.CUBE` 文件？**
  支持常见的标准 3D LUT（`2³–65³`，范围 `0–1`），不支持 1D LUT。转成 `.XMP` 时，受 Adobe 格式限制最高输出 `32³`，更大的网格会自动平滑缩放。
- **原文件删了，导入到资料库里的 LUT 会丢吗？**
  不会。导入时会自动复制一份到本机资料库（Windows 位于 `%LOCALAPPDATA%\CUBE TO XMP\Library`，可在右上角「设置 → LUT 库位置」一键打开）。
- **内置的 6 款胶片风格是富士官方的吗？**
  不是，是独立调校的胶片色彩灵感预设，与富士胶片官方无关。

---

<details>
<summary><b>开发者：从源码运行与打包（点击展开）</b></summary>

需要 Python 3.12（无需安装 NumPy）：

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 正常启动 / 开发热重载模式
.\.venv\Scripts\python.exe cube_to_xmp.py
.\.venv\Scripts\python.exe cube_to_xmp.py --dev

# 运行测试与打包
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py" -v
.\.venv\Scripts\python.exe tests\smoke_web_ui.py
.\.venv\Scripts\python.exe build.py
```

详见 [转换原理说明](docs/CONVERSION.md) 与 [测试清单](docs/TESTING.md)。

</details>

[MIT License](LICENSE) · [v3.1.0 更新内容](docs/RELEASE_v3.1.0.md) · [所有历史版本](docs/DOWNLOADS.md)

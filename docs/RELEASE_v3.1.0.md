# CUBE TO XMP v3.1.0

这是一次体验升级：工作台界面、裁剪几何和全局动效重新打磨，底部 LUT 栏更紧凑；同时新增软件内更新提醒与直接下载、公告通知，浅色/深色主题切换也有了圆形扩散过渡。功能上延续 v3.0.0 的 LUT 双向转换、GPU 实时调色与 11 款胶片相框，全程本地离线运行。

## 新版主要升级

### 1. 工作台与裁剪几何焕新
- **新工作台界面**：布局与控件整体重做，操作路径更顺手。
- **裁剪与几何**：裁剪框与旋转、翻转的实时预览更跟手。
- **全局动效**：界面切换与悬停过渡更流畅连贯，可在设置里关闭。
- **紧凑 LUT 栏**：底部滤镜栏改为紧凑单行陈列，卡片比例始终不拉伸，多行时可拖动分隔条展开，不变形。

### 2. 主题切换有了仪式感
- 浅色纸面与深色暗房互相切换时，新主题从按钮位置以圆形扩散的方式漫开，不再硬切；关闭动效或系统减弱动画时自动 instant 切换。

### 3. 更新与通知更省心
- **自动提醒新版本**：启动时每天最多静默检查一次，有新版会弹出更新内容；不想被打扰可在设置里关闭自动检查。
- **软件内直接下载**：在更新弹窗点下载即可直接下载对应系统的安装包，带进度显示、可以取消；下载完自动对校验码，确认无误后打开文件夹即可。不用再去下载页找包。
- **公告通知**：重要公告会在启动时弹一次提示，带链接可直接点开，看过不再重复。

### 4. 修复
- 修复收起左侧工作栏时底部 LUT 栏的微小跳动。
- 修复拖动底部调节条时提示框反复弹出的干扰。
- 修复设置面板滚动条拖完后误关面板、点轨道跳到底的问题，轨道点击改为正常翻页。

## 下载与运行

| 系统 | 下载文件 |
| --- | --- |
| Windows x64 | `CUBE-TO-XMP-v3.1.0-windows-x64.zip` |
| macOS Apple 芯片 | `CUBE-TO-XMP-v3.1.0-macos-arm64.zip` |
| macOS Intel | `CUBE-TO-XMP-v3.1.0-macos-x64.zip` |
| Linux x64 | `CUBE-TO-XMP-v3.1.0-linux-x64.zip` |

解压时请保留完整目录；发布页附带 `SHA256SUMS.txt` 校验文件。Mac 版未做公证签名，首次打开在「系统设置 → 隐私与安全性」允许即可。已安装 v3.0.0 的用户不用重新折腾下载页，打开软件就会收到更新提醒。

---

## English Summary (v3.1.0)

**CUBE TO XMP v3.1.0** is a polish release on top of v3.0.0's LUT converter + real-time grading studio:

- **Refreshed Studio**: reworked workspace layout, smoother crop/geometry preview, fluid UI motion, and a compact single-row LUT dock that never distorts card aspect ratios.
- **Theme Reveal**: switching between light paper and darkroom themes now unfolds in a circular expansion from the toggle; instant when motion is reduced/off.
- **In-App Updates & Notices**: launch-time silent update checks (daily cap, can be turned off), direct in-app download of the correct platform archive with progress, cancel, and SHA-256 verification, plus one-time announcement toasts.
- **Fixes**: dock height jitter when collapsing the sidebar, tooltip re-appearing while dragging splitters, and the settings scrollbar closing the panel after a drag.

[中文介绍](../README.md) · [English Guide](../README.en.md) · [下载说明](DOWNLOADS.md)

/* ==========================================================================
   CUBE TO XMP — Interactive Darkroom Landing Logic
   5-Language i18n (ZH / ZH-TW / EN / JA / KO) with Zero-Jump Viewport Anchor,
   Live Before/After Slider, 6 LUT Switcher, 11 EXIF Frame Switcher,
   OS Detection, GitHub Releases/Stars Sync, Lenis + GSAP ScrollTrigger
   ========================================================================== */

(() => {
  const REPO = "OwenWhw/CUBE-to-XMP";
  const FALLBACK_VERSION = "v3.1.0";
  const LANG_ORDER = ["zh", "zh-TW", "en", "ja", "ko"];
  const LANG_META = {
    zh: { label: "简体中文", htmlLang: "zh-CN" },
    "zh-TW": { label: "繁體中文", htmlLang: "zh-TW" },
    en: { label: "English", htmlLang: "en" },
    ja: { label: "日本語", htmlLang: "ja" },
    ko: { label: "한국어", htmlLang: "ko" },
  };

  const state = {
    lang: "zh",
    version: FALLBACK_VERSION,
    detectedOs: "windows-x64",
    activeLut: "classic-negative",
    activeLutName: "Classic Negative",
    activeFrame: "exif-dark",
    splitPercent: 52,
    releaseAssets: {
      "windows-x64": `https://github.com/${REPO}/releases/download/${FALLBACK_VERSION}/CUBE-TO-XMP-${FALLBACK_VERSION}-windows-x64.zip`,
      "macos-arm64": `https://github.com/${REPO}/releases/download/${FALLBACK_VERSION}/CUBE-TO-XMP-${FALLBACK_VERSION}-macos-arm64.zip`,
      "macos-x64": `https://github.com/${REPO}/releases/download/${FALLBACK_VERSION}/CUBE-TO-XMP-${FALLBACK_VERSION}-macos-x64.zip`,
      "linux-x64": `https://github.com/${REPO}/releases/download/${FALLBACK_VERSION}/CUBE-TO-XMP-${FALLBACK_VERSION}-linux-x64.zip`,
    },
  };

  /* ------------------------------------------------------------------------
     1. Complete 5-Language Dictionary (zh / zh-TW / en / ja / ko)
     ------------------------------------------------------------------------ */
  const I18N = {
    zh: {
      page_title: "CUBE TO XMP — 免费开源 .CUBE ↔ .XMP 双向互转、暗房 LUT 调色与 EXIF 胶片相框",
      nav_convert: "格式转换",
      nav_grading: "暗房调色",
      nav_frames: "胶片相框",
      nav_library: "LUT 资料库",
      nav_download: "下载",
      nav_faq: "常见问题",
      nav_cta: "免费下载",
      hero_eyebrow: "免费开源 · 免安装 · 100% 纯本地运行",
      hero_title: "把 .CUBE 与 .XMP 自由互转，顺手把照片调出胶片感。",
      hero_sub: "达芬奇 / 相机 LUT 一键导入 Lightroom 与 Photoshop，也内置 GPU 暗房调色台与 11 款 EXIF 胶片相框。照片与私有滤镜全程留在本地，绝不上传服务器。",
      hero_cta_try: "在线快速试转",
      hero_cta_gh: "GitHub 开源仓库",
      share_btn: "分享网页",
      stage_status_live: "实时 LUT 引擎 · 左右拖动对比原片与真实渲染",
      stage_status_app: "桌面暗房工作台 · CUBE TO XMP 实机界面",
      mode_compare: "实时对比体验",
      mode_app: "完整桌面工作台",
      tag_original: "原片 · ORIGINAL",
      stage_hint: '左右拖动滑块对比 · 按住 <kbd>Space</kbd> 临时看原片',
      pillar_1: "0 费用 · MIT 开源",
      pillar_1_sub: "无订阅、无水印、源码完全公开可审计",
      pillar_2: "纯本地 · 零上传隐私保护",
      pillar_2_sub: "照片与付费商业 LUT 全程不离开本机硬盘",
      pillar_3: "解压即用 · 免装环境",
      pillar_3_sub: "无需 Python 或额外运行库，双击直接启动",
      pillar_4: "5 国语言 · 全平台支持",
      pillar_4_sub: "简中 / 繁中 / EN / 日本語 / 한국어 · Win / Mac / Linux",
      f1_title: "双向格式互转，没照片也能先看颜色",
      f1_desc: "把达芬奇、剪映、相机或网上拿到的 .CUBE 一键转成 Lightroom / Photoshop（Camera Raw）可直接导入的 .XMP 配置文件，也支持将含 RGBTable 的 .XMP 反向转回 .CUBE。手头有一堆滤镜时，可以整个文件夹批量转换；微调出喜欢的色调后，还能直接烘焙导出为一份全新的 LUT。",
      f1_spec1: "2³ – 65³ 3D LUT（XMP 自动重采样至 32³）",
      f1_spec2: "批量文件夹转换 · 色卡预览 · 配方烘焙",
      cap_convert_l: "暗房界面 · 双向格式转换",
      cap_convert_r: ".CUBE ↔ .XMP · 支持 16³ / 32³",
      qc_topbar: "浏览器本地极速试转 · 文件绝不上传服务器",
      qc_badge: "单文件免费体验",
      qc_drop_title: "拖入单个 .CUBE 或 .XMP 文件，浏览器本地 1 秒互转",
      qc_drop_sub: "支持 2³–65³ 标准 3D LUT（超过 32³ 导出 XMP 时自动平滑重采样）",
      qc_browse_btn: "选择 LUT 文件",
      qc_sample_btn: "载入示例 Classic Negative 试转",
      qc_change_file: "换一个文件",
      qc_swatch_label: "实时色卡预览（上方原色 · 下方套用本 LUT）",
      qc_convert_to_xmp: "一键转换并下载 .XMP",
      qc_convert_to_cube: "一键转换并下载 .CUBE",
      qc_converting: "正在本地转换…",
      qc_done_msg: "转换完成并已开始下载！想在真实照片上实时套色预览、或批量转换整个文件夹？点击右侧免费下载桌面版 →",
      qc_multi_warn: "网页版为单文件快速体验，已为你载入第 1 个文件。需要一次转换整个文件夹？点击右侧下载免费桌面版！",
      qc_err_ext: "请选择 .cube 或包含 RGBTable 的 .xmp 文件。",
      qc_err_no_table: "这个 .XMP 是普通滑块预设，不含 3D RGBTable 数据，无法直接转为 .CUBE。",
      qc_err_1d: "目前仅支持标准 3D LUT，不支持 1D LUT。",
      qc_err_parse: "无法解析该文件，请确认它是标准的 3D .CUBE 或相机配置文件 .XMP。",
      qc_upsell_kicker: "FREE DESKTOP STUDIO · MIT",
      qc_upsell_title: "需要批量转换或实时套图调色？",
      qc_upsell_sub: "网页版适合随手单文件互转；下载完全免费的桌面版，立即解锁完整暗房工作流：",
      qc_upsell_sub_done: "✓ 刚转换好文件？把它拖进免费桌面版，马上在你的照片上实时预览、精修并加上胶片相框：",
      qc_u1: "整个文件夹一键批量互转 .CUBE ↔ .XMP",
      qc_u2: "拖入原片 GPU 实时调色、分屏对比与批量出图",
      qc_u3: "把你的微调配方直接烘焙导出为全新 LUT",
      qc_u4: "内置 11 款胶片与 EXIF 相机参数相框",
      qc_upsell_cta: "免费下载桌面版 · 解锁全功能",
      qc_upsell_gh: "查看 GitHub 开源源码 →",
      f2_title: "实时 GPU 暗房调色台，套色微调一气呵成",
      f2_desc: "不只是转格式工具，拖进照片即可直接套 LUT 调色并全分辨率批量出图。内置 WebGL2 硬件加速，滑块拖动丝滑跟手，配备实时 RGB 直方图、一键自动修图与多图参数同步，调完按 Ctrl+Shift+C 直接复制成片发给朋友。",
      f2_b1: "基础光影与色彩：曝光、对比度、高光/阴影、黑白色阶、色温色调、6 色段 HSL 与分离色调",
      f2_b2: "光学胶片质感：锐化、电影高光晕影（Halation）、复古色差、褪色、暗角与颗粒",
      f2_b3: "构图与批量效率：1:1 / 4:5 / 3:4 / 3:2 / 16:9 / 2.39:1 裁剪旋转、照片库一键同步配方批量导出",
      cap_darkroom_l: "GPU 实时暗房 · WebGL2 加速",
      cap_darkroom_r: "分屏对比 · 实时直方图 · 批量同步",
      f3_title: "11 款胶片与 EXIF 相框，点一下文字就能改",
      f3_desc: "自动读取原片 EXIF 里的相机型号、镜头、焦距、光圈、快门、ISO 与日期。边框粗细、圆角、字号、底色与快门红点自由调节，点选下方样式标签可立即预览软件真实渲染的相框效果。",
      fr_exif_dark: "暗房黑",
      fr_film35: "35mm 胶片齿孔",
      fr_film120: "120 中画幅",
      fr_polaroid: "拍立得",
      fr_gallery: "美术馆画框",
      fr_exif_light: "EXIF 白",
      fr_classic: "经典留白",
      fr_blur: "毛玻璃",
      fr_cinema: "电影宽银幕",
      fr_date: "复古日期印字",
      fr_ui: "软件编辑界面",
      cap_frame_prefix: "软件实渲效果",
      cap_frame_ui: "软件相框编辑界面 · 内置 11 款样式",
      cap_frame_r: "软件内点击相框文字即可直接修改",
      f4_title: "管理你的 LUT 资料库，自带 6 款胶片灵感",
      f4_desc: "开箱内置 6 款独立调校的胶片风格预设。导入你自己的 .CUBE / .XMP 后会自动拷贝保存至本机资料库，支持搜索、改名、写备注，最多可将 24 个最常用的滤镜固定到底部快捷栏并拖拽排序。",
      cap_library_l: "本地 LUT 资料库 · 3:2 大画幅预览",
      cap_library_r: "最多可固定 24 个常用滤镜",
      lut_astia: "柔和人像",
      lut_cc: "克制纪实",
      lut_cn: "复古负片",
      lut_mono: "黑白层次",
      lut_provia: "自然标准",
      lut_velvia: "鲜明风景",
      dl_title: "选择你的系统版本，解压即用",
      dl_update_note: "小提示：软件内会自动提醒新版本，点一下即可直接下载对应系统的安装包，不用再来网页找。",
      dl_all_releases: "查看全部历史版本与 SHA-256 校验 →",
      dl_rec: "当前系统",
      dl_win_desc: "绿色免安装便携版，完整解压后双击 CUBE-TO-XMP.exe 即可运行（保留同目录 _internal 文件夹）。",
      dl_win_btn: "下载 Windows 版",
      dl_mac_arm_desc: "为 Apple Silicon 芯片原生构建，解压后直接打开 CUBE-TO-XMP.app 即可使用。",
      dl_mac_arm_btn: "下载 ARM64 版",
      dl_mac_intel_desc: "完整支持 Intel 架构 Mac 电脑，解压后打开 CUBE-TO-XMP.app 即可离线调色与转换。",
      dl_mac_intel_btn: "下载 Intel 版",
      dl_linux_desc: "解压后直接运行目录内的 CUBE-TO-XMP/CUBE-TO-XMP 可执行文件，无需额外配置环境。",
      dl_linux_btn: "下载 Linux 版",
      macos_tip: "macOS 未购买苹果开发者签名，首次打开若提示“无法验证开发者”，请在「系统设置 → 隐私与安全性」点「仍要打开」，或在终端运行：",
      copy_btn: "复制",
      faq_title: "常见问题",
      faq_q1: "为什么有些 .XMP 文件不能转换成 .CUBE？",
      faq_a1: "Lightroom 里有两种 .XMP：一种是包含 3D 色彩查找表（RGBTable）的相机配置文件（Profile），这种支持双向互转；另一种只是记录了曝光、饱和度等滑块数值的普通预设，本身不含 3D LUT 数据，所以无法直接转换。",
      faq_q2: "支持哪些规格的 .CUBE 文件？超过 32³ 会怎样？",
      faq_a2: "支持常见的标准 3D LUT（2³–65³，域值 0–1），不支持 1D LUT。导出 .XMP 时受 Adobe 格式规范限制最高输出 32³，更大的 33³ 或 65³ 网格会自动进行平滑三线性重采样。",
      faq_q3: "原文件删了，导入到资料库里的 LUT 会丢吗？",
      faq_a3: "不会。导入时软件会自动复制一份到本机专属资料库目录，原文件移动或删除都不受影响，可在右上角「设置 → LUT 库位置」一键打开文件夹备份。",
      faq_q4: "内置的 6 款胶片风格是富士官方的吗？",
      faq_a4: "不是。内置的 Astia、Classic Chrome、Classic Negative、Monochrome、Provia 与 Velvia 为独立调校的胶片色彩灵感预设，与富士胶片官方无关。",
      shortcuts_title: "暗房快捷键",
      sc_1: "按住临时查看原片",
      sc_2: "沉浸看图（隐藏两侧与底栏）",
      sc_3: "还原 100% 缩放",
      sc_4: "切换上一张 / 下一张照片",
      sc_5: "复制 / 粘贴当前调色配方",
      sc_6: "直接复制成片到剪贴板",
      sc_7: "导出照片或导出 LUT",
      cta_title: "准备好把你的 LUT 带进暗房了吗？",
      cta_desc: "免费开源、免安装、零云端上传。如果这款小工具帮到了你的调色工作流，欢迎在 GitHub 点亮一颗 Star，或把它分享给身边的摄影朋友。",
      cta_dl: "免费下载最新版",
      cta_share: "复制推荐链接",
      toast_copied_url: "已复制官网链接，快发给摄影朋友吧",
      toast_copied_cmd: "已复制终端命令",
      back_to_top: "↑ 回到顶部",
      os_cta: {
        "windows-x64": "免费下载 Windows 版",
        "macos-arm64": "免费下载 macOS (M 芯片)",
        "macos-x64": "免费下载 macOS (Intel)",
        "linux-x64": "免费下载 Linux 版",
        mobile: "获取桌面版 (Win / Mac / Linux)",
      },
    },

    "zh-TW": {
      page_title: "CUBE TO XMP — 免費開源 .CUBE ↔ .XMP 雙向互轉、暗房 LUT 調色與 EXIF 底片相框",
      nav_convert: "格式轉換",
      nav_grading: "暗房調色",
      nav_frames: "底片相框",
      nav_library: "LUT 資料庫",
      nav_download: "下載",
      nav_faq: "常見問題",
      nav_cta: "免費下載",
      hero_eyebrow: "免費開源 · 免安裝 · 100% 純本機運行",
      hero_title: "將 .CUBE 與 .XMP 自由互轉，順手為照片調出底片感。",
      hero_sub: "DaVinci / 相機 LUT 一鍵匯入 Lightroom 與 Photoshop，內建 GPU 暗房調色台與 11 款 EXIF 底片相框。照片與私有濾鏡全程留在本機，絕不上傳伺服器。",
      hero_cta_try: "線上快速試轉",
      hero_cta_gh: "GitHub 開源倉庫",
      share_btn: "分享網頁",
      stage_status_live: "即時 LUT 引擎 · 左右拖動對比原圖與實機渲染",
      stage_status_app: "桌面暗房工作台 · CUBE TO XMP 實機介面",
      mode_compare: "即時對比體驗",
      mode_app: "完整桌面工作台",
      tag_original: "原圖 · ORIGINAL",
      stage_hint: '左右拖動滑桿對比 · 按住 <kbd>Space</kbd> 暫看原圖',
      pillar_1: "0 費用 · MIT 開源",
      pillar_1_sub: "無訂閱、無浮水印、原始碼完全公開可檢視",
      pillar_2: "純本機 · 零上傳隱私保護",
      pillar_2_sub: "照片與付費商業 LUT 全程不離開你的硬碟",
      pillar_3: "解壓即用 · 免裝環境",
      pillar_3_sub: "無需 Python 或額外執行環境，雙擊直接啟動",
      pillar_4: "5 國語言 · 全平台支援",
      pillar_4_sub: "簡中 / 繁中 / EN / 日本語 / 한국어 · Win / Mac / Linux",
      f1_title: "雙向格式互轉，沒照片也能先看色調",
      f1_desc: "將 DaVinci Resolve、相機或網路取得的 .CUBE 一鍵轉成 Lightroom / Camera Raw 原生 .XMP 描述檔，也支援將含 RGBTable 的 .XMP 轉回 .CUBE。支援整個資料夾批次轉換，微調後的色彩更能直接烘焙匯出成全新的 LUT。",
      f1_spec1: "2³ – 65³ 3D LUT（XMP 自動重採樣至 32³）",
      f1_spec2: "批次資料夾轉換 · 色卡預覽 · 配方烘焙",
      cap_convert_l: "暗房介面 · 雙向格式轉換",
      cap_convert_r: ".CUBE ↔ .XMP · 支援 16³ / 32³",
      qc_topbar: "瀏覽器本機極速試轉 · 檔案絕不上傳伺服器",
      qc_badge: "單檔免費體驗",
      qc_drop_title: "拖入單個 .CUBE 或 .XMP 檔案，瀏覽器本機 1 秒互轉",
      qc_drop_sub: "支援 2³–65³ 標準 3D LUT（超過 32³ 匯出 XMP 時自動平滑重採樣）",
      qc_browse_btn: "選擇 LUT 檔案",
      qc_sample_btn: "載入範例 Classic Negative 試轉",
      qc_change_file: "換一個檔案",
      qc_swatch_label: "即時色卡預覽（上方原色 · 下方套用本 LUT）",
      qc_convert_to_xmp: "一鍵轉換並下載 .XMP",
      qc_convert_to_cube: "一鍵轉換並下載 .CUBE",
      qc_converting: "正在本機轉換…",
      qc_done_msg: "轉換完成並已開始下載！想在真實照片上即時套色預覽，或批次轉換整個資料夾？點擊右側免費下載桌面版 →",
      qc_multi_warn: "網頁版為單檔快速體驗，已為你載入第 1 個檔案。需要一次轉換整個資料夾？點擊右側下載免費桌面版！",
      qc_err_ext: "請選擇 .cube 或包含 RGBTable 的 .xmp 檔案。",
      qc_err_no_table: "這個 .XMP 是普通滑桿預設，不含 3D RGBTable 資料，無法直接轉為 .CUBE。",
      qc_err_1d: "目前僅支援標準 3D LUT，不支援 1D LUT。",
      qc_err_parse: "無法解析該檔案，請確認它是標準的 3D .CUBE 或相機描述檔 .XMP。",
      qc_upsell_kicker: "FREE DESKTOP STUDIO · MIT",
      qc_upsell_title: "需要批次轉換或即時套圖調色？",
      qc_upsell_sub: "網頁版適合隨手單檔互轉；下載完全免費的桌面版，立即解鎖完整暗房工作流：",
      qc_upsell_sub_done: "✓ 剛轉換好檔案？把它拖進免費桌面版，馬上在你的照片上即時預覽、精修並加上底片相框：",
      qc_u1: "整個資料夾一鍵批次互轉 .CUBE ↔ .XMP",
      qc_u2: "拖入原圖 GPU 即時調色、分割對比與批次出圖",
      qc_u3: "把你的微調配方直接烘焙匯出為全新 LUT",
      qc_u4: "內建 11 款底片與 EXIF 相機參數相框",
      qc_upsell_cta: "免費下載桌面版 · 解鎖全功能",
      qc_upsell_gh: "查看 GitHub 開源原始碼 →",
      f2_title: "即時 GPU 暗房調色台，套色微調一氣呵成",
      f2_desc: "不只是轉檔工具，拖進照片就能直接套 LUT 調色並全解析度批次輸出。內建 WebGL2 硬體加速、即時 RGB 直方圖、一鍵自動修圖與多圖參數同步，按 Ctrl+Shift+C 即可直接複製成品分享。",
      f2_b1: "基礎光影與色彩：曝光、對比、亮部/陰影、黑白階、色溫色調、6 色段 HSL 與分離色調",
      f2_b2: "光學底片質感：銳化、電影高光暈影（Halation）、復古色差、褪色、暗角與顆粒",
      f2_b3: "裁切與批次效率：1:1 / 4:5 / 3:4 / 3:2 / 16:9 / 2.39:1 構圖翻轉、照片庫一鍵同步批次匯出",
      cap_darkroom_l: "GPU 即時暗房 · WebGL2 加速",
      cap_darkroom_r: "分割對比 · 即時直方圖 · 批次同步",
      f3_title: "11 款底片與 EXIF 相框，點擊文字就能改",
      f3_desc: "自動讀取照片 EXIF 的相機型號、鏡頭、焦距、光圈、快門、ISO 與日期。邊框粗細、圓角、字體、底色與快門紅點自由微調，點選下方標籤立即預覽軟體真實渲染的相框成品。",
      fr_exif_dark: "暗房黑",
      fr_film35: "35mm 底片齒孔",
      fr_film120: "120 中片幅",
      fr_polaroid: "拍立得",
      fr_gallery: "美術館畫框",
      fr_exif_light: "EXIF 白",
      fr_classic: "經典留白",
      fr_blur: "毛玻璃",
      fr_cinema: "電影寬銀幕",
      fr_date: "復古日期印字",
      fr_ui: "軟體編輯介面",
      cap_frame_prefix: "軟體實渲效果",
      cap_frame_ui: "軟體相框編輯介面 · 內建 11 款樣式",
      cap_frame_r: "軟體內點擊相框文字即可直接編輯",
      f4_title: "管理你的 LUT 資料庫，內建 6 款底片靈感",
      f4_desc: "開箱即享 6 款獨立調校的底片風格預設。匯入自己的 .CUBE / .XMP 後會自動複製保存至本機資料庫，支援搜尋、更名、寫備註，最多可將 24 個常用濾鏡釘選至工作台捷徑列。",
      cap_library_l: "本機 LUT 資料庫 · 3:2 大畫幅預覽",
      cap_library_r: "最多可釘選 24 個常用濾鏡",
      lut_astia: "柔和人像",
      lut_cc: "克制紀實",
      lut_cn: "復古負片",
      lut_mono: "黑白層次",
      lut_provia: "自然標準",
      lut_velvia: "鮮明風景",
      dl_title: "選擇你的系統版本，解壓即用",
      dl_update_note: "小提示：軟體內會自動提醒新版本，點一下即可直接下載對應系統的安裝包，不用再來網頁找。",
      dl_all_releases: "查看全部歷史版本與 SHA-256 校驗 →",
      dl_rec: "目前系統",
      dl_win_desc: "綠色免安裝可攜版，完整解壓後雙擊 CUBE-TO-XMP.exe 即可啟動（請保留同目錄 _internal 資料夾）。",
      dl_win_btn: "下載 Windows 版",
      dl_mac_arm_desc: "為 Apple Silicon 晶片原生建置，解壓後直接開啟 CUBE-TO-XMP.app 即可使用。",
      dl_mac_arm_btn: "下載 ARM64 版",
      dl_mac_intel_desc: "完整相容 Intel 架構 Mac 電腦，解壓後開啟 CUBE-TO-XMP.app 即可離線調色與轉檔。",
      dl_mac_intel_btn: "下載 Intel 版",
      dl_linux_desc: "解壓後直接執行目錄內的 CUBE-TO-XMP/CUBE-TO-XMP 執行檔，無需額外設定環境。",
      dl_linux_btn: "下載 Linux 版",
      macos_tip: "macOS 未簽署蘋果開發者憑證，首次開啟若顯示「無法驗證開發者」，請至「系統設定 → 隱私權與安全性」點選「強制打開」，或在終端機執行：",
      copy_btn: "複製",
      faq_title: "常見問題",
      faq_q1: "為什麼有些 .XMP 檔案不能轉換成 .CUBE？",
      faq_a1: "Lightroom 裡有兩種 .XMP：一種是包含 3D 色彩查找表（RGBTable）的相機描述檔（Profile），可雙向互轉；另一種僅記錄曝光、飽和度等滑桿數值的普通預設，不含 3D LUT 資料，因此無法轉換。",
      faq_q2: "支援哪些規格的 .CUBE 檔案？超過 32³ 會怎樣？",
      faq_a2: "支援常見標準 3D LUT（2³–65³，域值 0–1），不支援 1D LUT。匯出 .XMP 時受 Adobe 格式限制最高輸出 32³，較大的 33³ 或 65³ 網格會自動進行平滑三線性重採樣。",
      faq_q3: "原始檔案刪了，匯入資料庫裡的 LUT 會不見嗎？",
      faq_a3: "不會。匯入時軟體會自動備份一份到本機專屬資料庫資料夾，原檔移動或刪除皆不受影響，可於右上角「設定 → LUT 庫位置」一鍵開啟。",
      faq_q4: "內建的 6 款底片風格是富士官方的嗎？",
      faq_a4: "不是。內建的 Astia、Classic Chrome、Classic Negative、Monochrome、Provia 與 Velvia 為獨立調校的底片色彩靈感預設，與富士軟片官方無關。",
      shortcuts_title: "暗房快捷鍵",
      sc_1: "按住暫時查看原圖",
      sc_2: "沉浸看圖（隱藏兩側與底欄）",
      sc_3: "還原 100% 縮放",
      sc_4: "切換上一張 / 下一張照片",
      sc_5: "複製 / 貼上目前調色配方",
      sc_6: "直接複製成品到剪貼簿",
      sc_7: "匯出照片或匯出 LUT",
      cta_title: "準備好把你的 LUT 帶進暗房了嗎？",
      cta_desc: "免費開源、免安裝、零雲端上傳。如果這款工具對你的調色流程有幫助，歡迎到 GitHub 點亮一顆 Star，或分享給身邊的攝影朋友。",
      cta_dl: "免費下載最新版",
      cta_share: "複製推薦連結",
      toast_copied_url: "已複製官網連結，快分享給攝影朋友吧",
      toast_copied_cmd: "已複製終端機指令",
      back_to_top: "↑ 回到頂部",
      os_cta: {
        "windows-x64": "免費下載 Windows 版",
        "macos-arm64": "免費下載 macOS (M 晶片)",
        "macos-x64": "免費下載 macOS (Intel)",
        "linux-x64": "免費下載 Linux 版",
        mobile: "取得桌面版 (Win / Mac / Linux)",
      },
    },

    en: {
      page_title: "CUBE TO XMP — Free Offline .CUBE ↔ .XMP Converter, Film Darkroom & EXIF Frames",
      nav_convert: "Convert",
      nav_grading: "Darkroom",
      nav_frames: "Frames",
      nav_library: "Library",
      nav_download: "Download",
      nav_faq: "FAQ",
      nav_cta: "Download",
      hero_eyebrow: "FREE & OPEN SOURCE · PORTABLE · 100% OFFLINE",
      hero_title: "Convert .CUBE & .XMP freely, and grade photos with film soul.",
      hero_sub: "Turn DaVinci or camera LUTs into Lightroom & Camera Raw profiles in one click, paired with a real-time GPU darkroom and 11 EXIF film frames. Everything stays locally on your machine.",
      hero_cta_try: "Try Online",
      hero_cta_gh: "GitHub Repo",
      share_btn: "Share Page",
      stage_status_live: "REAL-TIME LUT ENGINE · DRAG TO COMPARE ORIGINAL VS GRADED",
      stage_status_app: "DESKTOP WORKSPACE · CUBE TO XMP DARKROOM STUDIO",
      mode_compare: "Live Compare",
      mode_app: "Desktop UI",
      tag_original: "ORIGINAL",
      stage_hint: 'Drag divider to compare · Hold <kbd>Space</kbd> to peek original',
      pillar_1: "Free · MIT Open Source",
      pillar_1_sub: "Zero subscriptions, no watermarks, fully inspectable source",
      pillar_2: "100% Local · Zero Uploads",
      pillar_2_sub: "Your photos and paid LUT packs never leave your disk",
      pillar_3: "Portable · Zero Setup",
      pillar_3_sub: "No Python or runtime needed — extract and launch immediately",
      pillar_4: "5 Languages · Cross-Platform",
      pillar_4_sub: "ZH / TW / EN / JA / KO · Windows, macOS & Linux",
      f1_title: "Bidirectional .CUBE ↔ .XMP with instant swatch previews",
      f1_desc: "Convert DaVinci Resolve, camera, or third-party .CUBE LUTs into native Lightroom / Photoshop Camera Raw .XMP profiles — or turn RGBTable .XMP profiles back into .CUBE. Batch-convert whole folders, inspect LUT color cards with no photo loaded, and bake your own edits into a brand-new LUT.",
      f1_spec1: "2³ – 65³ 3D LUTs (auto-resampled to 32³ for Adobe XMP)",
      f1_spec2: "Batch folder convert · Color swatches · Recipe baking",
      cap_convert_l: "DARKROOM UI · FORMAT CONVERSION",
      cap_convert_r: ".CUBE ↔ .XMP · 16³ / 32³ GRIDS",
      qc_topbar: "INSTANT BROWSER CONVERTER · 100% LOCAL, ZERO UPLOADS",
      qc_badge: "FREE SINGLE-FILE TRYOUT",
      qc_drop_title: "Drop a .CUBE or .XMP file here — converts locally in 1 second",
      qc_drop_sub: "Supports 2³–65³ 3D LUTs (tables above 32³ are smoothly resampled for Adobe XMP)",
      qc_browse_btn: "Choose LUT File",
      qc_sample_btn: "Try Sample Classic Negative",
      qc_change_file: "Change File",
      qc_swatch_label: "Live Swatch Preview (Top: Original · Bottom: LUT Applied)",
      qc_convert_to_xmp: "Convert & Download .XMP",
      qc_convert_to_cube: "Convert & Download .CUBE",
      qc_converting: "Converting locally…",
      qc_done_msg: "Converted & downloaded! Want to preview this LUT live on real photos or batch-convert whole folders? Grab the free desktop app →",
      qc_multi_warn: "Web tryout converts one file at a time (loaded the 1st file). For whole-folder batch conversion, download the free desktop app!",
      qc_err_ext: "Please choose a .cube file or a Lightroom .xmp profile containing RGBTable.",
      qc_err_no_table: "This .XMP is a slider preset without a 3D RGBTable, so it cannot be converted to .CUBE.",
      qc_err_1d: "Only standard 3D LUTs are supported (1D LUTs are not supported).",
      qc_err_parse: "Could not parse this file. Please ensure it is a valid 3D .CUBE or Camera Profile .XMP.",
      qc_upsell_kicker: "FREE DESKTOP STUDIO · MIT",
      qc_upsell_title: "Need batch conversion or live photo grading?",
      qc_upsell_sub: "Use the web tool for quick single files, or download the free desktop studio to unlock the full darkroom:",
      qc_upsell_sub_done: "✓ Just converted your LUT? Drop it into the free desktop studio to test on real photos & add EXIF frames:",
      qc_u1: "One-click whole-folder batch .CUBE ↔ .XMP conversion",
      qc_u2: "Real-time WebGL2 photo grading, split compare & batch export",
      qc_u3: "Bake your active color adjustments into a brand-new LUT",
      qc_u4: "11 built-in film & camera EXIF frames with inline editing",
      qc_upsell_cta: "Download Free Desktop App",
      qc_upsell_gh: "Explore GitHub Source →",
      f2_title: "Real-time GPU darkroom grading with tactile film texture",
      f2_desc: "More than a format converter: drop in photos to grade with WebGL2 acceleration and batch-export at full resolution. Includes a live RGB histogram, one-click Auto balance, batch recipe sync, and instant clipboard copy via Ctrl+Shift+C.",
      f2_b1: "Light & Color: Exposure, Contrast, Highlights/Shadows, Whites/Blacks, Temp/Tint, 6-band HSL & Split Toning",
      f2_b2: "Optical Film Craft: Sharpen, Halation highlight glow, Chromatic Aberration, Fade, Vignette & Grain",
      f2_b3: "Crop & Batch Flow: 1:1 / 4:5 / 3:4 / 3:2 / 16:9 / 2.39:1 presets, rotate/flip, and one-click batch sync",
      cap_darkroom_l: "GPU DARKROOM · WEBGL2 ACCELERATED",
      cap_darkroom_r: "SPLIT COMPARE · HISTOGRAM · BATCH SYNC",
      f3_title: "11 Film & Camera EXIF frames with inline clickable editing",
      f3_desc: "Automatically reads camera model, lens, focal length, aperture, shutter speed, ISO, and capture date. Customize border width, corner radius, typography, backdrop tone, and shutter dot — click any style pill below to inspect real engine renders.",
      fr_exif_dark: "Darkroom Black",
      fr_film35: "35mm Sprockets",
      fr_film120: "120 Medium Format",
      fr_polaroid: "Polaroid",
      fr_gallery: "Gallery Mat",
      fr_exif_light: "EXIF White",
      fr_classic: "Classic Border",
      fr_blur: "Frosted Glass",
      fr_cinema: "Cinema 2.39:1",
      fr_date: "Retro Date Stamp",
      fr_ui: "In-App Editor",
      cap_frame_prefix: "REAL ENGINE RENDER",
      cap_frame_ui: "IN-APP FRAME EDITOR · 11 BUILT-IN STYLES",
      cap_frame_r: "CLICK FRAME TEXT IN APP TO EDIT INLINE",
      f4_title: "Local LUT library with 6 built-in film-inspired looks",
      f4_desc: "Ships with 6 independently tuned film-inspired presets out of the box. Imported .CUBE and .XMP files are safely copied into your local library with search, rename, notes, and up to 24 pinned favorites in the studio dock.",
      cap_library_l: "LOCAL LUT LIBRARY · 3:2 LARGE PREVIEWS",
      cap_library_r: "PIN UP TO 24 FAVORITES TO DOCK",
      lut_astia: "Soft Portrait",
      lut_cc: "Subtle Documentary",
      lut_cn: "Vintage Negative",
      lut_mono: "Tonal B&W",
      lut_provia: "Natural Standard",
      lut_velvia: "Vivid Landscape",
      dl_title: "Choose your platform, ready out of the box",
      dl_update_note: "Tip: the app itself alerts you about new versions — one click downloads the right package for your system, no need to come back here.",
      dl_all_releases: "All releases & SHA-256 checksums →",
      dl_rec: "Detected OS",
      dl_win_desc: "Portable ZIP archive. Extract the full folder and launch CUBE-TO-XMP.exe (keep _internal next to it).",
      dl_win_btn: "Download Windows",
      dl_mac_arm_desc: "Native build for Apple Silicon (M1–M4). Extract and open CUBE-TO-XMP.app.",
      dl_mac_arm_btn: "Download ARM64",
      dl_mac_intel_desc: "Full compatibility for Intel Macs. Extract and open CUBE-TO-XMP.app offline.",
      dl_mac_intel_btn: "Download Intel",
      dl_linux_desc: "Built for Ubuntu 24.04 & modern desktops. Extract and run CUBE-TO-XMP/CUBE-TO-XMP.",
      dl_linux_btn: "Download Linux",
      macos_tip: "Unsigned macOS build: if Gatekeeper warns on first launch, allow it in System Settings → Privacy & Security, or run:",
      copy_btn: "Copy",
      faq_title: "Frequently Asked Questions",
      faq_q1: "Why can't some .XMP files be converted to .CUBE?",
      faq_a1: "Lightroom uses .XMP for two distinct formats: Camera Profiles containing a 3D RGBTable (fully convertible), and standard slider presets that only record adjustment numbers without a LUT table (not convertible).",
      faq_q2: "Which .CUBE LUTs are supported? What happens above 32³?",
      faq_a2: "Standard normalized 3D LUTs from 2³ to 65³ (domain 0–1) are supported; 1D LUTs are excluded. Because Adobe XMP caps tables at 32³, larger 33³ or 65³ cubes are smoothly resampled via trilinear interpolation.",
      faq_q3: "If I delete the original LUT file, do I lose it in the library?",
      faq_a3: "No. Imported LUTs are copied into your local library directory, so moving or deleting the source file is completely safe. Open the folder anytime via Settings → LUT Library.",
      faq_q4: "Are the 6 built-in film looks official Fujifilm profiles?",
      faq_a4: "No. Astia, Classic Chrome, Classic Negative, Monochrome, Provia, and Velvia are independently crafted film-inspired presets unaffiliated with Fujifilm.",
      shortcuts_title: "Darkroom Shortcuts",
      sc_1: "Hold to peek original photo",
      sc_2: "Focus mode (hide sidebars & dock)",
      sc_3: "Reset zoom to 100%",
      sc_4: "Previous / next photo",
      sc_5: "Copy / paste grading recipe",
      sc_6: "Copy graded photo to clipboard",
      sc_7: "Export photo or LUT",
      cta_title: "Ready to bring your LUTs into the darkroom?",
      cta_desc: "Free, open-source, portable, and 100% offline. If CUBE TO XMP helps your photography workflow, consider starring the repository on GitHub or sharing it with fellow creators.",
      cta_dl: "Download Latest",
      cta_share: "Copy Share Link",
      toast_copied_url: "Link copied — ready to share!",
      toast_copied_cmd: "Terminal command copied",
      back_to_top: "↑ Back to Top",
      os_cta: {
        "windows-x64": "Download for Windows",
        "macos-arm64": "Download for macOS (Apple Silicon)",
        "macos-x64": "Download for macOS (Intel)",
        "linux-x64": "Download for Linux",
        mobile: "Get Desktop App (Win / Mac / Linux)",
      },
    },

    ja: {
      page_title: "CUBE TO XMP — 無料オープンソース .CUBE ↔ .XMP 双方向変換・暗室LUT現像・EXIFフィルムフレーム",
      nav_convert: "形式変換",
      nav_grading: "暗室現像",
      nav_frames: "フィルム枠",
      nav_library: "LUTライブラリ",
      nav_download: "ダウンロード",
      nav_faq: "FAQ",
      nav_cta: "無料DL",
      hero_eyebrow: "無料・MITオープンソース · インストール不要 · 完全ローカル動作",
      hero_title: ".CUBE と .XMP を自在に変換し、写真にフィルムの質感を。",
      hero_sub: "DaVinci Resolve やカメラ用 LUT をワンクリックで Lightroom / Photoshop 向け .XMP へ変換。GPU リアルタイム暗室現像と 11 種の EXIF フレームも搭載。写真は一切クラウドへ送信されません。",
      hero_cta_try: "Webで試す",
      hero_cta_gh: "GitHub",
      share_btn: "URLを共有",
      stage_status_live: "リアルタイム LUT エンジン · 左右ドラッグで原画と比較",
      stage_status_app: "デスクトップ暗室スタジオ · CUBE TO XMP 実機画面",
      mode_compare: "リアルタイム比較",
      mode_app: "デスクトップ画面",
      tag_original: "原画 · ORIGINAL",
      stage_hint: 'スライダーで比較 · <kbd>Space</kbd> 長押しで原画表示',
      pillar_1: "完全無料 · MIT オープンソース",
      pillar_1_sub: "サブスク不要・透かしなし・ソースコード完全公開",
      pillar_2: "完全オフライン · プライバシー保護",
      pillar_2_sub: "写真や有料 LUT パックはローカル端末外へ送信されません",
      pillar_3: "解凍して即起動 · 環境構築不要",
      pillar_3_sub: "Python や追加ランタイム不要、ダブルクリックで起動",
      pillar_4: "5言語対応 · マルチプラットフォーム",
      pillar_4_sub: "簡中 / 繁中 / EN / 日本語 / 한국어 · Win / Mac / Linux",
      f1_title: "双方向 LUT 変換。写真なしでも色見本で即確認",
      f1_desc: "DaVinci Resolve やカメラの .CUBE を Lightroom / Camera Raw 用の .XMP プロファイルへ変換。RGBTable を含む .XMP から .CUBE への逆変換、フォルダ一括変換、さらに自分で微調整した色味を新しい LUT として書き出すことも可能です。",
      f1_spec1: "2³ – 65³ 3D LUT 対応（XMP は 32³ へ自動リサンプリング）",
      f1_spec2: "フォルダ一括変換 · カラースウォッチ · レシピ書き出し",
      cap_convert_l: "暗室 UI · 双方向フォーマット変換",
      cap_convert_r: ".CUBE ↔ .XMP · 16³ / 32³ グリッド対応",
      qc_topbar: "ブラウザ内で高速お試し変換 · サーバー送信一切なし",
      qc_badge: "単一ファイル無料体験",
      qc_drop_title: ".CUBE または .XMP をここにドロップ（ローカルで1秒変換）",
      qc_drop_sub: "2³〜65³ の標準 3D LUT に対応（32³ 超の XMP 書き出しは自動リサンプリング）",
      qc_browse_btn: "LUT ファイルを選択",
      qc_sample_btn: "サンプル Classic Negative で試す",
      qc_change_file: "別のファイル",
      qc_swatch_label: "リアルタイム色見本（上段：原色 · 下段：LUT 適用後）",
      qc_convert_to_xmp: "変換して .XMP をダウンロード",
      qc_convert_to_cube: "変換して .CUBE をダウンロード",
      qc_converting: "ローカル変換中…",
      qc_done_msg: "変換してダウンロードしました！写真でのリアルタイム現像やフォルダ一括変換は無料デスクトップ版へ →",
      qc_multi_warn: "Web 版は単一ファイル専用のため 1 件目を読み込みました。フォルダ一括変換は無料デスクトップ版をご利用ください！",
      qc_err_ext: ".cube または RGBTable を含む .xmp ファイルを選択してください。",
      qc_err_no_table: "この .XMP はスライダー数値のみのプリセットのため .CUBE へ変換できません。",
      qc_err_1d: "標準 3D LUT のみ対応しています（1D LUT 非対応）。",
      qc_err_parse: "ファイルを解析できませんでした。標準の 3D .CUBE / カメラプロファイル .XMP か確認してください。",
      qc_upsell_kicker: "FREE DESKTOP STUDIO · MIT",
      qc_upsell_title: "一括変換や写真でのリアルタイム現像が必要ですか？",
      qc_upsell_sub: "単発変換はここで完結。無料のデスクトップ版なら、すべての暗室機能をオフラインで使えます：",
      qc_upsell_sub_done: "✓ 変換した LUT をデスクトップ版にドロップして、ご自身の写真で質感と EXIF 枠を試しましょう：",
      qc_u1: "フォルダ丸ごと一括 .CUBE ↔ .XMP 双方向変換",
      qc_u2: "WebGL2 リアルタイム写真現像・分割比較・一括書き出し",
      qc_u3: "自分の微調整レシピを新しい LUT として書き出し",
      qc_u4: "11 種のフィルム＆EXIF カメラフレームを標準搭載",
      qc_upsell_cta: "無料デスクトップ版をダウンロード",
      qc_upsell_gh: "GitHub でソースを見る →",
      f2_title: "GPU 加速の暗室スタジオで、フィルム調グレーディングを完結",
      f2_desc: "変換だけでなく、写真をドロップしてそのまま LUT 適用・微調整・高解像度一括書き出しが可能。WebGL2 による滑らかな操作感、リアルタイム RGB ヒストグラム、ワンクリック自動補正、Ctrl+Shift+C でのクリップボードコピーを備えています。",
      f2_b1: "光と色：露光量・コントラスト・ハイライト/シャドウ・色温度・6色域 HSL・スプリットトーニング",
      f2_b2: "光学フィルム質感：シャープ・ハレーション・色収差・フェード・周辺減光・フィルムグレイン",
      f2_b3: "トリミング＆一括効率：1:1 / 4:5 / 3:4 / 3:2 / 16:9 / 2.39:1 比率・反転・レシピ一括同期",
      cap_darkroom_l: "GPU リアルタイム暗室 · WebGL2 加速",
      cap_darkroom_r: "分割比較 · ヒストグラム · 一括同期",
      f3_title: "11 種のフィルム＆EXIF フレーム。文字はクリックで直接編集",
      f3_desc: "撮影カメラ・レンズ・焦点距離・F値・シャッター速度・ISO・撮影日を EXIF から自動取得。余白や角丸、文字サイズ、背景色、赤ドットを自在に調整でき、下のスタイルボタンから実機レンダリングをプレビューできます。",
      fr_exif_dark: "ダークルーム黒",
      fr_film35: "35mm フィルム穴",
      fr_film120: "120 中判フィルム",
      fr_polaroid: "ポラロイド",
      fr_gallery: "ギャラリーマット",
      fr_exif_light: "EXIF ホワイト",
      fr_classic: "クラシック余白",
      fr_blur: "すりガラス",
      fr_cinema: "シネマ 2.39:1",
      fr_date: "レトロ日付印字",
      fr_ui: "アプリ編集画面",
      cap_frame_prefix: "実機エンジン描画",
      cap_frame_ui: "アプリ内フレーム編集画面 · 11 種収録",
      cap_frame_r: "アプリ上でフレーム文字をクリックして直接編集可能",
      f4_title: "ローカル LUT ライブラリ＆6 種のフィルム風ルック内蔵",
      f4_desc: "独自調整の 6 種のフィルム風プリセットを標準収録。取り込んだ .CUBE / .XMP はローカルライブラリへ安全に保存され、検索・リネーム・メモ管理・最大 24 個のお気に入りピン留めに対応します。",
      cap_library_l: "ローカル LUT ライブラリ · 3:2 大型プレビュー",
      cap_library_r: "最大 24 個のお気に入りをドックに固定",
      lut_astia: "ソフトポートレート",
      lut_cc: "控えめドキュメンタリー",
      lut_cn: "ヴィンテージネガ",
      lut_mono: "階調モノクロ",
      lut_provia: "ナチュラル標準",
      lut_velvia: "鮮やか風景",
      dl_title: "お使いの OS を選んで、解凍するだけですぐ起動",
      dl_update_note: "ヒント：アプリ自体が新バージョンをお知らせします。ワンクリックでお使いの OS 向けパッケージを直接ダウンロードできます。",
      dl_all_releases: "すべてのリリース履歴と SHA-256 検証 →",
      dl_rec: "推奨 OS",
      dl_win_desc: "ポータブル ZIP 版。フォルダごと解凍し、CUBE-TO-XMP.exe を実行してください（_internal フォルダは同階層のまま）。",
      dl_win_btn: "Windows 版をダウンロード",
      dl_mac_arm_desc: "Apple Silicon (M1–M4) ネイティブビルド。解凍して CUBE-TO-XMP.app を開くだけ。",
      dl_mac_arm_btn: "ARM64 版をダウンロード",
      dl_mac_intel_desc: "Intel Mac 完全対応。解凍して CUBE-TO-XMP.app をオフラインで起動できます。",
      dl_mac_intel_btn: "Intel 版をダウンロード",
      dl_linux_desc: "Ubuntu 24.04 等のデスクトップ環境向け。解凍後 CUBE-TO-XMP/CUBE-TO-XMP を実行。",
      dl_linux_btn: "Linux 版をダウンロード",
      macos_tip: "未署名ビルドのため初回起動時に警告が出る場合があります。「システム設定 → プライバシーとセキュリティ」で許可するか、ターミナルで次を実行してください：",
      copy_btn: "コピー",
      faq_title: "よくある質問",
      faq_q1: "一部の .XMP ファイルが .CUBE に変換できないのはなぜですか？",
      faq_a1: "Lightroom の .XMP には、3D カラーテーブル（RGBTable）を含むカメラプロファイルと、露光量などのスライダー数値のみを記録した通常プリセットの 2 種類があります。LUT データを含む前者のみ双方向変換に対応します。",
      faq_q2: "対応する .CUBE の仕様は？32³ を超える場合はどうなりますか？",
      faq_a2: "2³〜65³（ドメイン 0〜1）の標準 3D LUT に対応しています（1D LUT 非対応）。Adobe XMP 仕様の上限が 32³ のため、33³ や 65³ は滑らかに 32³ へリサンプリングされます。",
      faq_q3: "元の LUT ファイルを削除してもライブラリから消えませんか？",
      faq_a3: "消えません。取り込み時に専用ローカルライブラリへ自動コピーされるため、元ファイルの移動や削除を行っても安全です。",
      faq_q4: "内蔵の 6 種のフィルム風ルックは富士フイルム公式のものですか？",
      faq_a4: "いいえ。Astia、Classic Chrome、Classic Negative、Monochrome、Provia、Velvia は独自に調整したフィルム着想プリセットであり、富士フイルム公式とは無関係です。",
      shortcuts_title: "暗室ショートカット",
      sc_1: "長押しで原画を一時表示",
      sc_2: "フォーカスモード（パネル非表示）",
      sc_3: "表示倍率を 100% にリセット",
      sc_4: "前 / 次の写真へ切替",
      sc_5: "現像レシピをコピー / ペースト",
      sc_6: "仕上がり画像をクリップボードへコピー",
      sc_7: "写真または LUT を書き出し",
      cta_title: "あなたの LUT を、専用の暗室スタジオへ。",
      cta_desc: "無料・オープンソース・完全オフライン。制作ワークフローに役立ったら、ぜひ GitHub で Star を付けたり、写真仲間へシェアしてください。",
      cta_dl: "最新版を無料ダウンロード",
      cta_share: "共有リンクをコピー",
      toast_copied_url: "URL をコピーしました！",
      toast_copied_cmd: "コマンドをコピーしました",
      back_to_top: "↑ トップへ戻る",
      os_cta: {
        "windows-x64": "Windows 版を無料ダウンロード",
        "macos-arm64": "macOS (Apple Silicon) を無料DL",
        "macos-x64": "macOS (Intel) を無料DL",
        "linux-x64": "Linux 版を無料ダウンロード",
        mobile: "デスクトップ版を入手 (Win / Mac / Linux)",
      },
    },

    ko: {
      page_title: "CUBE TO XMP — 무료 오픈소스 .CUBE ↔ .XMP 양방향 변환 · 암실 LUT 보정 · EXIF 필름 프레임",
      nav_convert: "포맷 변환",
      nav_grading: "암실 보정",
      nav_frames: "필름 프레임",
      nav_library: "LUT 라이브러리",
      nav_download: "다운로드",
      nav_faq: "FAQ",
      nav_cta: "무료 다운로드",
      hero_eyebrow: "무료 오픈소스 · 무설치 · 100% 로컬 오프라인 실행",
      hero_title: ".CUBE 와 .XMP 를 자유롭게 변환하고, 사진에 필름 감성을 더하세요.",
      hero_sub: "DaVinci Resolve·카메라 LUT를 클릭 한 번으로 Lightroom / Photoshop 프로필로 변환하고, GPU 실시간 암실 보정과 11종 EXIF 필름 프레임까지 한 번에. 모든 사진과 LUT는 내 PC에만 안전하게 보관됩니다.",
      hero_cta_try: "웹에서 변환",
      hero_cta_gh: "GitHub 저장소",
      share_btn: "페이지 공유",
      stage_status_live: "실시간 LUT 엔진 · 좌우 드래그로 원본과 실제 렌더링 비교",
      stage_status_app: "데스크톱 암실 스튜디오 · CUBE TO XMP 실제 화면",
      mode_compare: "실시간 비교",
      mode_app: "데스크톱 화면",
      tag_original: "원본 · ORIGINAL",
      stage_hint: '슬라이더 드래그 비교 · <kbd>Space</kbd> 길게 눌러 원본 확인',
      pillar_1: "완전 무료 · MIT 오픈소스",
      pillar_1_sub: "구독 없음, 워터마크 없음, 전체 소스코드 공개",
      pillar_2: "100% 로컬 · 서버 업로드 없음",
      pillar_2_sub: "사진과 유료 LUT 팩이 절대 외부 서버로 전송되지 않습니다",
      pillar_3: "압축 해제 후 바로 실행",
      pillar_3_sub: "Python이나 별도 런타임 설치 없이 더블클릭으로 즉시 실행",
      pillar_4: "5개 언어 · 크로스 플랫폼",
      pillar_4_sub: "简中 / 繁中 / EN / 日本語 / 한국어 · Win / Mac / Linux",
      f1_title: "양방향 LUT 변환, 사진 없이도 컬러 스와치로 즉시 확인",
      f1_desc: "DaVinci Resolve나 카메라용 .CUBE LUT를 Lightroom / Camera Raw용 .XMP 프로필로 손쉽게 변환하고, RGBTable이 포함된 .XMP를 다시 .CUBE로 변환할 수 있습니다. 폴더 일괄 변환과 나만의 보정 레시피를 새 LUT로 굽기 기능도 지원합니다.",
      f1_spec1: "2³ – 65³ 3D LUT 지원 (XMP 내보내기 시 32³ 자동 리샘플링)",
      f1_spec2: "폴더 일괄 변환 · 컬러 스와치 미리보기 · 레시피 굽기",
      cap_convert_l: "암실 UI · 양방향 포맷 변환",
      cap_convert_r: ".CUBE ↔ .XMP · 16³ / 32³ 그리드 지원",
      qc_topbar: "브라우저 로컬 즉시 변환 · 서버 업로드 없음",
      qc_badge: "단일 파일 무료 체험",
      qc_drop_title: ".CUBE 또는 .XMP 파일 1개를 드롭하면 로컬에서 1초 만에 변환",
      qc_drop_sub: "2³–65³ 표준 3D LUT 지원 (32³ 초과 시 XMP 내보내기 자동 리샘플링)",
      qc_browse_btn: "LUT 파일 선택",
      qc_sample_btn: "샘플 Classic Negative로 체험",
      qc_change_file: "파일 변경",
      qc_swatch_label: "실시간 컬러 스와치 (상단: 원본 · 하단: LUT 적용)",
      qc_convert_to_xmp: "변환 및 .XMP 다운로드",
      qc_convert_to_cube: "변환 및 .CUBE 다운로드",
      qc_converting: "로컬 변환 중…",
      qc_done_msg: "변환 및 다운로드 완료! 실제 사진 보정이나 폴더 일괄 변환은 무료 데스크톱 앱에서 경험해 보세요 →",
      qc_multi_warn: "웹 체험판은 단일 파일만 지원해 첫 번째 파일을 불러왔습니다. 폴더 일괄 변환은 무료 데스크톱 앱을 이용해 주세요!",
      qc_err_ext: ".cube 또는 RGBTable이 포함된 .xmp 파일을 선택해 주세요.",
      qc_err_no_table: "이 .XMP는 3D RGBTable이 없는 일반 슬라이더 프리셋이라 .CUBE로 변환할 수 없습니다.",
      qc_err_1d: "표준 3D LUT만 지원합니다 (1D LUT 미지원).",
      qc_err_parse: "파일을 해석할 수 없습니다. 올바른 3D .CUBE 또는 카메라 프로필 .XMP인지 확인해 주세요.",
      qc_upsell_kicker: "FREE DESKTOP STUDIO · MIT",
      qc_upsell_title: "폴더 일괄 변환이나 실시간 사진 보정이 필요하신가요?",
      qc_upsell_sub: "단일 파일은 웹에서 바로, 무료 데스크톱 앱을 받으면 전체 암실 워크플로가 열립니다:",
      qc_upsell_sub_done: "✓ 방금 변환한 LUT를 무료 데스크톱 앱에 끌어다 놓고 실제 사진과 EXIF 프레임에 바로 적용해 보세요:",
      qc_u1: "폴더 단위 대량 .CUBE ↔ .XMP 원클릭 일괄 변환",
      qc_u2: "실시간 GPU 사진 보정, 분할 비교 및 원본 해상도 일괄 내보내기",
      qc_u3: "나만의 색감 레시피를 새로운 LUT 파일로 굽기",
      qc_u4: "11종 필름 & EXIF 카메라 프레임 기본 내장",
      qc_upsell_cta: "무료 데스크톱 앱 다운로드",
      qc_upsell_gh: "GitHub 오픈소스 보기 →",
      f2_title: "실시간 GPU 암실 스튜디오로 필름 톤 보정까지 한 번에",
      f2_desc: "단순 변환기를 넘어 사진을 끌어다 놓고 WebGL2 가속으로 실시간 보정 및 원본 해상도 일괄 내보내기가 가능합니다. 실시간 RGB 히스토그램, 원클릭 자동 보정, 다중 사진 레시피 동기화, Ctrl+Shift+C 클립보드 복사를 제공합니다.",
      f2_b1: "빛과 색: 노출, 대비, 밝은/어두운 영역, 화이트/블랙, 색온도, 6대역 HSL 및 스플릿 토닝",
      f2_b2: "광학 필름 질감: 샤픈, 시네마 할레이션(Halation), 색수차, 페이드, 비네팅, 필름 그레인",
      f2_b3: "크롭 및 배치 워크플로: 1:1 / 4:5 / 3:4 / 3:2 / 16:9 / 2.39:1 비율·회전·일괄 동기화 내보내기",
      cap_darkroom_l: "GPU 실시간 암실 · WebGL2 가속",
      cap_darkroom_r: "분할 비교 · 히스토그램 · 일괄 동기화",
      f3_title: "11종 필름 & EXIF 카메라 프레임, 텍스트 클릭만으로 즉시 편집",
      f3_desc: "원본 EXIF에서 카메라 기종, 렌즈, 초점거리, 조리개, 셔터스피드, ISO, 촬영일을 자동 인식합니다. 테두리 두께, 라운드, 폰트, 배경색, 레드 닷을 자유롭게 조절하며 아래 스타일 버튼으로 실제 렌더링 결과를 확인해 보세요.",
      fr_exif_dark: "다크룸 블랙",
      fr_film35: "35mm 필름 스프로킷",
      fr_film120: "120 중형 필름",
      fr_polaroid: "폴라로이드",
      fr_gallery: "갤러리 매트",
      fr_exif_light: "EXIF 화이트",
      fr_classic: "클래식 여백",
      fr_blur: "프로스트 글래스",
      fr_cinema: "시네마 2.39:1",
      fr_date: "레트로 날짜 스탬프",
      fr_ui: "앱 편집 화면",
      cap_frame_prefix: "실제 엔진 렌더링",
      cap_frame_ui: "앱 내 프레임 편집 화면 · 11종 스타일 기본 제공",
      cap_frame_r: "앱에서 프레임 텍스트를 클릭해 바로 수정 가능",
      f4_title: "로컬 LUT 라이브러리와 6종 필름 감성 프리셋 기본 내장",
      f4_desc: "독자적으로 조율한 6가지 필름 감성 프리셋이 기본 포함됩니다. 가져온 .CUBE / .XMP 파일은 로컬 라이브러리에 안전하게 복사되어 검색, 이름 변경, 메모, 최대 24개 즐겨찾기 고정을 지원합니다.",
      cap_library_l: "로컬 LUT 라이브러리 · 3:2 대형 미리보기",
      cap_library_r: "최대 24개 자주 쓰는 LUT 고정 가능",
      lut_astia: "부드러운 인물",
      lut_cc: "절제된 다큐멘터리",
      lut_cn: "빈티지 네거티브",
      lut_mono: "깊이 있는 흑백",
      lut_provia: "자연스러운 표준",
      lut_velvia: "선명한 풍경",
      dl_title: "사용 중인 운영체제를 선택하고 압축 해제 후 바로 실행하세요",
      dl_update_note: "팁: 앱이 새 버전을 자동으로 알려줍니다. 클릭 한 번으로 내 시스템용 패키지를 바로 다운로드하세요.",
      dl_all_releases: "모든 릴리스 및 SHA-256 체크섬 보기 →",
      dl_rec: "현재 OS",
      dl_win_desc: "무설치 포터블 ZIP 버전. 전체 압축 해제 후 CUBE-TO-XMP.exe를 실행하세요 (_internal 폴더 유지).",
      dl_win_btn: "Windows 다운로드",
      dl_mac_arm_desc: "Apple Silicon (M1–M4) 네이티브 빌드. 압축 해제 후 CUBE-TO-XMP.app을 바로 여세요.",
      dl_mac_arm_btn: "ARM64 다운로드",
      dl_mac_intel_desc: "Intel Mac 완벽 지원. 압축 해제 후 CUBE-TO-XMP.app으로 오프라인 변환 및 보정 가능.",
      dl_mac_intel_btn: "Intel 다운로드",
      dl_linux_desc: "Ubuntu 24.04 등 데스크톱 환경 지원. 압축 해제 후 CUBE-TO-XMP/CUBE-TO-XMP 실행.",
      dl_linux_btn: "Linux 다운로드",
      macos_tip: "미서명 macOS 빌드로 첫 실행 시 경고가 뜨면 「시스템 설정 → 개인정보 보호 및 보안」에서 허용하거나 터미널에서 아래 명령을 실행하세요:",
      copy_btn: "복사",
      faq_title: "자주 묻는 질문",
      faq_q1: "일부 .XMP 파일이 .CUBE로 변환되지 않는 이유는 무엇인가요?",
      faq_a1: "Lightroom의 .XMP는 3D 컬러 테이블(RGBTable)이 담긴 카메라 프로필과, 노출·채도 등 슬라이더 수치만 저장한 일반 프리셋 두 가지로 나뉩니다. 3D LUT 데이터가 포함된 프로필만 양방향 변환이 가능합니다.",
      faq_q2: "어떤 .CUBE 규격을 지원하나요? 32³보다 크면 어떻게 되나요?",
      faq_a2: "2³–65³ 범위(도메인 0–1)의 표준 3D LUT를 지원합니다(1D LUT 제외). Adobe XMP 규격 상한이 32³이므로 33³·65³ 파일은 삼선형 보간으로 매끄럽게 리샘플링됩니다.",
      faq_q3: "원본 LUT 파일을 삭제하면 라이브러리에서도 사라지나요?",
      faq_a3: "아니요. 가져오기 시 로컬 전용 라이브러리 폴더로 자동 복사되므로 원본 파일을 이동하거나 삭제해도 안전하게 유지됩니다.",
      faq_q4: "기본 내장된 6가지 필름 룩은 후지필름 공식 프로필인가요?",
      faq_a4: "아니요. Astia, Classic Chrome, Classic Negative, Monochrome, Provia, Velvia는 독자적으로 조율한 필름 감성 프리셋이며 후지필름 공식 제품과 무관합니다.",
      shortcuts_title: "암실 단축키",
      sc_1: "길게 눌러 원본 사진 확인",
      sc_2: "집중 보기 모드 (사이드바 숨김)",
      sc_3: "100% 배율 초기화",
      sc_4: "이전 / 다음 사진 이동",
      sc_5: "현재 보정 레시피 복사 / 붙여넣기",
      sc_6: "보정된 사진 클립보드 바로 복사",
      sc_7: "사진 또는 LUT 내보내기",
      cta_title: "당신의 LUT를 암실 스튜디오로 불러올 준비가 되셨나요?",
      cta_desc: "무료, 오픈소스, 무설치, 100% 오프라인. 사진 보정 작업에 도움이 되었다면 GitHub에서 Star를 눌러주시거나 주변 사진 친구들에게 공유해 주세요.",
      cta_dl: "최신 버전 무료 다운로드",
      cta_share: "공유 링크 복사",
      toast_copied_url: "링크가 복사되었습니다!",
      toast_copied_cmd: "터미널 명령어가 복사되었습니다",
      back_to_top: "↑ 맨 위로",
      os_cta: {
        "windows-x64": "Windows 무료 다운로드",
        "macos-arm64": "macOS (Apple Silicon) 무료 다운로드",
        "macos-x64": "macOS (Intel) 무료 다운로드",
        "linux-x64": "Linux 무료 다운로드",
        mobile: "데스크톱 앱 받기 (Win / Mac / Linux)",
      },
    },
  };

  /* ------------------------------------------------------------------------
     2. Utilities: Toast, OS Detection & Viewport Anchor Preservation
     ------------------------------------------------------------------------ */
  let lenisInstance = null;
  let refreshScrollbarFn = () => {};
  let toastTimer = null;

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function detectOS() {
    const ua = navigator.userAgent || "";
    const plat = navigator.platform || "";
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(plat) && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    if (isIOS || isAndroid) return "mobile";
    if (/Mac/i.test(plat) || /Mac OS X/i.test(ua)) return "macos-arm64";
    if (/Linux/i.test(plat)) return "linux-x64";
    return "windows-x64";
  }

  function updatePrimaryDownloadButton() {
    const heroBtn = document.getElementById("hero-primary-dl");
    const heroLabel = document.getElementById("hero-dl-label");
    const qcDlBtn = document.getElementById("qc-desktop-dl");
    const qcDlLabel = document.getElementById("qc-desktop-dl-label");
    const dict = I18N[state.lang] || I18N.zh;
    const osKey = state.detectedOs;
    const isMobile = osKey === "mobile";

    if (heroLabel && dict.os_cta[osKey]) {
      heroLabel.textContent = `${dict.os_cta[osKey]} (${state.version})`;
    }
    if (heroBtn) {
      if (isMobile) {
        heroBtn.href = "#download";
        heroBtn.removeAttribute("target");
        heroBtn.removeAttribute("rel");
      } else if (state.releaseAssets[osKey]) {
        heroBtn.href = state.releaseAssets[osKey];
        heroBtn.target = "_blank";
        heroBtn.rel = "noopener noreferrer";
      }
    }

    if (qcDlBtn) {
      if (isMobile) {
        qcDlBtn.href = "#download";
        qcDlBtn.removeAttribute("target");
        qcDlBtn.removeAttribute("rel");
      } else if (state.releaseAssets[osKey]) {
        qcDlBtn.href = state.releaseAssets[osKey];
        qcDlBtn.target = "_blank";
        qcDlBtn.rel = "noopener noreferrer";
      }
    }
    if (qcDlLabel && dict.qc_upsell_cta) {
      qcDlLabel.textContent = `${dict.qc_upsell_cta} (${state.version})`;
    }

    document.querySelectorAll(".dl-card").forEach((card) => {
      card.classList.toggle("recommended", !isMobile && card.dataset.os === osKey);
    });

    // Dynamically show the OTHER 3 platforms (or main 3 platforms on mobile)
    const allOs = [
      { key: "windows-x64", label: "Windows x64" },
      { key: "macos-arm64", label: "macOS M1–M4" },
      { key: "macos-x64", label: "macOS Intel" },
      { key: "linux-x64", label: "Linux" },
    ];
    const others = isMobile ? allOs.filter((item) => item.key !== "macos-x64") : allOs.filter((item) => item.key !== osKey);
    const jumpLinks = Array.from(document.querySelectorAll(".hero-platforms [data-jump-os]"));
    jumpLinks.forEach((link, idx) => {
      if (others[idx]) {
        link.dataset.jumpOs = others[idx].key;
        link.textContent = others[idx].label;
      }
    });
  }

  /**
   * Capture the section currently closest to the top of the viewport so
   * switching between languages of different line-lengths never causes
   * the user's current view to jump vertically.
   */
  function captureViewportAnchor(pinBottom = false) {
    const docHeight = document.documentElement.scrollHeight;
    const winHeight = window.innerHeight;
    const scrollY = lenisInstance ? lenisInstance.scroll : window.scrollY;
    const distToBottom = docHeight - winHeight - scrollY;

    if (pinBottom || distToBottom <= 36) {
      return { mode: "bottom", distToBottom: Math.max(0, distToBottom) };
    }
    if (scrollY <= 36) {
      return { mode: "top" };
    }
    const sections = Array.from(document.querySelectorAll("main > section, footer"));
    let anchor = null;
    let bestDist = Infinity;
    for (const sec of sections) {
      const top = sec.getBoundingClientRect().top;
      const dist = Math.abs(top - 80);
      if (dist < bestDist) {
        bestDist = dist;
        anchor = sec;
      }
    }
    return anchor ? { mode: "anchor", el: anchor, top: anchor.getBoundingClientRect().top } : { mode: "top" };
  }

  function restoreViewportAnchor(anchor) {
    if (!anchor || anchor.mode === "top") return;
    // Update Lenis cached document height limit BEFORE jumping
    lenisInstance?.resize?.();

    const docHeight = document.documentElement.scrollHeight;
    const winHeight = window.innerHeight;
    const maxScroll = Math.max(0, docHeight - winHeight);
    let targetScroll = null;

    if (anchor.mode === "bottom") {
      targetScroll = Math.max(0, maxScroll - anchor.distToBottom);
    } else if (anchor.mode === "anchor" && anchor.el) {
      const newTop = anchor.el.getBoundingClientRect().top;
      const delta = newTop - anchor.top;
      if (Math.abs(delta) > 1) {
        const currentScroll = lenisInstance ? lenisInstance.scroll : window.scrollY;
        targetScroll = Math.min(maxScroll, Math.max(0, currentScroll + delta));
      }
    }

    if (targetScroll !== null) {
      window.scrollTo(0, targetScroll);
      if (lenisInstance) {
        lenisInstance.scrollTo(targetScroll, { immediate: true, force: true });
      }
    }
  }

  /* ------------------------------------------------------------------------
     3. 5-Language Switcher (ZH / ZH-TW / EN / JA / KO)
     ------------------------------------------------------------------------ */
  function normalizeLang(raw) {
    if (!raw) return null;
    const lower = String(raw).toLowerCase();
    if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-hant" || lower === "tw") return "zh-TW";
    if (lower.startsWith("zh")) return "zh";
    if (lower.startsWith("ja")) return "ja";
    if (lower.startsWith("ko")) return "ko";
    if (lower.startsWith("en")) return "en";
    return null;
  }

  function applyLanguage(lang, persist = true, preserveView = true, pinBottom = false) {
    const normalized = LANG_META[lang] ? lang : normalizeLang(lang) || "zh";
    const anchor = preserveView ? captureViewportAnchor(pinBottom) : null;

    state.lang = normalized;
    const dict = I18N[state.lang] || I18N.zh;
    document.documentElement.lang = LANG_META[state.lang].htmlLang;
    document.title = dict.page_title;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) el.textContent = dict[key];
    });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      const key = el.getAttribute("data-i18n-html");
      if (dict[key]) el.innerHTML = dict[key];
    });

    const currentLabel = document.getElementById("lang-current-label");
    if (currentLabel) currentLabel.textContent = LANG_META[state.lang].label;

    document.querySelectorAll(".lang-option").forEach((btn) => {
      const active = btn.dataset.lang === state.lang;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    updatePrimaryDownloadButton();
    updateStageStatusText();
    updateFrameStatusText();
    updateQuickConverterTexts();

    if (anchor) {
      restoreViewportAnchor(anchor);
    }

    refreshScrollbarFn(false);
    window.ScrollTrigger?.refresh();

    if (persist) {
      try {
        localStorage.setItem("cube2xmp_lang", state.lang);
      } catch (_) {}
    }
  }

  function initLanguage() {
    const params = new URLSearchParams(window.location.search);
    const urlLang = normalizeLang(params.get("lang"));
    let saved = null;
    try {
      saved = normalizeLang(localStorage.getItem("cube2xmp_lang"));
    } catch (_) {}
    const browserPref = normalizeLang(navigator.language) || "zh";
    const initial = urlLang || saved || browserPref;

    applyLanguage(initial, false, false);

    const picker = document.getElementById("lang-picker");
    const toggleBtn = document.getElementById("lang-toggle");
    if (picker && toggleBtn) {
      const setOpen = (open) => {
        picker.classList.toggle("open", open);
        toggleBtn.setAttribute("aria-expanded", String(open));
      };

      toggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        setOpen(!picker.classList.contains("open"));
      });

      picker.querySelectorAll(".lang-option").forEach((opt) => {
        opt.addEventListener("click", () => {
          applyLanguage(opt.dataset.lang, true, true);
          setOpen(false);
        });
      });

      document.addEventListener("click", (e) => {
        if (!picker.contains(e.target)) setOpen(false);
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") setOpen(false);
      });
    }

    // Footer button cycles smoothly across all 5 languages while pinning bottom in place
    document.getElementById("footer-lang-btn")?.addEventListener("click", () => {
      const idx = LANG_ORDER.indexOf(state.lang);
      const next = LANG_ORDER[(idx + 1) % LANG_ORDER.length];
      applyLanguage(next, true, true, true);
    });
  }

  /* ------------------------------------------------------------------------
     4. Hero Interactive Before / After Slider & 6 LUT Switcher
     ------------------------------------------------------------------------ */
  function setSplit(percent) {
    const clamped = Math.max(2, Math.min(98, percent));
    state.splitPercent = clamped;
    const clip = document.getElementById("compare-before-clip");
    const handle = document.getElementById("compare-handle");
    const vp = document.getElementById("compare-viewport");
    if (clip) clip.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
    if (handle) handle.style.left = `${clamped}%`;
    if (vp) vp.setAttribute("aria-valuenow", String(Math.round(clamped)));
  }

  let lutSwapSeq = 0;
  function selectHeroLut(slug, displayName) {
    state.activeLut = slug;
    state.activeLutName = displayName;
    const afterImg = document.getElementById("compare-after-img");
    const afterLayer = afterImg?.parentElement;
    const afterTag = document.getElementById("compare-after-tag");
    const metaLabel = document.getElementById("stage-meta-label");
    const nextSrc = `assets/lut-${slug}.jpg?v=2`;

    if (afterTag) afterTag.textContent = displayName;
    if (metaLabel) metaLabel.textContent = `1400 × 933 · ${displayName} · 100%`;

    document.querySelectorAll("#hero-lut-pills .lut-pill").forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.lut === slug);
    });

    if (afterImg) {
      const seq = ++lutSwapSeq;
      const pre = new Image();
      pre.src = nextSrc;
      const commit = () => {
        if (seq !== lutSwapSeq) return;
        afterImg.src = nextSrc;
        afterLayer?.classList.remove("is-swapping");
      };
      afterLayer?.classList.add("is-swapping");
      if (pre.decode) {
        pre.decode().then(commit).catch(commit);
      } else {
        pre.onload = commit;
        pre.onerror = commit;
      }
    }
  }

  function updateStageStatusText() {
    const stage = document.getElementById("hero-stage");
    const statusText = document.getElementById("stage-status-text");
    if (!stage || !statusText) return;
    const dict = I18N[state.lang] || I18N.zh;
    const isApp = stage.classList.contains("is-app-view");
    statusText.textContent = dict[isApp ? "stage_status_app" : "stage_status_live"];
  }

  function initHeroCompare() {
    const vp = document.getElementById("compare-viewport");
    const stage = document.getElementById("hero-stage");
    if (!vp || !stage) return;

    let dragging = false;
    const updateFromClientX = (clientX) => {
      const rect = vp.getBoundingClientRect();
      if (!rect.width) return;
      setSplit(((clientX - rect.left) / rect.width) * 100);
    };

    vp.addEventListener("pointerdown", (e) => {
      dragging = true;
      vp.setPointerCapture?.(e.pointerId);
      updateFromClientX(e.clientX);
    });
    vp.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      updateFromClientX(e.clientX);
    });
    const stopDrag = () => {
      dragging = false;
    };
    vp.addEventListener("pointerup", stopDrag);
    vp.addEventListener("pointercancel", stopDrag);

    vp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSplit(state.splitPercent - 4);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSplit(state.splitPercent + 4);
      }
    });

    window.addEventListener("keydown", (e) => {
      if (
        e.code === "Space" &&
        document.activeElement?.tagName !== "BUTTON" &&
        document.activeElement?.tagName !== "A" &&
        document.activeElement?.tagName !== "SUMMARY"
      ) {
        const rect = vp.getBoundingClientRect();
        const inView = rect.top < window.innerHeight && rect.bottom > 0;
        if (inView && !stage.classList.contains("is-app-view")) {
          e.preventDefault();
          vp.classList.add("peeking-original");
        }
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "Space") vp.classList.remove("peeking-original");
    });

    const appView = stage.querySelector(".stage-app-view");
    document.querySelectorAll("[data-stage-mode]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const mode = tab.dataset.stageMode;
        const isApp = mode === "app";
        stage.classList.toggle("is-app-view", isApp);
        if (appView) appView.setAttribute("aria-hidden", String(!isApp));
        document.querySelectorAll("[data-stage-mode]").forEach((btn) => {
          const active = btn.dataset.stageMode === mode;
          btn.classList.toggle("active", active);
          btn.setAttribute("aria-selected", String(active));
        });
        updateStageStatusText();
      });
    });

    document.querySelectorAll("#hero-lut-pills .lut-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        if (stage.classList.contains("is-app-view")) {
          stage.classList.remove("is-app-view");
          if (appView) appView.setAttribute("aria-hidden", "true");
          document.querySelectorAll("[data-stage-mode]").forEach((btn) => {
            const active = btn.dataset.stageMode === "compare";
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-selected", String(active));
          });
          updateStageStatusText();
        }
        selectHeroLut(pill.dataset.lut, pill.dataset.lutName);
      });
    });

    document.querySelectorAll("[data-jump-lut]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const slug = chip.dataset.jumpLut;
        const match = document.querySelector(`#hero-lut-pills [data-lut="${slug}"]`);
        if (match) {
          stage.classList.remove("is-app-view");
          if (appView) appView.setAttribute("aria-hidden", "true");
          document.querySelectorAll("[data-stage-mode]").forEach((btn) => {
            const active = btn.dataset.stageMode === "compare";
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-selected", String(active));
          });
          updateStageStatusText();
          selectHeroLut(slug, match.dataset.lutName);
          scrollToTarget("#hero-stage");
        }
      });
    });

    setSplit(52);
  }

  /* ------------------------------------------------------------------------
     5. Section 03 — Live 11 Film & EXIF Frame Previewer (Localized Captions)
     ------------------------------------------------------------------------ */
  function updateFrameStatusText() {
    const activePill = document.querySelector(`#frame-pills [data-frame="${state.activeFrame}"]`);
    const labelEl = document.getElementById("frame-status-label");
    const capEl = document.getElementById("frame-caption-left");
    const dict = I18N[state.lang] || I18N.zh;
    if (!activePill || !labelEl) return;

    const styleName = activePill.textContent.trim();
    labelEl.textContent = `FUJIFILM X-T30 · 84mm f/4 1/170s ISO 100 · ${styleName}`;
    if (capEl) {
      capEl.textContent =
        state.activeFrame === "studio-ui"
          ? dict.cap_frame_ui
          : `${dict.cap_frame_prefix} · ${styleName}`;
    }
  }

  function initFramePicker() {
    const wrap = document.getElementById("frame-stage-wrap");
    const img = document.getElementById("frame-preview-img");
    if (!wrap || !img) return;

    let frameSwapSeq = 0;
    document.querySelectorAll("#frame-pills .frame-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const key = pill.dataset.frame;
        const src = pill.dataset.img;
        if (key === state.activeFrame) return;

        state.activeFrame = key;
        document.querySelectorAll("#frame-pills .frame-pill").forEach((b) => {
          b.classList.toggle("active", b.dataset.frame === key);
        });

        const seq = ++frameSwapSeq;
        wrap.classList.add("is-fading");
        const preloader = new Image();
        preloader.src = src;
        const commit = () => {
          if (seq !== frameSwapSeq) return;
          img.src = src;
          wrap.classList.remove("is-fading");
        };
        if (preloader.decode) {
          preloader.decode().then(commit).catch(commit);
        } else {
          preloader.onload = commit;
          preloader.onerror = commit;
        }
        updateFrameStatusText();
      });
    });
  }

  /* ------------------------------------------------------------------------
     5B. Embedded Local Quick Converter (.CUBE <-> .XMP, single file)
     ------------------------------------------------------------------------ */
  const qcState = {
    doc: null,
    fileName: "",
    converted: false,
  };

  const SWATCH_COLORS = [
    [0.10, 0.10, 0.11], // shadow
    [0.36, 0.36, 0.37], // mid-dark
    [0.64, 0.64, 0.65], // mid-light
    [0.91, 0.90, 0.88], // highlight
    [0.78, 0.56, 0.45], // skin tone
    [0.76, 0.25, 0.22], // crimson
    [0.86, 0.56, 0.22], // amber
    [0.86, 0.78, 0.30], // ochre yellow
    [0.31, 0.58, 0.36], // foliage green
    [0.24, 0.57, 0.62], // sea teal
    [0.25, 0.45, 0.75], // sky blue
    [0.52, 0.36, 0.66], // dusk violet
  ];

  function drawQuickSwatch(doc) {
    const canvas = document.getElementById("qc-swatch-canvas");
    if (!canvas || !doc || !window.LutCodec) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const cols = SWATCH_COLORS.length;
    const cellW = w / cols;
    const topH = Math.round(h * 0.28);

    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < cols; i++) {
      const [r, g, b] = SWATCH_COLORS[i];
      const x = Math.floor(i * cellW);
      const nextX = Math.floor((i + 1) * cellW);
      const cw = nextX - x;

      // Top strip: original reference color
      ctx.fillStyle = `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
      ctx.fillRect(x, 0, cw, topH);

      // Bottom strip: LUT transformed color
      const [or, og, ob] = window.LutCodec.sampleLutRgb(doc, r, g, b);
      ctx.fillStyle = `rgb(${or}, ${og}, ${ob})`;
      ctx.fillRect(x, topH + 1, cw, h - topH - 1);
    }
    ctx.fillStyle = "rgba(12, 12, 14, 0.65)";
    ctx.fillRect(0, topH, w, 1);
  }

  function showQcFeedback(msg, tone = "info") {
    const el = document.getElementById("qc-feedback");
    if (!el) return;
    el.textContent = msg;
    el.className = `qc-feedback${tone ? " is-" + tone : ""}`;
    el.hidden = !msg;
  }

  function updateQuickConverterTexts() {
    const dict = I18N[state.lang] || I18N.zh;
    const convertLabel = document.getElementById("qc-convert-label");
    if (qcState.doc && convertLabel) {
      convertLabel.textContent =
        qcState.doc.target === "XMP" ? dict.qc_convert_to_xmp : dict.qc_convert_to_cube;
    }
    const upsellSub = document.getElementById("qc-upsell-sub");
    if (upsellSub) {
      upsellSub.textContent = qcState.converted ? dict.qc_upsell_sub_done : dict.qc_upsell_sub;
    }
  }

  function initQuickConverter() {
    const dropzone = document.getElementById("qc-dropzone");
    const readyBox = document.getElementById("qc-ready");
    const fileInput = document.getElementById("qc-file-input");
    const browseBtn = document.getElementById("qc-browse-btn");
    const sampleBtn = document.getElementById("qc-sample-btn");
    const resetBtn = document.getElementById("qc-reset-btn");
    const convertBtn = document.getElementById("qc-convert-btn");
    const upsellCard = document.getElementById("qc-upsell");
    if (!dropzone || !readyBox || !fileInput) return;

    const loadTextAsLut = async (fileName, text, hadMultiple = false) => {
      const dict = I18N[state.lang] || I18N.zh;
      if (!window.LutCodec) return;
      const lower = fileName.toLowerCase();
      const baseTitle = fileName.replace(/\.(cube|xmp)$/i, "");
      try {
        let doc;
        if (lower.endsWith(".cube")) {
          doc = window.LutCodec.parseCubeText(text, baseTitle);
        } else if (lower.endsWith(".xmp")) {
          doc = await window.LutCodec.parseXmpText(text, baseTitle);
        } else {
          showQcFeedback(dict.qc_err_ext, "error");
          return;
        }
        qcState.doc = doc;
        qcState.fileName = fileName;
        qcState.converted = false;
        upsellCard?.classList.remove("is-highlighted");

        document.getElementById("qc-file-name").textContent = fileName;
        document.getElementById("qc-src-fmt").textContent = doc.source;
        document.getElementById("qc-dst-fmt").textContent = doc.target;
        const outGrid = doc.target === "XMP" && doc.size > 32 ? 32 : doc.size;
        const pts = (doc.size * doc.size * doc.size).toLocaleString();
        document.getElementById("qc-grid-meta").textContent =
          outGrid !== doc.size ? `${doc.size}³ → ${outGrid}³ · ${pts} pts` : `${doc.size}³ · ${pts} pts`;

        dropzone.hidden = true;
        readyBox.hidden = false;
        drawQuickSwatch(doc);
        updateQuickConverterTexts();

        if (hadMultiple) {
          showQcFeedback(dict.qc_multi_warn, "warn");
          upsellCard?.classList.add("is-highlighted");
        } else {
          showQcFeedback("", "");
        }
        refreshScrollbarFn(false);
        window.ScrollTrigger?.refresh();
      } catch (err) {
        const code = String(err?.message || "");
        if (code === "NO_RGB_TABLE") showQcFeedback(dict.qc_err_no_table, "error");
        else if (code === "UNSUPPORTED_1D") showQcFeedback(dict.qc_err_1d, "error");
        else showQcFeedback(dict.qc_err_parse, "error");
      }
    };

    const handleFiles = async (fileList) => {
      if (!fileList || !fileList.length) return;
      const hadMultiple = fileList.length > 1;
      const file = fileList[0];
      const text = await file.text();
      await loadTextAsLut(file.name, text, hadMultiple);
    };

    browseBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      fileInput.click();
    });

    dropzone.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      fileInput.click();
    });

    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });

    fileInput.addEventListener("change", () => {
      handleFiles(fileInput.files);
      fileInput.value = "";
    });

    ["dragenter", "dragover"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add("is-dragover");
      });
    });

    ["dragleave", "drop"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove("is-dragover");
      });
    });

    dropzone.addEventListener("drop", (e) => {
      if (e.dataTransfer?.files?.length) {
        handleFiles(e.dataTransfer.files);
      }
    });

    sampleBtn?.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        const res = await fetch("assets/sample-classic-negative.cube");
        if (!res.ok) throw new Error("fetch failed");
        const txt = await res.text();
        await loadTextAsLut("Fuji_Classic_Negative_NC.cube", txt, false);
      } catch (_) {
        const dict = I18N[state.lang] || I18N.zh;
        showQcFeedback(dict.qc_err_parse, "error");
      }
    });

    resetBtn?.addEventListener("click", () => {
      qcState.doc = null;
      qcState.fileName = "";
      qcState.converted = false;
      readyBox.hidden = true;
      dropzone.hidden = false;
      upsellCard?.classList.remove("is-highlighted");
      showQcFeedback("", "");
      updateQuickConverterTexts();
      refreshScrollbarFn(false);
    });

    convertBtn?.addEventListener("click", async () => {
      if (!qcState.doc || !window.LutCodec) return;
      const dict = I18N[state.lang] || I18N.zh;
      const labelEl = document.getElementById("qc-convert-label");
      convertBtn.disabled = true;
      if (labelEl) labelEl.textContent = dict.qc_converting;

      try {
        const doc = qcState.doc;
        const baseName = qcState.fileName.replace(/\.(cube|xmp)$/i, "") || doc.title || "converted_lut";
        let content, outName, mime;
        if (doc.target === "XMP") {
          content = await window.LutCodec.buildXmpText(doc.title, doc.size, doc.samples);
          outName = `${baseName}.xmp`;
          mime = "application/rdf+xml;charset=utf-8";
        } else {
          content = window.LutCodec.buildCubeText(doc.title, doc.size, doc.samples);
          outName = `${baseName}.cube`;
          mime = "text/plain;charset=utf-8";
        }

        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = outName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);

        qcState.converted = true;
        showQcFeedback(dict.qc_done_msg, "success");
        upsellCard?.classList.add("is-highlighted");
        updateQuickConverterTexts();
      } catch (_) {
        showQcFeedback(dict.qc_err_parse, "error");
      } finally {
        convertBtn.disabled = false;
        updateQuickConverterTexts();
      }
    });
  }

  /* ------------------------------------------------------------------------
     6. GitHub Live Sync (Stars + Latest Release Assets)
     ------------------------------------------------------------------------ */
  function formatBytes(bytes) {
    if (!bytes || isNaN(bytes)) return ".ZIP";
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatStars(count) {
    if (typeof count !== "number") return "";
    return count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count);
  }

  async function syncGitHubData() {
    try {
      const [repoRes, relRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${REPO}`, { headers: { Accept: "application/vnd.github+json" } }),
        fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } }),
      ]);

      if (repoRes.ok) {
        const repoData = await repoRes.json();
        const starEl = document.getElementById("gh-stars");
        if (starEl && typeof repoData.stargazers_count === "number") {
          starEl.textContent = `★ ${formatStars(repoData.stargazers_count)}`;
          starEl.hidden = false;
        }
      }

      if (relRes.ok) {
        const rel = await relRes.json();
        if (rel.tag_name) {
          state.version = rel.tag_name;
          document.querySelectorAll("[data-release-version]").forEach((el) => {
            el.textContent = rel.tag_name;
          });
        }
        if (Array.isArray(rel.assets)) {
          const matchers = {
            "windows-x64": /windows-x64\.zip$/i,
            "macos-arm64": /macos-arm64\.zip$/i,
            "macos-x64": /macos-x64\.zip$/i,
            "linux-x64": /linux-x64\.zip$/i,
          };
          for (const [osKey, regex] of Object.entries(matchers)) {
            const found = rel.assets.find((a) => regex.test(a.name));
            if (found) {
              state.releaseAssets[osKey] = found.browser_download_url;
              const link = document.querySelector(`[data-asset="${osKey}"]`);
              const size = document.querySelector(`[data-size="${osKey}"]`);
              if (link) link.href = found.browser_download_url;
              if (size) size.textContent = formatBytes(found.size);
            }
          }
        }
        updatePrimaryDownloadButton();
      }
    } catch (_) {}
  }

  /* ------------------------------------------------------------------------
     7. Mobile Drawer, Share & Copy Helpers
     ------------------------------------------------------------------------ */
  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  function copyText(text, successKey) {
    const dict = I18N[state.lang] || I18N.zh;
    const done = () => showToast(dict[successKey]);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function initUtilityActions() {
    const menuBtn = document.getElementById("mobile-menu-btn");
    const drawer = document.getElementById("mobile-drawer");
    if (menuBtn && drawer) {
      menuBtn.addEventListener("click", () => {
        const isOpen = drawer.classList.toggle("open");
        menuBtn.setAttribute("aria-expanded", String(isOpen));
      });
      drawer.querySelectorAll("a").forEach((a) => {
        a.addEventListener("click", () => {
          drawer.classList.remove("open");
          menuBtn.setAttribute("aria-expanded", "false");
        });
      });
    }

    const shareHandler = async () => {
      const shareUrl = window.location.href;
      if (navigator.share) {
        try {
          await navigator.share({ title: document.title, url: shareUrl });
          return;
        } catch (_) {}
      }
      copyText(shareUrl, "toast_copied_url");
    };

    document.getElementById("share-btn")?.addEventListener("click", shareHandler);
    document.getElementById("share-btn-bottom")?.addEventListener("click", shareHandler);

    document.getElementById("copy-macos-cmd")?.addEventListener("click", () => {
      const cmd = document.getElementById("macos-cmd")?.textContent || "";
      copyText(cmd, "toast_copied_cmd");
    });

    let focusCardTimer = null;
    document.querySelectorAll("[data-jump-os]").forEach((link) => {
      link.addEventListener("click", () => {
        const targetOs = link.dataset.jumpOs;
        if (!targetOs) return;
        document.querySelectorAll(".dl-card").forEach((c) => {
          c.classList.toggle("is-focused", c.dataset.os === targetOs);
        });
        clearTimeout(focusCardTimer);
        focusCardTimer = setTimeout(() => {
          document.querySelectorAll(".dl-card.is-focused").forEach((c) => {
            c.classList.remove("is-focused");
          });
        }, 2200);
      });
    });
  }

  /* ------------------------------------------------------------------------
     8. Lenis Smooth Scroll + Custom Viewfinder Scrollbar + GSAP
     ------------------------------------------------------------------------ */
  function getLayoutTop(el) {
    let top = 0;
    let cur = el;
    while (cur) {
      top += cur.offsetTop;
      cur = cur.offsetParent;
    }
    return top;
  }

  function scrollToTarget(selector) {
    const target = document.querySelector(selector);
    if (!target) return;
    const offset = selector === "#quick-converter" ? 116 : 84;
    const targetY = Math.max(0, getLayoutTop(target) - offset);
    if (lenisInstance) {
      lenisInstance.scrollTo(targetY, { duration: 1.0 });
    } else {
      window.scrollTo({ top: targetY, behavior: "smooth" });
    }
  }

  function initMotion() {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const progressWrap = document.getElementById("scroll-progress");
    const progressBar = document.getElementById("scroll-progress-bar");
    const progressTip = document.getElementById("scroll-progress-tip");

    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener("click", (e) => {
        const href = anchor.getAttribute("href");
        if (!href || href === "#") return;
        const target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        scrollToTarget(href);
      });
    });

    const sbRoot = document.getElementById("custom-scrollbar");
    const sbTrack = document.getElementById("scrollbar-track");
    const sbThumb = document.getElementById("scrollbar-thumb");
    const sbReadout = document.getElementById("scrollbar-readout");
    const backTopBtn = document.getElementById("back-to-top");
    const footerTopBtn = document.getElementById("footer-top-btn");
    const scrollToTop = () => {
      if (lenisInstance) {
        lenisInstance.scrollTo(0, { duration: 1.05 });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
    backTopBtn?.addEventListener("click", scrollToTop);
    footerTopBtn?.addEventListener("click", scrollToTop);
    let hideScrollTimer = null;
    let isDraggingThumb = false;
    let dragStartY = 0;
    let dragStartScroll = 0;

    const getScrollMetrics = () => {
      const docHeight = document.documentElement.scrollHeight;
      const winHeight = window.innerHeight;
      const maxScroll = Math.max(0, docHeight - winHeight);
      const trackHeight = sbTrack ? sbTrack.clientHeight : 0;
      const thumbHeight =
        docHeight > 0 && trackHeight > 0
          ? Math.max(44, Math.min(trackHeight * 0.45, (winHeight / docHeight) * trackHeight))
          : 56;
      return { docHeight, winHeight, maxScroll, trackHeight, thumbHeight };
    };

    const updateProgress = (markActive = false) => {
      const { maxScroll, trackHeight, thumbHeight } = getScrollMetrics();
      const scrollY = lenisInstance ? lenisInstance.scroll : window.scrollY;
      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;

      if (progressBar) progressBar.style.width = `${ratio * 100}%`;
      if (progressTip) {
        const pctText = `${String(Math.round(ratio * 100)).padStart(2, "0")}%`;
        progressTip.textContent = pctText;
        const clampedPct = Math.min(92, Math.max(8, ratio * 100));
        progressTip.style.left = `${clampedPct}%`;
      }
      if (backTopBtn) backTopBtn.classList.toggle("visible", scrollY > 480);

      if (sbRoot && sbThumb && trackHeight > 0) {
        sbRoot.style.visibility = maxScroll > 10 ? "visible" : "hidden";
        sbThumb.style.height = `${thumbHeight}px`;
        const maxTravel = Math.max(0, trackHeight - thumbHeight);
        sbThumb.style.transform = `translate(-50%, ${ratio * maxTravel}px)`;
        if (sbReadout) {
          sbReadout.textContent = `${String(Math.round(ratio * 100)).padStart(2, "0")}%`;
        }
        if (markActive) {
          sbRoot.classList.add("is-scrolling");
          clearTimeout(hideScrollTimer);
          hideScrollTimer = setTimeout(() => {
            if (!isDraggingThumb) sbRoot.classList.remove("is-scrolling");
          }, 1100);
        }
      }
    };

    refreshScrollbarFn = updateProgress;

    if (progressWrap) {
      let isScrubbing = false;
      const scrubToClientX = (clientX) => {
        const rect = progressWrap.getBoundingClientRect();
        if (!rect.width) return;
        const { maxScroll } = getScrollMetrics();
        const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const targetY = ratio * maxScroll;
        window.scrollTo(0, targetY);
        if (lenisInstance) {
          lenisInstance.scrollTo(targetY, { immediate: true, force: true });
        }
        updateProgress(true);
      };

      progressWrap.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        isScrubbing = true;
        progressWrap.classList.add("is-scrubbing");
        progressWrap.setPointerCapture?.(e.pointerId);
        scrubToClientX(e.clientX);
      });

      progressWrap.addEventListener("pointermove", (e) => {
        if (!isScrubbing) return;
        e.preventDefault();
        scrubToClientX(e.clientX);
      });

      const endScrub = () => {
        if (!isScrubbing) return;
        isScrubbing = false;
        progressWrap.classList.remove("is-scrubbing");
      };
      progressWrap.addEventListener("pointerup", endScrub);
      progressWrap.addEventListener("pointercancel", endScrub);
    }

    if (sbRoot && sbTrack && sbThumb) {
      sbThumb.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        isDraggingThumb = true;
        dragStartY = e.clientY;
        dragStartScroll = lenisInstance ? lenisInstance.scroll : window.scrollY;
        sbRoot.classList.add("is-dragging");
        sbThumb.setPointerCapture?.(e.pointerId);
      });

      sbThumb.addEventListener("pointermove", (e) => {
        if (!isDraggingThumb) return;
        const { maxScroll, trackHeight, thumbHeight } = getScrollMetrics();
        const maxTravel = Math.max(1, trackHeight - thumbHeight);
        const deltaRatio = (e.clientY - dragStartY) / maxTravel;
        const targetY = Math.min(maxScroll, Math.max(0, dragStartScroll + deltaRatio * maxScroll));
        if (lenisInstance) {
          lenisInstance.scrollTo(targetY, { immediate: true });
        } else {
          window.scrollTo(0, targetY);
        }
        updateProgress(true);
      });

      const endThumbDrag = () => {
        if (!isDraggingThumb) return;
        isDraggingThumb = false;
        sbRoot.classList.remove("is-dragging");
      };
      sbThumb.addEventListener("pointerup", endThumbDrag);
      sbThumb.addEventListener("pointercancel", endThumbDrag);

      sbTrack.addEventListener("pointerdown", (e) => {
        if (e.target === sbThumb || sbThumb.contains(e.target)) return;
        const rect = sbTrack.getBoundingClientRect();
        const { maxScroll, trackHeight, thumbHeight } = getScrollMetrics();
        const maxTravel = Math.max(1, trackHeight - thumbHeight);
        const clickOffset = e.clientY - rect.top - thumbHeight / 2;
        const ratio = Math.min(1, Math.max(0, clickOffset / maxTravel));
        const targetY = ratio * maxScroll;
        if (lenisInstance) {
          lenisInstance.scrollTo(targetY, { duration: 0.65 });
        } else {
          window.scrollTo({ top: targetY, behavior: "smooth" });
        }
      });
    }

    window.addEventListener("scroll", () => updateProgress(true), { passive: true });
    window.addEventListener("resize", () => updateProgress(false), { passive: true });
    window.addEventListener("load", () => updateProgress(false));
    document.querySelectorAll(".faq-item").forEach((det) => {
      det.addEventListener("toggle", () => {
        updateProgress(false);
        window.ScrollTrigger?.refresh();
      });
    });
    updateProgress(false);

    if (prefersReduced) return;

    if (typeof window.Lenis === "function") {
      lenisInstance = new window.Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        wheelMultiplier: 1.05,
        touchMultiplier: 1.4,
      });

      if (window.gsap && window.ScrollTrigger) {
        lenisInstance.on("scroll", () => {
          window.ScrollTrigger.update();
          updateProgress(true);
        });
        window.gsap.ticker.add((time) => {
          lenisInstance.raf(time * 1000);
        });
        window.gsap.ticker.lagSmoothing(0);
      } else {
        lenisInstance.on("scroll", () => updateProgress(true));
        const raf = (time) => {
          lenisInstance.raf(time);
          requestAnimationFrame(raf);
        };
        requestAnimationFrame(raf);
      }
    }

    if (window.gsap && window.ScrollTrigger) {
      const { gsap, ScrollTrigger } = window;
      gsap.registerPlugin(ScrollTrigger);

      gsap.from(".hero-anim", {
        y: 22,
        opacity: 0,
        duration: 0.72,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });

      gsap.from(".hero-stage-anim", {
        y: 28,
        opacity: 0,
        duration: 0.85,
        delay: 0.22,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });

      gsap.utils.toArray(".reveal-up").forEach((el) => {
        gsap.from(el, {
          y: 26,
          opacity: 0,
          duration: 0.7,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: { trigger: el, start: "top 86%", once: true },
        });
      });

      gsap.utils.toArray(".index-rule").forEach((rule) => {
        gsap.from(rule, {
          scaleX: 0,
          duration: 0.65,
          ease: "power2.out",
          clearProps: "transform",
          scrollTrigger: { trigger: rule, start: "top 88%", once: true },
        });
      });

      gsap.utils.toArray(".reveal-media").forEach((wrap) => {
        gsap.from(wrap, {
          y: 30,
          opacity: 0,
          duration: 0.78,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: { trigger: wrap, start: "top 85%", once: true },
        });
      });

      gsap.utils.toArray(".parallax-frame img").forEach((img) => {
        gsap.fromTo(
          img,
          { yPercent: -2.2 },
          {
            yPercent: 2.2,
            ease: "none",
            scrollTrigger: {
              trigger: img.closest(".media-card"),
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          }
        );
      });

      gsap.utils.toArray(".reveal-stagger").forEach((grid) => {
        const items = grid.querySelectorAll(".reveal-item");
        if (!items.length) return;
        gsap.from(items, {
          y: 20,
          opacity: 0,
          duration: 0.6,
          stagger: 0.07,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: { trigger: grid, start: "top 86%", once: true },
        });
      });
    }
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  document.addEventListener("dragstart", (e) => {
    if (e.target && e.target.tagName === "IMG") e.preventDefault();
  });

  document.addEventListener("DOMContentLoaded", () => {
    state.detectedOs = detectOS();
    initLanguage();
    initHeroCompare();
    initFramePicker();
    initQuickConverter();
    initUtilityActions();
    initMotion();
    syncGitHubData();
  });
})();

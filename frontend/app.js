(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const HSL_BANDS = ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple'];
  const HSL_KEYS = HSL_BANDS.flatMap(b => [`hsl${b}H`, `hsl${b}S`, `hsl${b}L`]);
  const DEFAULT_PARAMS = {
    strength: 1, exposure: 0, contrast: 0, highlights: 0, shadows: 0,
    whites: 0, blacks: 0, temp: 0, tint: 0, vibrance: 0, saturation: 0,
    splitHiHue: 38, splitHiSat: 0, splitShHue: 205, splitShSat: 0,
    sharpen: 0, halation: 0, aberration: 0, fade: 0, vignette: 0, grain: 0,
    cropAspect: 'free', cropX: 0, cropY: 0, cropW: 1, cropH: 1,
    rotate: 0, straighten: 0, perspV: 0, perspH: 0, aspectStretch: 0,
    flipH: false, flipV: false,
    border: 'none', borderScale: 1, borderRadius: 0, frameFontScale: 1,
    frameBg: 'auto', accentDot: 'red', frameShadow: true,
    showCamera: true, showLens: false, showExif: true, showDate: true,
    customCamera: '', customSpecs: '', customCaption: '',
    ...Object.fromEntries(HSL_KEYS.map(k => [k, 0]))
  };
  const CROP_RATIOS = {
    free: null, custom: null,
    '1:1': 1, '4:5': 4 / 5, '5:4': 5 / 4, '3:4': 3 / 4, '4:3': 4 / 3,
    '2:3': 2 / 3, '3:2': 3 / 2, '9:16': 9 / 16, '16:9': 16 / 9,
    '2.39:1': 2.39, '65:24': 65 / 24
  };
  const NUMERIC_PARAMS = [
    'strength','exposure','contrast','highlights','shadows','whites','blacks',
    'temp','tint','vibrance','saturation','splitHiHue','splitHiSat','splitShHue','splitShSat',
    'sharpen','halation','aberration','fade','vignette','grain',
    'straighten','perspV','perspH','aspectStretch','cropX','cropY','cropW','cropH',
    'borderScale','borderRadius','frameFontScale',
    ...HSL_KEYS
  ];
  const ACCENT_DOT_HEX = { red: '#c44236', amber: '#d97c2b', silver: '#9a9a94', none: null };
  const FRAME_BG_MAP = {
    warm: {bg:'#faf9f5', dark:false},
    white: {bg:'#ffffff', dark:false},
    stone: {bg:'#eceae4', dark:false},
    charcoal: {bg:'#161615', dark:true},
    obsidian: {bg:'#0c0b0a', dark:true},
  };
  const MAX_PINNED = 24;

  let state = null;
  let currentView = 'studio';
  let inspectorTab = 'grade';
  let userPickedInspectorTab = false;
  let gradeCat = 'all';
  let dockTab = 'pinned';
  let previewMode = 'split';
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let isPanning = false;
  let panOrigin = null;
  let filter = 'all';
  let busy = false;
  let split = 50;
  let savedSplitBeforePeek = null;
  let cropEditMode = false;
  let cropDraftBox = {x: 0, y: 0, w: 1, h: 1};
  let cropPreEditParams = null;
  let geomRafId = 0;
  let toastTimer;
  let tourIndex = -1;
  let welcomeOpen = false;
  let tourPrompted = false;
  let dockEditing = false;
  let editingItemId = null;
  let pickerOpen = false;
  let draggingPinId = null;
  let selectSeq = 0;
  let renderedPhotoGen = -1;
  let photoFormat = 'jpg';
  let currentParams = {...DEFAULT_PARAMS};
  let hslActiveBand = 'Red';
  let copiedRecipe = null;
  const undoStack = [];
  const redoStack = [];
  const checkedPhotoIds = new Set();

  const photoRecipes = new Map();
  const lutTableCache = new Map();
  const previewCache = new Map();
  const gpuGrader = window.GpuGrader ? new window.GpuGrader($('graded-canvas'), $('histogram-canvas')) : null;
  const useGpu = Boolean(gpuGrader && gpuGrader.supported);

  const ICONS = {
    pin: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.8 2.2 13.8 6.2 12.6 7.4 11.4 6.8 8.7 9.5 9.1 11.4 8 12.5 5.6 10.1 2.4 13.3 2.7 13.6 5.9 10.4 3.5 8 4.6 6.9 6.5 7.3 9.2 4.6 8.6 3.4Z"/></svg>',
    edit: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.4 2.5a1.5 1.5 0 0 1 2.1 2.1L5.8 12.3 2.5 13.5l1.2-3.3 7.7-7.7Z"/></svg>',
    trash: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.8 4.2h10.4M6 4.2V2.9a.7.7 0 0 1 .7-.7h2.6a.7.7 0 0 1 .7.7v1.3M4.4 4.2l.6 8.9a1 1 0 0 0 1 .9h4a1 1 0 0 0 1-.9l.6-8.9"/></svg>'
  };

  const langTags = {zh:'zh-CN','zh-TW':'zh-TW',en:'en',ja:'ja',ko:'ko'};
  const messages = {
    zh: {
      local:'本地运行',settings:'设置',preferences:'偏好设置',settingsTitle:'工作台偏好',language:'界面语言',languageHelp:'选择界面文字',appearance:'外观',appearanceHelp:'浅色纸面或暗房模式',light:'浅色',dark:'深色',motion:'界面动效',motionHelp:'切换和悬停过渡',cursorStyle:'鼠标指针',cursorStyleHelp:'仅在软件窗口内生效',cursorMacos:'macOS',cursorSystem:'系统默认',on:'开启',off:'关闭',libraryLocation:'LUT 库位置',libraryLocationHelp:'查看已导入的文件',replayTour:'使用引导',replayTourHelp:'重新查看四步快速上手',settingsFoot:'设置保存在本机，重启后仍会生效。',minimize:'最小化',maximize:'最大化',close:'关闭',
      switchDark:'切换到深色暗房',switchLight:'切换到浅色纸面',
      welcomeTitle:'选择界面语言',welcomeSub:'随时可在右上角「设置」中更改。',welcomeSkip:'直接开始',welcomeStart:'开始 4 步引导',
      workspace:'工作空间',studio:'工作台',photoLib:'照片库',library:'LUT 资料库',history:'导出记录',recent:'最近使用',quickGuide:'使用引导',localPrivacy:'文件与照片仅在本机处理',shortcutHint:'Space 原片 · Ctrl+Z 撤销',
      noPhotoLoaded:'尚未导入照片',emptyCanvasTitle:'选择开始方式',emptyCanvasSub:'也可直接将 .CUBE、.XMP 或照片拖放至此',emptyLutCardTitle:'转换 LUT',emptyLutCardDesc:'导入 .CUBE / .XMP 双向互转',emptyPhotoCardTitle:'照片修图',emptyPhotoCardDesc:'套用 LUT、精修与胶片相框',emptyBatchConvert:'批量转换多个 LUT',importPhotos:'导入照片',importFolder:'导入照片文件夹',
      photoLibTitle:'照片库',photoLibDesc:'集中管理导入的全部实拍图，支持勾选批量套用调色、相框与原图导出；点击任意照片进入工作台精修。',selectAll:'全选',unselectAll:'取消全选',selectedOf:'已选 {sel} / {total} 张',allCount:'共 {total} 张照片',applyCurrentRecipe:'批量套用当前调色',exportSelected:'导出已选 ({count})',exportAllPhotos:'导出全部 ({count})',removeSelected:'移除',noPhotosYet:'照片库还是空的',noPhotosYetHelp:'点右上角「导入照片」或「导入文件夹」开始你的第一批修图。',batchAppliedToast:'已将当前调色与相框套用到 {count} 张照片',photosRemovedToast:'已移除 {count} 张照片',
      batchCount:'{count} 张',original:'原片',compareEmptyHint:'点击下方胶片灵感，或调节右侧参数开始对比',compareEmptyFoot:'尚未应用风格',appliedFallback:'调色',filmInspiration:'LUT 预设',viewLibrary:'全部资料库',
      modeSplit:'对比',modeFinal:'成片',holdPeek:'按住看原片',
      tabGrade:'调色修图',tabConvert:'格式转换',noLookSelected:'无 LUT（仅参数调色）',autoGrade:'自动',undo:'撤销',redo:'重做',copyRecipe:'复制',pasteRecipe:'粘贴',resetGrade:'重置',
      redoneToast:'已重做调整',hslTitle:'HSL 局部色彩',hslHue:'色相',hslSat:'饱和度',hslLum:'明度',
      copyImageClip:'复制成片到剪贴板',copiedClipToast:'成片已复制到剪贴板，可直接 Ctrl+V 粘贴发送',
      bakeRecipeTitle:'烘焙当前调色为新 LUT',bakeToXmp:'导出 .XMP',bakeToCube:'导出 .CUBE',bakedLutToast:'已烘焙导出新 LUT：{name} · {size}³',
      shortcutsTitle:'快捷键一览',scPeek:'看原片',scFocus:'沉浸画布',scSidebar:'侧边栏',scDock:'预设栏',toggleDockTip:'收起/展开 LUT 预设栏 (Ctrl+J)',expandDockTip:'展开全部 / 恢复单行',toggleSidebar:'收起/展开侧边栏 (Ctrl+B)',scZoom:'重置缩放',scSwitch:'切换照片',scUndoRedo:'撤销/重做',scCopyPaste:'复制配方',scCopyImg:'复制成片',scExport:'导出',
      catAll:'全部',groupLight:'光影',groupColor:'色彩',groupFilm:'质感',groupFrame:'相框',
      paramStrength:'LUT 强度',paramExposure:'曝光',paramContrast:'对比度',paramHighlights:'高光',paramShadows:'阴影',paramWhites:'白色色阶',paramBlacks:'黑色色阶',paramTemp:'色温',paramTint:'色调',paramVibrance:'自然饱和度',paramSaturation:'饱和度',paramSharpen:'清晰锐化',paramFade:'褪色',paramVignette:'暗角',paramGrain:'颗粒',
      paramBorder:'胶片与 EXIF 相框',borderNone:'无',borderClassic:'留白',borderPolaroid:'拍立得',borderExifLight:'EXIF 白',borderExifDark:'暗房黑',borderFilm35:'35mm 胶片',borderFilm120:'120 中画幅',borderBlur:'毛玻璃',
      groupCrop:'构图与翻转',aspectFree:'原比例',aspectCustom:'自由',aspectXpan:'65:24 宽幅',groupTransform:'几何与变形',paramStraighten:'倾斜拉直',paramPerspV:'垂直透视',paramPerspH:'水平透视',paramStretch:'比例拉伸',cropModeBtn:'框选',cropReset:'重置',cropDone:'完成',dropTitle:'松开即可导入照片或 LUT',dropSub:'支持多张照片、整个文件夹以及 .CUBE / .XMP 文件',histogramEmpty:'导入照片后显示直方图',recentEmpty:'导出后自动记录',droppedToast:'已拖入导入：{summary}',
      noLutPill:'无 LUT',myRecipes:'我的配方',saveRecipeBtn:'＋ 保存当前',recipeNamePlaceholder:'配方名称，如：夜色复古…',recipeSavedToast:'已保存配方「{name}」',recipeAppliedToast:'已套用配方「{name}」',recipeDeletedToast:'已删除配方',
      splitToning:'分离色调',paramSplitHiHue:'高光色相',paramSplitHiSat:'高光着色',paramSplitShHue:'阴影色相',paramSplitShSat:'阴影着色',paramHalation:'电影光晕',paramAberration:'复古色差',
      borderGallery:'美术馆',borderCinema:'电影黑边',borderDate:'胶片日期',frameFontScale:'文字大小',accentDotLabel:'标点',toggleLens:'镜头',toggleShadow:'阴影',
      batchConvertLuts:'批量转换多个 CUBE / XMP…',batchConvertToast:'已批量转换 {count} 份 LUT',
      prefExportFmt:'默认导出格式',prefExportFmtHelp:'单张与批量默认',prefQuality:'JPG 画质',prefMaxEdge:'导出尺寸',prefMaxEdgeHelp:'长边上限',edgeOriginal:'原图',prefKeepExif:'保留原图 EXIF',prefKeepExifHelp:'关闭可保护隐私',keepOn:'保留',stripExif:'去除',prefSuffix:'命名后缀',prefSuffixHelp:'导出文件名规则',suffixLut:'_LUT名',suffixNone:'无后缀',prefSignature:'默认摄影师签名',prefSignatureHelp:'相框留空时自动填入',prefSignaturePlaceholder:'例如：Shot by HaoWen',resetLayout:'恢复默认工作区布局',resetLayoutHelp:'重置底栏高度、右侧宽度与画布底色',layoutResetToast:'已恢复默认工作区布局',
      prefAutoUpdate:'自动检查更新',prefAutoUpdateHelp:'启动时静默检测',checkUpdates:'检查更新',currentVersionFmt:'当前版本 v{ver}',checkingUpdates:'正在检查更新…',upToDateToast:'已是最新版本 (v{ver})',updateAvailableTitle:'发现新版本',updateAvailableToast:'发现新版本 v{ver}',updateViewAction:'查看',noticeViewAction:'查看详情',updateIgnore:'忽略此版本',updateLater:'稍后提醒',updateDownload:'前往下载',updateDownloading:'正在下载…',updateDownloadReady:'下载完成',updateDownloadFailed:'下载失败，请重试',updateCancel:'取消下载',openFolderAction:'打开文件夹',updateIgnoredToast:'已忽略 v{ver}，有更新的版本再提醒',updateFailedToast:'检查更新失败，请稍后重试',
      frameThickness:'边框厚度',frameRoundness:'画面圆角',frameBgLabel:'底色',autoShort:'自',toggleCamera:'机型',toggleExif:'曝光参数',toggleDate:'日期',customCameraLabel:'拍摄机型（留空自动读 EXIF）',customSpecsLabel:'曝光参数（焦距 / 光圈 / 快门 / ISO）',customCaptionLabel:'胶片字标 / 个人签名',autoExifChip:'自动EXIF',
      autoTagMap:{brighten:'提亮曝光',darken:'压暗过曝',highlights:'恢复高光',shadows:'拉起阴影',contrast:'优化反差',wb_warm:'校正偏冷色温',wb_cool:'校正偏暖色温',vibrance:'提升通透度',tame_sat:'柔和过饱和',balanced:'画面均衡，已轻微润色'},
      autoDoneToast:'智能分析完成：{summary}',
      copiedToast:'已复制当前 LUT 与调色配方',pastedToast:'已粘贴调色配方',undoneToast:'已撤销上一步调整',
      photoFormat:'导出格式',syncAll:'同步参数到全部 ({count} 张)',syncedToast:'已将当前 LUT、调色与相框同步到全部 {count} 张照片',exportPhoto:'导出照片',exportBatch:'批量导出全部 ({count} 张)',exportCurrentOnly:'仅导出当前这一张',
      photoExportedToast:'已导出照片 {name}',batchExportedToast:'已批量导出 {count} 张照片',photosAddedToast:'已导入 {count} 张照片',photosBatchAddedToast:'已导入 {count} 张照片，点击任意照片进入调色',resetGradeToast:'已重置调色参数',
      editDock:'编辑',done:'完成',resetDefault:'恢复默认',dockEditTip:'拖动卡片排序，点击 × 移出',addLook:'添加',addToDockTitle:'添加到常用 LUT 预设',importNewLut:'导入新 LUT…',allPinned:'库中所有 LUT 都已在常用中。',dockFull:'常用最多添加 24 份 LUT。',pinToast:'已加入常用预设',unpinToast:'已移出常用预设',pinsResetToast:'已恢复默认胶片预设',dockTabPinned:'常用',dockNoImported:'还没有导入自定义 LUT',dockQuickImport:'导入 LUT',
      libraryTitle:'LUT 资料库',libraryDescription:'点击缩略图即刻预览，可编辑名称备注或加入常用预设。',importLut:'导入 LUT',searchPlaceholder:'搜索名称、备注、格式…',all:'全部',pinned:'常用',builtIn:'内置',imported:'我的导入',
      pinAction:'加入常用',unpinAction:'移出常用',editAction:'编辑名称与备注',removeAction:'从库中移除',
      editLutTitle:'编辑 LUT 信息',lutName:'显示名称',lutNote:'风格备注',lutNotePlaceholder:'例如：街拍暖绿、柔和人像…',cancel:'取消',save:'保存',savedLutToast:'已保存修改',
      historyTitle:'导出记录',historyDescription:'本次运行期间已导出的 LUT 与照片。',currentLut:'当前 LUT',conversion:'转换',sourceFormat:'源格式',targetFormat:'输出格式',outputGrid:'输出网格',xmpGroup:'XMP 分组',description:'描述',optional:'可选',descriptionPlaceholder:'记录这份风格的用途…',
      originalPreview:'原片 / 预览',originalApplied:'原片 → {name}',emptyLut:'尚未选择 LUT',emptyLutHelp:'点击下方预设，或导入自己的文件开始。',grid:'{size}³ 网格',samples:'{count} 采样点',export:'导出 {format}',exportDisabled:'选择 LUT 后可导出',sizeEmpty:'选择 LUT 后可设置',sizeXmp:'最高 32³',sizeCube:'16–65³ 输出',noteXmp:'XMP 输出最高 32³；更大网格会自动重采样。',noteCube:'CUBE 输出支持最高 65³ 网格。',previewAlt:'{name} 风格预览',builtinTag:'内置',importedTag:'已导入',noLut:'没有找到 LUT',noLutHelp:'试试其他关键词，或导入自己的 CUBE / XMP 文件。',openFolder:'打开文件夹 ↗',noHistory:'还没有导出记录',noHistoryHelp:'导出照片或转换 LUT 后，结果会显示在这里。',connecting:'正在连接本地服务…',operationFailed:'本地操作失败',importedToast:'已导入 {count} 份 LUT。',exportToast:'已导出 {name} · {size}³',removedToast:'已从资料库移除。',settingsSaved:'设置已保存。',
      compareAria:'原片和调色效果对比',
      tourSkip:'跳过',tourPrev:'上一步',tourNext:'下一步',tourDone:'开始使用',
      tourSteps:[
        {target:'#compare-viewport',place:'bottom',title:'导入你的第一张照片',body:'点击「导入照片」或直接把照片、文件夹拖进窗口，即可实时查看 LUT 调色与相机 EXIF；多图导入会自动进入「照片库」批量管理。'},
        {target:'#film-strip',place:'top',title:'快捷胶片栏与多 LUT 管理',body:'支持在「常用 / 全部 / 我的导入」间切换，导入再多 LUT 也能滚轮横滑浏览；点「编辑」可自由拖动排序或增减常用预设。'},
        {target:'#inspector-panel',place:'left',inspectorTab:'grade',title:'实时调色、胶片相框与批量出图',body:'在「调色修图」里一键「✦ 自动」优化，精细调节 15 项参数、构图裁剪旋转与 8 款 35mm/120/EXIF 相框，支持全分辨率批量导出。'},
        {target:'#inspector-panel',place:'left',inspectorTab:'convert',title:'核心功能：CUBE ↔ XMP 双向转换',body:'切到「格式转换」即可把 .CUBE 3D LUT 无损转成 Lightroom / Camera Raw 可用的 .XMP 配置文件，或把 .XMP 反向转回 .CUBE，支持自定义网格精度与分组。'}
      ],
      filmNotes:['柔和人像','克制纪实','复古负片','黑白层次','自然标准','鲜明风景']
    },
    'zh-TW': {
      local:'本機運作',settings:'設定',preferences:'偏好設定',settingsTitle:'工作台偏好',language:'介面語言',languageHelp:'選擇介面文字',appearance:'外觀',appearanceHelp:'淺色紙面或暗房模式',light:'淺色',dark:'深色',motion:'介面動效',motionHelp:'切換與懸停過渡',cursorStyle:'滑鼠指標',cursorStyleHelp:'僅在軟體視窗內生效',cursorMacos:'macOS',cursorSystem:'系統預設',on:'開啟',off:'關閉',libraryLocation:'LUT 資料庫位置',libraryLocationHelp:'檢視已匯入的檔案',replayTour:'使用引導',replayTourHelp:'重新檢視四步快速上手',settingsFoot:'設定會保存在本機，重新開啟後仍然生效。',minimize:'最小化',maximize:'最大化',close:'關閉',
      switchDark:'切換至深色暗房',switchLight:'切換至淺色紙面',
      welcomeTitle:'選擇介面語言',welcomeSub:'隨時可在右上角「設定」中變更。',welcomeSkip:'直接開始',welcomeStart:'開始 4 步引導',
      workspace:'工作空間',studio:'工作台',photoLib:'照片庫',library:'LUT 資料庫',history:'匯出紀錄',recent:'最近使用',quickGuide:'使用引導',localPrivacy:'檔案與照片僅在本機處理',shortcutHint:'Space 原圖 · Ctrl+Z 復原',
      noPhotoLoaded:'尚未匯入照片',emptyCanvasTitle:'選擇開始方式',emptyCanvasSub:'也可直接將 .CUBE、.XMP 或照片拖放至此',emptyLutCardTitle:'轉換 LUT',emptyLutCardDesc:'匯入 .CUBE / .XMP 雙向互轉',emptyPhotoCardTitle:'照片修圖',emptyPhotoCardDesc:'套用 LUT、精修與底片相框',emptyBatchConvert:'批次轉換多個 LUT',importPhotos:'匯入照片',importFolder:'匯入照片資料夾',
      photoLibTitle:'照片庫',photoLibDesc:'集中管理匯入的全部實拍圖，支援勾選批次套用調色、相框與原圖匯出；點擊任意照片進入工作台精修。',selectAll:'全選',unselectAll:'取消全選',selectedOf:'已選 {sel} / {total} 張',allCount:'共 {total} 張照片',applyCurrentRecipe:'批次套用目前調色',exportSelected:'匯出已選 ({count})',exportAllPhotos:'匯出全部 ({count})',removeSelected:'移除',noPhotosYet:'照片庫還是空的',noPhotosYetHelp:'點右上角「匯入照片」或「匯入資料夾」開始第一批修圖。',batchAppliedToast:'已將目前調色與相框套用到 {count} 張照片',photosRemovedToast:'已移除 {count} 張照片',
      batchCount:'{count} 張',original:'原圖',compareEmptyHint:'點擊下方底片靈感，或調整右側參數開始對比',compareEmptyFoot:'尚未套用風格',appliedFallback:'調色',filmInspiration:'LUT 預設',viewLibrary:'完整資料庫',
      modeSplit:'對比',modeFinal:'成片',holdPeek:'按住看原圖',
      tabGrade:'調色修圖',tabConvert:'格式轉換',noLookSelected:'無 LUT（僅參數調色）',autoGrade:'自動',undo:'復原',redo:'重做',copyRecipe:'複製',pasteRecipe:'貼上',resetGrade:'重設',
      redoneToast:'已重做調整',hslTitle:'HSL 局部色彩',hslHue:'色相',hslSat:'飽和度',hslLum:'明度',
      copyImageClip:'複製成片到剪貼簿',copiedClipToast:'成片已複製到剪貼簿，可直接 Ctrl+V 貼上',
      bakeRecipeTitle:'烘焙目前調色為新 LUT',bakeToXmp:'匯出 .XMP',bakeToCube:'匯出 .CUBE',bakedLutToast:'已烘焙匯出新 LUT：{name} · {size}³',
      shortcutsTitle:'快捷鍵一覽',scPeek:'看原圖',scFocus:'沉浸畫布',scSidebar:'側邊欄',scDock:'預設欄',toggleDockTip:'收合/展開 LUT 預設欄 (Ctrl+J)',expandDockTip:'展開全部 / 恢復單行',toggleSidebar:'收合/展開側邊欄 (Ctrl+B)',scZoom:'重設縮放',scSwitch:'切換照片',scUndoRedo:'復原/重做',scCopyPaste:'複製配方',scCopyImg:'複製成片',scExport:'匯出',
      catAll:'全部',groupLight:'光影',groupColor:'色彩',groupFilm:'質感',groupFrame:'相框',
      paramStrength:'LUT 強度',paramExposure:'曝光',paramContrast:'對比度',paramHighlights:'亮部',paramShadows:'陰影',paramWhites:'白色色階',paramBlacks:'黑色色階',paramTemp:'色溫',paramTint:'色調',paramVibrance:'自然飽和度',paramSaturation:'飽和度',paramSharpen:'清晰銳化',paramFade:'褪色',paramVignette:'暗角',paramGrain:'顆粒',
      paramBorder:'底片與 EXIF 相框',borderNone:'無',borderClassic:'留白',borderPolaroid:'拍立得',borderExifLight:'EXIF 白',borderExifDark:'暗房黑',borderFilm35:'35mm 底片',borderFilm120:'120 中片幅',borderBlur:'毛玻璃',
      groupCrop:'構圖與翻轉',aspectFree:'原比例',aspectCustom:'自由',aspectXpan:'65:24 寬幅',groupTransform:'幾何與變形',paramStraighten:'傾斜拉直',paramPerspV:'垂直透視',paramPerspH:'水平透視',paramStretch:'比例拉伸',cropModeBtn:'框選',cropReset:'重設',cropDone:'完成',dropTitle:'放開即可匯入照片或 LUT',dropSub:'支援多張照片、整個資料夾及 .CUBE / .XMP 檔案',histogramEmpty:'匯入照片後顯示直方圖',recentEmpty:'匯出後自動記錄',droppedToast:'已拖放匯入：{summary}',
      noLutPill:'無 LUT',myRecipes:'我的配方',saveRecipeBtn:'＋ 儲存目前',recipeNamePlaceholder:'配方名稱，如：夜色復古…',recipeSavedToast:'已儲存配方「{name}」',recipeAppliedToast:'已套用配方「{name}」',recipeDeletedToast:'已刪除配方',
      splitToning:'分離色調',paramSplitHiHue:'亮部色相',paramSplitHiSat:'亮部著色',paramSplitShHue:'陰影色相',paramSplitShSat:'陰影著色',paramHalation:'電影光暈',paramAberration:'復古色差',
      borderGallery:'美術館',borderCinema:'電影黑邊',borderDate:'底片日期',frameFontScale:'文字大小',accentDotLabel:'標點',toggleLens:'鏡頭',toggleShadow:'陰影',
      batchConvertLuts:'批次轉換多個 CUBE / XMP…',batchConvertToast:'已批次轉換 {count} 份 LUT',
      prefExportFmt:'預設匯出格式',prefExportFmtHelp:'單張與批次預設',prefQuality:'JPG 畫質',prefMaxEdge:'匯出尺寸',prefMaxEdgeHelp:'長邊上限',edgeOriginal:'原圖',prefKeepExif:'保留原圖 EXIF',prefKeepExifHelp:'關閉可保護隱私',keepOn:'保留',stripExif:'去除',prefSuffix:'命名後綴',prefSuffixHelp:'匯出檔名規則',suffixLut:'_LUT名',suffixNone:'無後綴',prefSignature:'預設攝影師簽名',prefSignatureHelp:'相框留空時自動帶入',prefSignaturePlaceholder:'例如：Shot by HaoWen',resetLayout:'恢復預設工作區配置',resetLayoutHelp:'重設底欄高度、右側寬度與畫布底色',layoutResetToast:'已恢復預設工作區配置',
      prefAutoUpdate:'自動檢查更新',prefAutoUpdateHelp:'啟動時靜默檢測',checkUpdates:'檢查更新',currentVersionFmt:'目前版本 v{ver}',checkingUpdates:'正在檢查更新…',upToDateToast:'已是最新版本 (v{ver})',updateAvailableTitle:'發現新版本',updateAvailableToast:'發現新版本 v{ver}',updateViewAction:'檢視',noticeViewAction:'查看詳情',updateIgnore:'略過此版本',updateLater:'稍後提醒',updateDownload:'前往下載',updateDownloading:'正在下載…',updateDownloadReady:'下載完成',updateDownloadFailed:'下載失敗，請重試',updateCancel:'取消下載',openFolderAction:'打開資料夾',updateIgnoredToast:'已略過 v{ver}，有更新版本再提醒',updateFailedToast:'檢查更新失敗，請稍後再試',
      frameThickness:'邊框厚度',frameRoundness:'畫面圓角',frameBgLabel:'底色',autoShort:'自',toggleCamera:'機型',toggleExif:'曝光參數',toggleDate:'日期',customCameraLabel:'拍攝機型（留空自動讀 EXIF）',customSpecsLabel:'曝光參數（焦距 / 光圈 / 快門 / ISO）',customCaptionLabel:'底片字標 / 個人簽名',autoExifChip:'自動EXIF',
      autoTagMap:{brighten:'提亮曝光',darken:'收斂過曝',highlights:'修復亮部',shadows:'拉起陰影',contrast:'強化對比',wb_warm:'校正偏冷色溫',wb_cool:'校正偏暖色溫',vibrance:'提升鮮活度',tame_sat:'柔和過飽和',balanced:'畫面均衡，已微調潤色'},
      autoDoneToast:'智慧分析完成：{summary}',
      copiedToast:'已複製目前 LUT 與調色配方',pastedToast:'已貼上調色配方',undoneToast:'已復原上一步調整',
      photoFormat:'匯出格式',syncAll:'同步參數到全部 ({count} 張)',syncedToast:'已將目前 LUT、調色與相框同步到全部 {count} 張照片',exportPhoto:'匯出照片',exportBatch:'批次匯出全部 ({count} 張)',exportCurrentOnly:'僅匯出目前這一張',
      photoExportedToast:'已匯出照片 {name}',batchExportedToast:'已批次匯出 {count} 張照片',photosAddedToast:'已匯入 {count} 張照片',photosBatchAddedToast:'已匯入 {count} 張照片，點擊任意照片進入調色',resetGradeToast:'已重設調色參數',
      editDock:'編輯',done:'完成',resetDefault:'恢復預設',dockEditTip:'拖曳卡片排序，點擊 × 移出',addLook:'加入',addToDockTitle:'加入到常用 LUT 預設',importNewLut:'匯入新 LUT…',allPinned:'資料庫中所有 LUT 都已在常用中。',dockFull:'常用最多加入 24 份 LUT。',pinToast:'已加入常用預設',unpinToast:'已移出常用預設',pinsResetToast:'已恢復預設底片風格',dockTabPinned:'常用',dockNoImported:'還沒有匯入自訂 LUT',dockQuickImport:'匯入 LUT',
      libraryTitle:'LUT 資料庫',libraryDescription:'點擊縮圖即刻預覽，可編輯名稱備註或加入常用預設。',importLut:'匯入 LUT',searchPlaceholder:'搜尋名稱、備註、格式…',all:'全部',pinned:'常用',builtIn:'內建',imported:'我的匯入',
      pinAction:'加入常用',unpinAction:'移出常用',editAction:'編輯名稱與備註',removeAction:'從資料庫移除',
      editLutTitle:'編輯 LUT 資訊',lutName:'顯示名稱',lutNote:'風格備註',lutNotePlaceholder:'例如：街拍暖綠、柔和人像…',cancel:'取消',save:'儲存',savedLutToast:'已儲存變更',
      historyTitle:'匯出紀錄',historyDescription:'本次執行期間已匯出的 LUT 與照片。',currentLut:'目前 LUT',conversion:'轉換',sourceFormat:'來源格式',targetFormat:'輸出格式',outputGrid:'輸出網格',xmpGroup:'XMP 群組',description:'描述',optional:'選填',descriptionPlaceholder:'記錄這份風格的用途…',
      originalPreview:'原圖 / 預覽',originalApplied:'原圖 → {name}',emptyLut:'尚未選擇 LUT',emptyLutHelp:'點擊下方預設，或匯入自己的檔案開始。',grid:'{size}³ 網格',samples:'{count} 取樣點',export:'匯出 {format}',exportDisabled:'選擇 LUT 後可匯出',sizeEmpty:'選擇 LUT 後可設定',sizeXmp:'最高 32³',sizeCube:'16–65³ 輸出',noteXmp:'XMP 輸出最高 32³；更大網格會自動重新取樣。',noteCube:'CUBE 輸出支援最高 65³ 網格。',previewAlt:'{name} 風格預覽',builtinTag:'內建',importedTag:'已匯入',noLut:'找不到 LUT',noLutHelp:'試試其他關鍵字，或匯入自己的 CUBE / XMP 檔案。',openFolder:'開啟資料夾 ↗',noHistory:'還沒有匯出紀錄',noHistoryHelp:'匯出照片或轉換 LUT 後，結果會顯示在這裡。',connecting:'正在連線至本機服務…',operationFailed:'本機操作失敗',importedToast:'已匯入 {count} 份 LUT。',exportToast:'已匯出 {name} · {size}³',removedToast:'已從資料庫移除。',settingsSaved:'設定已儲存。',
      compareAria:'原圖與調色效果對比',
      tourSkip:'略過',tourPrev:'上一步',tourNext:'下一步',tourDone:'開始使用',
      tourSteps:[
        {target:'#compare-viewport',place:'bottom',title:'匯入你的第一張照片',body:'點擊「匯入照片」或直接將照片、資料夾拖進視窗，即時查看 LUT 調色與相機 EXIF；多圖匯入會自動進入「照片庫」批次管理。'},
        {target:'#film-strip',place:'top',title:'快捷底片欄與多 LUT 管理',body:'支援切換「常用 / 全部 / 我的匯入」，匯入再多 LUT 也能滾輪橫滑瀏覽；點「編輯」可拖曳排序常用預設。'},
        {target:'#inspector-panel',place:'left',inspectorTab:'grade',title:'即時調色、底片相框與批次出圖',body:'在「調色修圖」中一鍵「✦ 自動」最佳化，微調 15 項參數、構圖裁切旋轉與 8 款 35mm/120/EXIF 相框，支援原圖批次匯出。'},
        {target:'#inspector-panel',place:'left',inspectorTab:'convert',title:'核心功能：CUBE ↔ XMP 雙向轉換',body:'切換「格式轉換」即可將 .CUBE 3D LUT 轉成 Lightroom / Camera Raw 適用的 .XMP 設定檔，或將 .XMP 轉回 .CUBE，自訂網格精度與群組。'}
      ],
      filmNotes:['柔和人像','克制紀實','復古負片','黑白層次','自然標準','鮮明風景']
    },
    en: {
      local:'On-device',settings:'Settings',preferences:'PREFERENCES',settingsTitle:'Studio preferences',language:'Language',languageHelp:'Choose interface text',appearance:'Appearance',appearanceHelp:'Paper light or darkroom',light:'Light',dark:'Dark',motion:'Motion',motionHelp:'Transitions and hover feedback',cursorStyle:'Cursor',cursorStyleHelp:'Inside app window only',cursorMacos:'macOS',cursorSystem:'System',on:'On',off:'Off',libraryLocation:'LUT library',libraryLocationHelp:'View imported files',replayTour:'Quick guide',replayTourHelp:'Replay the 4-step walkthrough',settingsFoot:'Preferences are saved on this device.',minimize:'Minimize',maximize:'Maximize',close:'Close',
      switchDark:'Switch to darkroom theme',switchLight:'Switch to light theme',
      welcomeTitle:'Choose your language',welcomeSub:'You can change this anytime in Settings.',welcomeSkip:'Skip guide',welcomeStart:'Start 4-step guide',
      workspace:'WORKSPACE',studio:'Studio',photoLib:'Photo library',library:'LUT library',history:'Export history',recent:'RECENT',quickGuide:'Quick guide',localPrivacy:'Photos and files stay on this device',shortcutHint:'Space Peek · Ctrl+Z Undo',
      noPhotoLoaded:'No photo imported',emptyCanvasTitle:'Choose how to start',emptyCanvasSub:'Or drag & drop .CUBE, .XMP, or photos anywhere here',emptyLutCardTitle:'Convert LUT',emptyLutCardDesc:'.CUBE ↔ .XMP bidirectional export',emptyPhotoCardTitle:'Grade photos',emptyPhotoCardDesc:'Real-time LUTs, tone & film frames',emptyBatchConvert:'Batch convert LUTs',importPhotos:'Import photos',importFolder:'Import photo folder',
      photoLibTitle:'Photo library',photoLibDesc:'Browse imported photos like a contact sheet. Select multiple shots to batch-apply LUTs, frames, and export at full resolution.',selectAll:'Select all',unselectAll:'Clear selection',selectedOf:'{sel} / {total} selected',allCount:'{total} photo(s)',applyCurrentRecipe:'Apply current edits',exportSelected:'Export selected ({count})',exportAllPhotos:'Export all ({count})',removeSelected:'Remove',noPhotosYet:'Your photo library is empty',noPhotosYetHelp:'Click "Import photos" or "Import folder" to start grading.',batchAppliedToast:'Applied current edits & frame to {count} photo(s)',photosRemovedToast:'Removed {count} photo(s)',
      batchCount:'{count} photos',original:'Original',compareEmptyHint:'Choose a film look below or adjust sliders to compare',compareEmptyFoot:'No edits applied',appliedFallback:'Graded',filmInspiration:'LUT presets',viewLibrary:'Full library',
      modeSplit:'Split',modeFinal:'Final',holdPeek:'Hold for original',
      tabGrade:'Grade',tabConvert:'Convert',noLookSelected:'No LUT (Adjustments only)',autoGrade:'Auto',undo:'Undo',redo:'Redo',copyRecipe:'Copy',pasteRecipe:'Paste',resetGrade:'Reset',
      redoneToast:'Redid adjustment',hslTitle:'HSL selective color',hslHue:'Hue',hslSat:'Saturation',hslLum:'Luminance',
      copyImageClip:'Copy photo to clipboard',copiedClipToast:'Graded photo copied — press Ctrl+V to paste',
      bakeRecipeTitle:'Bake current grade into new LUT',bakeToXmp:'Export .XMP',bakeToCube:'Export .CUBE',bakedLutToast:'Baked new LUT: {name} · {size}³',
      shortcutsTitle:'Shortcuts',scPeek:'Peek original',scFocus:'Focus canvas',scSidebar:'Sidebar',scDock:'Presets bar',toggleDockTip:'Toggle LUT presets bar (Ctrl+J)',expandDockTip:'Expand all / single row',toggleSidebar:'Toggle sidebar (Ctrl+B)',scZoom:'Reset zoom',scSwitch:'Switch photo',scUndoRedo:'Undo/Redo',scCopyPaste:'Copy recipe',scCopyImg:'Copy photo',scExport:'Export',
      catAll:'All',groupLight:'Light',groupColor:'Color',groupFilm:'Film',groupFrame:'Frame',
      paramStrength:'LUT strength',paramExposure:'Exposure',paramContrast:'Contrast',paramHighlights:'Highlights',paramShadows:'Shadows',paramWhites:'Whites',paramBlacks:'Blacks',paramTemp:'Temperature',paramTint:'Tint',paramVibrance:'Vibrance',paramSaturation:'Saturation',paramSharpen:'Sharpen',paramFade:'Fade',paramVignette:'Vignette',paramGrain:'Grain',
      paramBorder:'Film & EXIF frames',borderNone:'None',borderClassic:'Border',borderPolaroid:'Polaroid',borderExifLight:'EXIF White',borderExifDark:'Darkroom',borderFilm35:'35mm Film',borderFilm120:'120 Medium',borderBlur:'Frosted',
      groupCrop:'Crop & flip',aspectFree:'Original',aspectCustom:'Free',aspectXpan:'65:24 XPan',groupTransform:'Geometry & warp',paramStraighten:'Straighten',paramPerspV:'Vertical',paramPerspH:'Horizontal',paramStretch:'Stretch',cropModeBtn:'Crop',cropReset:'Reset',cropDone:'Done',dropTitle:'Drop photos or LUTs to import',dropSub:'Supports multiple photos, folders, and .CUBE / .XMP files',histogramEmpty:'Histogram appears after import',recentEmpty:'Saved after export',droppedToast:'Imported via drop: {summary}',
      noLutPill:'No LUT',myRecipes:'My recipes',saveRecipeBtn:'＋ Save look',recipeNamePlaceholder:'Recipe name, e.g. Night Film…',recipeSavedToast:'Saved recipe "{name}"',recipeAppliedToast:'Applied recipe "{name}"',recipeDeletedToast:'Recipe deleted',
      splitToning:'Split toning',paramSplitHiHue:'Highlight hue',paramSplitHiSat:'Highlight tint',paramSplitShHue:'Shadow hue',paramSplitShSat:'Shadow tint',paramHalation:'Film halation',paramAberration:'Lens fringe',
      borderGallery:'Gallery',borderCinema:'Cinema',borderDate:'Date stamp',frameFontScale:'Text size',accentDotLabel:'Accent',toggleLens:'Lens',toggleShadow:'Shadow',
      batchConvertLuts:'Batch convert CUBE / XMP…',batchConvertToast:'Batch converted {count} LUT(s)',
      prefExportFmt:'Default format',prefExportFmtHelp:'Single & batch export',prefQuality:'JPEG quality',prefMaxEdge:'Export size',prefMaxEdgeHelp:'Longest edge cap',edgeOriginal:'Original',prefKeepExif:'Keep EXIF data',prefKeepExifHelp:'Turn off for privacy',keepOn:'Keep',stripExif:'Strip',prefSuffix:'Filename suffix',prefSuffixHelp:'Export naming rule',suffixLut:'_LUT',suffixNone:'None',prefSignature:'Default signature',prefSignatureHelp:'Auto-fills blank frame captions',prefSignaturePlaceholder:'e.g. Shot by Photographer',resetLayout:'Reset workspace layout',resetLayoutHelp:'Restore dock height, sidebar width & backdrop',layoutResetToast:'Workspace layout reset',
      prefAutoUpdate:'Auto-check updates',prefAutoUpdateHelp:'Silent check on launch',checkUpdates:'Check for updates',currentVersionFmt:'Version v{ver}',checkingUpdates:'Checking for updates…',upToDateToast:'You are up to date (v{ver})',updateAvailableTitle:'Update available',updateAvailableToast:'New version v{ver} available',updateViewAction:'View',noticeViewAction:'Details',updateIgnore:'Skip version',updateLater:'Later',updateDownload:'Download',updateDownloading:'Downloading…',updateDownloadReady:'Download complete',updateDownloadFailed:'Download failed, please try again',updateCancel:'Cancel download',openFolderAction:'Open folder',updateIgnoredToast:'Skipped v{ver}',updateFailedToast:'Could not check for updates',
      frameThickness:'Frame width',frameRoundness:'Corner radius',frameBgLabel:'Backdrop',autoShort:'A',toggleCamera:'Camera',toggleExif:'Exposure',toggleDate:'Date',customCameraLabel:'Camera model (auto from EXIF)',customSpecsLabel:'Exposure specs (focal / f-stop / shutter / ISO)',customCaptionLabel:'Film stock / signature',autoExifChip:'Auto EXIF',
      autoTagMap:{brighten:'lifted exposure',darken:'tamed brightness',highlights:'recovered highlights',shadows:'opened shadows',contrast:'enhanced contrast',wb_warm:'warmed cool cast',wb_cool:'cooled warm cast',vibrance:'boosted vibrance',tame_sat:'balanced saturation',balanced:'already balanced, subtle polish'},
      autoDoneToast:'Auto graded: {summary}',
      copiedToast:'Copied LUT and grading recipe',pastedToast:'Pasted grading recipe',undoneToast:'Undid last adjustment',
      photoFormat:'Format',syncAll:'Sync edits to all ({count})',syncedToast:'Synced LUT, grading, and frame to all {count} photos',exportPhoto:'Export photo',exportBatch:'Batch export all ({count})',exportCurrentOnly:'Export current photo only',
      photoExportedToast:'Exported {name}',batchExportedToast:'Batch exported {count} photos',photosAddedToast:'Imported {count} photo(s)',photosBatchAddedToast:'Imported {count} photos — click any shot to grade',resetGradeToast:'Adjustments reset',
      editDock:'Edit',done:'Done',resetDefault:'Reset',dockEditTip:'Drag to reorder, click × to remove',addLook:'Add',addToDockTitle:'Pin to studio dock',importNewLut:'Import new LUT…',allPinned:'Every LUT in your library is already pinned.',dockFull:'You can pin up to 24 LUTs in the dock.',pinToast:'Pinned to studio dock',unpinToast:'Removed from studio dock',pinsResetToast:'Restored default film looks',dockTabPinned:'Pinned',dockNoImported:'No imported LUTs yet',dockQuickImport:'Import',
      libraryTitle:'LUT library',libraryDescription:'Click any look to preview, edit its name or note, or pin it to the studio dock.',importLut:'Import LUT',searchPlaceholder:'Search name, note, or format…',all:'All',pinned:'Pinned',builtIn:'Built-in',imported:'Imported',
      pinAction:'Pin to studio dock',unpinAction:'Unpin from dock',editAction:'Edit name & note',removeAction:'Remove from library',
      editLutTitle:'Edit LUT details',lutName:'Display name',lutNote:'Note',lutNotePlaceholder:'e.g. Warm street green, soft portrait…',cancel:'Cancel',save:'Save',savedLutToast:'Changes saved',
      historyTitle:'Export history',historyDescription:'Photos and LUTs exported during this session.',currentLut:'CURRENT LUT',conversion:'CONVERT',sourceFormat:'Source',targetFormat:'Output',outputGrid:'Output grid',xmpGroup:'XMP group',description:'Description',optional:'Optional',descriptionPlaceholder:'Describe how you use this look…',
      originalPreview:'Original / Preview',originalApplied:'Original → {name}',emptyLut:'No LUT selected',emptyLutHelp:'Choose a look below or import your own file.',grid:'{size}³ grid',samples:'{count} samples',export:'Export {format}',exportDisabled:'Select a LUT to export',sizeEmpty:'Select a LUT first',sizeXmp:'Up to 32³',sizeCube:'16–65³ output',noteXmp:'XMP output supports up to 32³. Larger grids are resampled.',noteCube:'CUBE output supports grids up to 65³.',previewAlt:'{name} look preview',builtinTag:'Built-in',importedTag:'Imported',noLut:'No LUT found',noLutHelp:'Try another search or import a CUBE / XMP file.',openFolder:'Open folder ↗',noHistory:'No exports yet',noHistoryHelp:'Export graded photos or convert a LUT to see results here.',connecting:'Connecting to local service…',operationFailed:'Local operation failed',importedToast:'Imported {count} LUT(s).',exportToast:'Exported {name} · {size}³',removedToast:'Removed from the library.',settingsSaved:'Settings saved.',
      compareAria:'Compare original and graded result',
      tourSkip:'Skip',tourPrev:'Back',tourNext:'Next',tourDone:'Get started',
      tourSteps:[
        {target:'#compare-viewport',place:'bottom',title:'Import or drop your first photo',body:'Click "Import photos" or drag photos, folders, or LUTs directly onto the window to preview real-time grading and camera EXIF.'},
        {target:'#film-strip',place:'top',title:'Quick film dock for large LUT libraries',body:'Switch between Pinned, All, and Imported looks, scroll smoothly with your wheel, or click Edit to drag-reorder favorites.'},
        {target:'#inspector-panel',place:'left',inspectorTab:'grade',title:'Auto-tone, crop, film frames & batch export',body:'Use ✦ Auto tone, 15 grading sliders, aspect crop/rotate, and 8 customizable 35mm/120/EXIF frames with full-res batch export.'},
        {target:'#inspector-panel',place:'left',inspectorTab:'convert',title:'Core feature: CUBE ↔ XMP conversion',body:'Switch to "Convert" to transform .CUBE 3D LUTs into Adobe Lightroom / Camera Raw .XMP profiles (or back to .CUBE) with custom grid size and group metadata.'}
      ],
      filmNotes:['Soft portraits','Restrained documentary','Vintage negative','Monochrome depth','Natural color','Vivid landscapes']
    },
    ja: {
      local:'ローカル処理',settings:'設定',preferences:'環境設定',settingsTitle:'ワークスペース設定',language:'表示言語',languageHelp:'UI の言語を選択',appearance:'外観',appearanceHelp:'ライトまたは暗室モード',light:'ライト',dark:'ダーク',motion:'モーション',motionHelp:'画面遷移やホバー効果',cursorStyle:'カーソル',cursorStyleHelp:'アプリ内のみ適用',cursorMacos:'macOS',cursorSystem:'システム',on:'オン',off:'オフ',libraryLocation:'LUT フォルダ',libraryLocationHelp:'取り込んだファイルを開く',replayTour:'クイックガイド',replayTourHelp:'4ステップ案内をもう一度見る',settingsFoot:'設定はこの端末に保存されます。',minimize:'最小化',maximize:'最大化',close:'閉じる',
      switchDark:'暗室ダークモードに切替',switchLight:'ライトモードに切替',
      welcomeTitle:'表示言語を選択',welcomeSub:'右上の「設定」からいつでも変更できます。',welcomeSkip:'そのまま始める',welcomeStart:'4ステップガイドを見る',
      workspace:'ワークスペース',studio:'スタジオ',photoLib:'写真ライブラリ',library:'LUT ライブラリ',history:'書き出し履歴',recent:'最近使用',quickGuide:'ガイド',localPrivacy:'写真と LUT はすべてローカルで処理されます',shortcutHint:'Space 元画像 · Ctrl+Z 戻す',
      noPhotoLoaded:'写真未読込',emptyCanvasTitle:'作業を選択して開始',emptyCanvasSub:'.CUBE・.XMP・写真を直接ドロップすることもできます',emptyLutCardTitle:'LUT 変換',emptyLutCardDesc:'.CUBE / .XMP を相互変換',emptyPhotoCardTitle:'写真レタッチ',emptyPhotoCardDesc:'LUT 適用・色補正・フィルム枠',emptyBatchConvert:'複数 LUT を一括変換',importPhotos:'写真を追加',importFolder:'写真フォルダを読込',
      photoLibTitle:'写真ライブラリ',photoLibDesc:'読み込んだ写真を一覧管理。複数選択して補正・フレームの一括適用や一括書き出しができます。',selectAll:'すべて選択',unselectAll:'選択解除',selectedOf:'{sel} / {total} 枚選択中',allCount:'全 {total} 枚',applyCurrentRecipe:'現在の補正を一括適用',exportSelected:'選択を書き出し ({count})',exportAllPhotos:'すべて書き出し ({count})',removeSelected:'削除',noPhotosYet:'写真がまだありません',noPhotosYetHelp:'右上の「写真を追加」または「フォルダを読込」から始めましょう。',batchAppliedToast:'{count} 枚に現在の補正とフレームを適用しました',photosRemovedToast:'{count} 枚の写真を削除しました',
      batchCount:'{count} 枚',original:'元画像',compareEmptyHint:'下のプリセットを選ぶか、右のスライダーで調整してください',compareEmptyFoot:'スタイル未適用',appliedFallback:'補正後',filmInspiration:'LUT プリセット',viewLibrary:'すべて見る',
      modeSplit:'比較',modeFinal:'仕上がり',holdPeek:'長押しで元画像',
      tabGrade:'カラー調整',tabConvert:'形式変換',noLookSelected:'LUT なし（補正のみ）',autoGrade:'自動',undo:'戻す',redo:'やり直し',copyRecipe:'コピー',pasteRecipe:'貼付',resetGrade:'リセット',
      redoneToast:'調整をやり直しました',hslTitle:'HSL カラー別補正',hslHue:'色相',hslSat:'彩度',hslLum:'輝度',
      copyImageClip:'画像をクリップボードにコピー',copiedClipToast:'仕上がり画像をコピーしました（Ctrl+V で貼付可）',
      bakeRecipeTitle:'現在の調整を新しい LUT に出力',bakeToXmp:'.XMP 出力',bakeToCube:'.CUBE 出力',bakedLutToast:'新しい LUT を生成しました：{name} · {size}³',
      shortcutsTitle:'ショートカット',scPeek:'元画像',scFocus:'集中表示',scSidebar:'サイドバー',scDock:'プリセット欄',toggleDockTip:'LUT プリセット欄切替 (Ctrl+J)',expandDockTip:'全表示 / 1行表示',toggleSidebar:'サイドバー切替 (Ctrl+B)',scZoom:'ズーム解除',scSwitch:'写真切替',scUndoRedo:'戻す/やり直し',scCopyPaste:'レシピ複製',scCopyImg:'画像コピー',scExport:'書き出し',
      catAll:'すべて',groupLight:'光',groupColor:'カラー',groupFilm:'質感',groupFrame:'枠',
      paramStrength:'LUT 強度',paramExposure:'露出',paramContrast:'コントラスト',paramHighlights:'ハイライト',paramShadows:'シャドウ',paramWhites:'白レベル',paramBlacks:'黒レベル',paramTemp:'色温度',paramTint:'色かぶり',paramVibrance:'自然な彩度',paramSaturation:'彩度',paramSharpen:'シャープ',paramFade:'フェード',paramVignette:'周辺減光',paramGrain:'グレイン',
      paramBorder:'フィルム・EXIF フレーム',borderNone:'なし',borderClassic:'余白',borderPolaroid:'ポラロイド',borderExifLight:'EXIF 白',borderExifDark:'暗室黒',borderFilm35:'35mm',borderFilm120:'120 中判',borderBlur:'すりガラス',
      groupCrop:'トリミング・反転',aspectFree:'元の比率',aspectCustom:'自由',aspectXpan:'65:24 ワイド',groupTransform:'傾き・変形',paramStraighten:'水平補正',paramPerspV:'垂直パース',paramPerspH:'水平パース',paramStretch:'縦横ストレッチ',cropModeBtn:'枠選択',cropReset:'リセット',cropDone:'完了',dropTitle:'ドロップして写真または LUT を追加',dropSub:'複数枚の写真・フォルダ・.CUBE / .XMP に対応',histogramEmpty:'写真読込後にヒストグラム表示',recentEmpty:'書き出し後に自動記録',droppedToast:'ドロップで読み込み：{summary}',
      noLutPill:'LUT なし',myRecipes:'マイレシピ',saveRecipeBtn:'＋ 保存',recipeNamePlaceholder:'レシピ名（例：夜景シネマ）',recipeSavedToast:'レシピ「{name}」を保存しました',recipeAppliedToast:'レシピ「{name}」を適用しました',recipeDeletedToast:'レシピを削除しました',
      splitToning:'スプリットトーン',paramSplitHiHue:'ハイライト色相',paramSplitHiSat:'ハイライト彩度',paramSplitShHue:'シャドウ色相',paramSplitShSat:'シャドウ彩度',paramHalation:'ハレーション',paramAberration:'色収差',
      borderGallery:'ギャラリー',borderCinema:'シネマ',borderDate:'日付印字',frameFontScale:'文字サイズ',accentDotLabel:'アクセント',toggleLens:'レンズ',toggleShadow:'影',
      batchConvertLuts:'複数の CUBE / XMP を一括変換…',batchConvertToast:'{count} 件の LUT を一括変換しました',
      prefExportFmt:'既定の書き出し形式',prefExportFmtHelp:'単枚・一括共通',prefQuality:'JPG 画質',prefMaxEdge:'出力サイズ',prefMaxEdgeHelp:'長辺の上限',edgeOriginal:'原寸',prefKeepExif:'EXIF を保持',prefKeepExifHelp:'プライバシー保護のため削除可',keepOn:'保持',stripExif:'削除',prefSuffix:'ファイル名接尾辞',prefSuffixHelp:'書き出し命名ルール',suffixLut:'_LUT名',suffixNone:'なし',prefSignature:'既定の署名',prefSignatureHelp:'空欄フレームに自動挿入',prefSignaturePlaceholder:'例：Shot by Photographer',resetLayout:'レイアウトを初期化',resetLayoutHelp:'ドック高さ・幅・背景色を戻す',layoutResetToast:'レイアウトを初期化しました',
      prefAutoUpdate:'自動アップデート確認',prefAutoUpdateHelp:'起動時にバックグラウンドで確認',checkUpdates:'アップデートを確認',currentVersionFmt:'現在のバージョン v{ver}',checkingUpdates:'更新を確認中…',upToDateToast:'最新バージョンです (v{ver})',updateAvailableTitle:'新しいバージョンがあります',updateAvailableToast:'新バージョン v{ver} が利用可能です',updateViewAction:'確認',noticeViewAction:'詳細を見る',updateIgnore:'この版を無視',updateLater:'あとで',updateDownload:'ダウンロード',updateDownloading:'ダウンロード中…',updateDownloadReady:'ダウンロード完了',updateDownloadFailed:'ダウンロードに失敗しました。もう一度お試しください',updateCancel:'ダウンロードをキャンセル',openFolderAction:'フォルダを開く',updateIgnoredToast:'v{ver} を無視しました',updateFailedToast:'更新の確認に失敗しました',
      frameThickness:'枠の太さ',frameRoundness:'角丸',frameBgLabel:'背景色',autoShort:'自',toggleCamera:'機種',toggleExif:'露出情報',toggleDate:'日付',customCameraLabel:'カメラ機種（空欄で EXIF 自動取得）',customSpecsLabel:'撮影情報（焦点距離 / F値 / SS / ISO）',customCaptionLabel:'フィルム名 / サイン',autoExifChip:'自動EXIF',
      autoTagMap:{brighten:'露出を明るく',darken:'白飛び抑制',highlights:'ハイライト復元',shadows:'シャドウ補正',contrast:'コントラスト最適化',wb_warm:'色温度を暖かく',wb_cool:'色温度を涼しく',vibrance:'自然な彩度アップ',tame_sat:'彩度を落ち着かせ',balanced:'良好な露出を微調整'},
      autoDoneToast:'自動解析完了：{summary}',
      copiedToast:'LUT と調整レシピをコピーしました',pastedToast:'調整レシピを貼り付けました',undoneToast:'直前の調整を取り消しました',
      photoFormat:'書き出し形式',syncAll:'全 {count} 枚に設定を同期',syncedToast:'LUT・調整・フレームを全 {count} 枚に同期しました',exportPhoto:'写真を書き出す',exportBatch:'全 {count} 枚を一括書き出し',exportCurrentOnly:'表示中の 1 枚のみ書き出す',
      photoExportedToast:'{name} を書き出しました',batchExportedToast:'{count} 枚の写真を一括書き出しました',photosAddedToast:'{count} 枚の写真を追加しました',photosBatchAddedToast:'{count} 枚を読み込みました。写真をクリックして調整できます',resetGradeToast:'調整パラメータをリセットしました',
      editDock:'編集',done:'完了',resetDefault:'初期化',dockEditTip:'ドラッグで並び替え、× で解除',addLook:'追加',addToDockTitle:'スタジオに固定する LUT を選択',importNewLut:'新しい LUT を読込…',allPinned:'すべての LUT がすでに固定されています。',dockFull:'最大 24 件まで固定できます。',pinToast:'スタジオに固定しました',unpinToast:'固定を解除しました',pinsResetToast:'既定のプリセットに戻しました',dockTabPinned:'固定',dockNoImported:'読み込んだ LUT はまだありません',dockQuickImport:'読込',
      libraryTitle:'LUT ライブラリ',libraryDescription:'クリックで即座にプレビュー。名前の編集やスタジオへの固定ができます。',importLut:'LUT を読込',searchPlaceholder:'名前・メモ・形式で検索…',all:'すべて',pinned:'固定',builtIn:'内蔵',imported:'読込済み',
      pinAction:'スタジオに固定',unpinAction:'固定を解除',editAction:'名前とメモを編集',removeAction:'ライブラリから削除',
      editLutTitle:'LUT 情報を編集',lutName:'表示名',lutNote:'メモ',lutNotePlaceholder:'例：スナップ用グリーン、人物向け…',cancel:'キャンセル',save:'保存',savedLutToast:'変更を保存しました',
      historyTitle:'書き出し履歴',historyDescription:'このセッションで書き出した写真と LUT。',currentLut:'選択中の LUT',conversion:'変換',sourceFormat:'入力形式',targetFormat:'出力形式',outputGrid:'出力グリッド',xmpGroup:'XMP グループ',description:'説明',optional:'任意',descriptionPlaceholder:'このルックの用途をメモ…',
      originalPreview:'元画像 / プレビュー',originalApplied:'元画像 → {name}',emptyLut:'LUT が未選択です',emptyLutHelp:'下のプリセットを選ぶか、ファイルを取り込んでください。',grid:'{size}³ グリッド',samples:'{count} サンプル',export:'{format} を書き出す',exportDisabled:'LUT を選択してください',sizeEmpty:'LUT 選択後に設定可能',sizeXmp:'最大 32³',sizeCube:'16–65³ 出力',noteXmp:'XMP は最大 32³ まで対応。超過分は自動リサンプリングされます。',noteCube:'CUBE は最大 65³ グリッドまで対応します。',previewAlt:'{name} のプレビュー',builtinTag:'内蔵',importedTag:'読込済み',noLut:'LUT が見つかりません',noLutHelp:'検索語を変えるか、CUBE / XMP ファイルを読み込んでください。',openFolder:'フォルダを開く ↗',noHistory:'書き出し履歴はまだありません',noHistoryHelp:'写真や LUT を書き出すとここに表示されます。',connecting:'ローカルサービスに接続中…',operationFailed:'処理に失敗しました',importedToast:'{count} 件の LUT を読み込みました。',exportToast:'{name} を書き出しました · {size}³',removedToast:'ライブラリから削除しました。',settingsSaved:'設定を保存しました。',
      compareAria:'元画像と補正後の比較',
      tourSkip:'スキップ',tourPrev:'戻る',tourNext:'次へ',tourDone:'はじめる',
      tourSteps:[
        {target:'#compare-viewport',place:'bottom',title:'最初の写真を読み込む・ドロップ',body:'「写真を追加」または写真・フォルダのドラッグ＆ドロップで即座に LUT 効果と EXIF を確認できます。複数枚は写真ライブラリへ。'},
        {target:'#film-strip',place:'top',title:'たくさんの LUT も快適に管理',body:'「固定 / すべて / 読込済み」を切替えてホイール横スクロール。「編集」でドラッグ並び替えも自由です。'},
        {target:'#inspector-panel',place:'left',inspectorTab:'grade',title:'自動補正・トリミング・フィルム枠',body:'「✦ 自動」解析、15 項目の補正、比率トリミング・回転、8 種の 35mm/120/EXIF フレームと一括書き出しに対応。'},
        {target:'#inspector-panel',place:'left',inspectorTab:'convert',title:'核となる機能：CUBE ↔ XMP 相互変換',body:'「形式変換」タブから .CUBE 3D LUT を Lightroom / Camera Raw 用の .XMP プロファイルへ変換（逆変換も対応）。グリッド精度やグループ名も指定できます。'}
      ],
      filmNotes:['やわらかなポートレート','落ち着いたドキュメンタリー','ヴィンテージネガ','奥行きのあるモノクロ','自然な標準色','鮮やかな風景']
    },
    ko: {
      local:'로컬 처리',settings:'설정',preferences:'환경설정',settingsTitle:'작업 공간 설정',language:'표시 언어',languageHelp:'인터페이스 언어 선택',appearance:'테마',appearanceHelp:'라이트 또는 다크룸 모드',light:'라이트',dark:'다크',motion:'모션 효과',motionHelp:'전환 및 호버 애니메이션',cursorStyle:'마우스 커서',cursorStyleHelp:'앱 창 내부에만 적용',cursorMacos:'macOS',cursorSystem:'시스템 기본',on:'켜기',off:'끄기',libraryLocation:'LUT 폴더 위치',libraryLocationHelp:'가져온 파일 보기',replayTour:'사용 가이드',replayTourHelp:'4단계 빠른 안내 다시 보기',settingsFoot:'설정은 이 기기에 저장됩니다.',minimize:'최소화',maximize:'최대화',close:'닫기',
      switchDark:'다크룸 모드로 전환',switchLight:'라이트 모드로 전환',
      welcomeTitle:'언어 선택',welcomeSub:'우측 상단 「설정」에서 언제든 변경할 수 있습니다.',welcomeSkip:'바로 시작',welcomeStart:'4단계 가이드 시작',
      workspace:'작업 공간',studio:'스튜디오',photoLib:'사진 라이브러리',library:'LUT 라이브러리',history:'내보내기 기록',recent:'최근 사용',quickGuide:'사용 가이드',localPrivacy:'사진과 파일은 이 기기에서만 처리됩니다',shortcutHint:'Space 원본 · Ctrl+Z 취소',
      noPhotoLoaded:'가져온 사진 없음',emptyCanvasTitle:'시작할 작업을 선택하세요',emptyCanvasSub:'.CUBE, .XMP 또는 사진을 여기에 바로 놓아도 됩니다',emptyLutCardTitle:'LUT 변환',emptyLutCardDesc:'.CUBE / .XMP 양방향 변환',emptyPhotoCardTitle:'사진 보정',emptyPhotoCardDesc:'LUT 적용·색보정·필름 프레임',emptyBatchConvert:'여러 LUT 일괄 변환',importPhotos:'사진 가져오기',importFolder:'사진 폴더 가져오기',
      photoLibTitle:'사진 라이브러리',photoLibDesc:'가져온 사진을 한눈에 관리하고 선택 항목에 보정·프레임 일괄 적용 및 내보내기를 실행할 수 있습니다.',selectAll:'전체 선택',unselectAll:'선택 해제',selectedOf:'{sel} / {total}장 선택됨',allCount:'총 {total}장',applyCurrentRecipe:'현재 보정 일괄 적용',exportSelected:'선택 내보내기 ({count})',exportAllPhotos:'전체 내보내기 ({count})',removeSelected:'제거',noPhotosYet:'사진 라이브러리가 비어 있습니다',noPhotosYetHelp:'우측 상단의 「사진 가져오기」 또는 「폴더 가져오기」로 시작하세요.',batchAppliedToast:'{count}장에 현재 보정과 프레임을 적용했습니다',photosRemovedToast:'사진 {count}장을 제거했습니다',
      batchCount:'{count}장',original:'원본',compareEmptyHint:'아래 프리셋을 선택하거나 오른쪽 슬라이더를 조절해 비교하세요',compareEmptyFoot:'스타일 미적용',appliedFallback:'보정',filmInspiration:'LUT 프리셋',viewLibrary:'전체 라이브러리',
      modeSplit:'비교',modeFinal:'결과',holdPeek:'눌러서 원본 보기',
      tabGrade:'색보정',tabConvert:'형식 변환',noLookSelected:'LUT 없음 (파라미터 보정)',autoGrade:'자동',undo:'취소',redo:'다시 실행',copyRecipe:'복사',pasteRecipe:'붙여넣기',resetGrade:'초기화',
      redoneToast:'보정을 다시 실행했습니다',hslTitle:'HSL 부분 색상',hslHue:'색조',hslSat:'채도',hslLum:'휘도',
      copyImageClip:'클립보드에 사진 복사',copiedClipToast:'보정된 사진을 복사했습니다 (Ctrl+V로 붙여넣기)',
      bakeRecipeTitle:'현재 보정을 새 LUT로 굽기',bakeToXmp:'.XMP 내보내기',bakeToCube:'.CUBE 내보내기',bakedLutToast:'새 LUT를 생성했습니다: {name} · {size}³',
      shortcutsTitle:'단축키',scPeek:'원본 보기',scFocus:'집중 캔버스',scSidebar:'사이드바',scDock:'프리셋 바',toggleDockTip:'LUT 프리셋 바 접기/펼치기 (Ctrl+J)',expandDockTip:'전체 펼치기 / 한 줄',toggleSidebar:'사이드바 접기/펼치기 (Ctrl+B)',scZoom:'확대 초기화',scSwitch:'사진 전환',scUndoRedo:'취소/재실행',scCopyPaste:'레시피 복사',scCopyImg:'사진 복사',scExport:'내보내기',
      catAll:'전체',groupLight:'빛',groupColor:'색상',groupFilm:'질감',groupFrame:'프레임',
      paramStrength:'LUT 강도',paramExposure:'노출',paramContrast:'대비',paramHighlights:'하이라이트',paramShadows:'그림자',paramWhites:'화이트',paramBlacks:'블랙',paramTemp:'색온도',paramTint:'색조',paramVibrance:'생동감',paramSaturation:'채도',paramSharpen:'선명하게',paramFade:'페이드',paramVignette:'비네팅',paramGrain:'그레인',
      paramBorder:'필름 · EXIF 프레임',borderNone:'없음',borderClassic:'여백',borderPolaroid:'폴라로이드',borderExifLight:'EXIF 화이트',borderExifDark:'다크룸',borderFilm35:'35mm 필름',borderFilm120:'120 중형',borderBlur:'블러 글래스',
      groupCrop:'자르기 및 반전',aspectFree:'원본 비율',aspectCustom:'자유',aspectXpan:'65:24 와이드',groupTransform:'기울기 · 변형',paramStraighten:'수평 보정',paramPerspV:'수직 원근',paramPerspH:'수평 원근',paramStretch:'비율 늘이기',cropModeBtn:'자르기',cropReset:'초기화',cropDone:'완료',dropTitle:'사진 또는 LUT 파일을 놓아 가져오기',dropSub:'여러 사진, 폴더 및 .CUBE / .XMP 파일 지원',histogramEmpty:'사진 가져오기 후 히스토그램 표시',recentEmpty:'내보내기 후 자동 기록',droppedToast:'드롭 가져오기: {summary}',
      noLutPill:'LUT 없음',myRecipes:'내 레시피',saveRecipeBtn:'＋ 저장',recipeNamePlaceholder:'레시피 이름 (예: 야경 필름)',recipeSavedToast:'레시피 "{name}"을(를) 저장했습니다',recipeAppliedToast:'레시피 "{name}"을(를) 적용했습니다',recipeDeletedToast:'레시피를 삭제했습니다',
      splitToning:'분할 톤',paramSplitHiHue:'하이라이트 색조',paramSplitHiSat:'하이라이트 채도',paramSplitShHue:'그림자 색조',paramSplitShSat:'그림자 채도',paramHalation:'할레이션 글로우',paramAberration:'색수차',
      borderGallery:'갤러리',borderCinema:'시네마',borderDate:'날짜 스탬프',frameFontScale:'글자 크기',accentDotLabel:'포인트',toggleLens:'렌즈',toggleShadow:'그림자',
      batchConvertLuts:'여러 CUBE / XMP 일괄 변환…',batchConvertToast:'LUT {count}개를 일괄 변환했습니다',
      prefExportFmt:'기본 출력 형식',prefExportFmtHelp:'단일 및 일괄 기본값',prefQuality:'JPG 화질',prefMaxEdge:'출력 크기',prefMaxEdgeHelp:'긴 변 제한',edgeOriginal:'원본',prefKeepExif:'EXIF 유지',prefKeepExifHelp:'끄면 개인정보 보호',keepOn:'유지',stripExif:'제거',prefSuffix:'파일명 접미사',prefSuffixHelp:'저장 이름 규칙',suffixLut:'_LUT명',suffixNone:'없음',prefSignature:'기본 사진가 서명',prefSignatureHelp:'프레임 문구 비울 때 자동 입력',prefSignaturePlaceholder:'예: Shot by Photographer',resetLayout:'작업 공간 레이아웃 초기화',resetLayoutHelp:'독 높이, 패널 너비 및 배경색 복원',layoutResetToast:'레이아웃을 초기화했습니다',
      prefAutoUpdate:'업데이트 자동 확인',prefAutoUpdateHelp:'시작 시 조용히 확인',checkUpdates:'업데이트 확인',currentVersionFmt:'현재 버전 v{ver}',checkingUpdates:'업데이트 확인 중…',upToDateToast:'최신 버전입니다 (v{ver})',updateAvailableTitle:'새 버전이 있습니다',updateAvailableToast:'새 버전 v{ver} 사용 가능',updateViewAction:'보기',noticeViewAction:'자세히 보기',updateIgnore:'이 버전 건너뛰기',updateLater:'나중에',updateDownload:'다운로드',updateDownloading:'다운로드 중…',updateDownloadReady:'다운로드 완료',updateDownloadFailed:'다운로드 실패. 다시 시도해 주세요',updateCancel:'다운로드 취소',openFolderAction:'폴더 열기',updateIgnoredToast:'v{ver} 버전을 건너뛰었습니다',updateFailedToast:'업데이트 확인에 실패했습니다',
      frameThickness:'테두리 두께',frameRoundness:'모서리 둥글기',frameBgLabel:'배경색',autoShort:'자',toggleCamera:'기종',toggleExif:'노출 정보',toggleDate:'날짜',customCameraLabel:'카메라 기종 (비우면 EXIF 자동)',customSpecsLabel:'노출 정보 (초점 / 조리개 / 셔터 / ISO)',customCaptionLabel:'필름 문구 / 서명',autoExifChip:'자동EXIF',
      autoTagMap:{brighten:'노출 밝히기',darken:'과노출 억제',highlights:'하이라이트 복원',shadows:'그림자 복원',contrast:'대비 보정',wb_warm:'따뜻한 색온도 보정',wb_cool:'시원한 색온도 보정',vibrance:'생동감 강화',tame_sat:'채도 안정화',balanced:'균형 잡힌 사진 미세 보정'},
      autoDoneToast:'자동 분석 완료: {summary}',
      copiedToast:'현재 LUT와 보정 레시피를 복사했습니다',pastedToast:'보정 레시피를 붙여넣었습니다',undoneToast:'직전 보정을 취소했습니다',
      photoFormat:'출력 형식',syncAll:'전체 {count}장에 설정 동기화',syncedToast:'현재 LUT·보정·프레임을 전체 {count}장에 적용했습니다',exportPhoto:'사진 내보내기',exportBatch:'전체 {count}장 일괄 내보내기',exportCurrentOnly:'현재 사진 1장만 내보내기',
      photoExportedToast:'{name} 내보냄',batchExportedToast:'사진 {count}장을 일괄 내보냈습니다',photosAddedToast:'사진 {count}장을 가져왔습니다',photosBatchAddedToast:'사진 {count}장을 가져왔습니다. 사진을 클릭해 보정하세요',resetGradeToast:'보정값을 초기화했습니다',
      editDock:'편집',done:'완료',resetDefault:'초기화',dockEditTip:'드래그로 순서 변경, × 로 제거',addLook:'추가',addToDockTitle:'스튜디오 빠른 바에 추가',importNewLut:'새 LUT 가져오기…',allPinned:'라이브러리의 모든 LUT가 이미 고정되어 있습니다.',dockFull:'최대 24개까지 고정할 수 있습니다.',pinToast:'스튜디오에 고정했습니다',unpinToast:'고정을 해제했습니다',pinsResetToast:'기본 필름 프리셋으로 복원했습니다',dockTabPinned:'고정',dockNoImported:'가져온 LUT가 아직 없습니다',dockQuickImport:'가져오기',
      libraryTitle:'LUT 라이브러리',libraryDescription:'썸네일을 클릭해 바로 미리 보고, 이름/메모 편집이나 스튜디오 고정이 가능합니다.',importLut:'LUT 가져오기',searchPlaceholder:'이름, 메모 또는 형식 검색…',all:'전체',pinned:'고정',builtIn:'기본',imported:'가져온 항목',
      pinAction:'스튜디오에 고정',unpinAction:'고정 해제',editAction:'이름 및 메모 편집',removeAction:'라이브러리에서 삭제',
      editLutTitle:'LUT 정보 편집',lutName:'표시 이름',lutNote:'메모',lutNotePlaceholder:'예: 스냅 웜그린, 부드러운 인물…',cancel:'취소',save:'저장',savedLutToast:'변경 사항을 저장했습니다',
      historyTitle:'내보내기 기록',historyDescription:'이번 실행에서 내보낸 사진과 LUT 목록입니다.',currentLut:'현재 LUT',conversion:'변환',sourceFormat:'원본 형식',targetFormat:'출력 형식',outputGrid:'출력 그리드',xmpGroup:'XMP 그룹',description:'설명',optional:'선택',descriptionPlaceholder:'이 룩의 용도를 메모하세요…',
      originalPreview:'원본 / 미리보기',originalApplied:'원본 → {name}',emptyLut:'선택된 LUT 없음',emptyLutHelp:'아래 프리셋을 선택하거나 파일을 가져오세요.',grid:'{size}³ 그리드',samples:'{count} 샘플',export:'{format} 내보내기',exportDisabled:'LUT를 선택해 주세요',sizeEmpty:'LUT 선택 후 설정 가능',sizeXmp:'최대 32³',sizeCube:'16–65³ 출력',noteXmp:'XMP는 최대 32³까지 지원하며 초과 시 자동 리샘플링됩니다.',noteCube:'CUBE 출력은 최대 65³ 그리드까지 지원합니다.',previewAlt:'{name} 미리보기',builtinTag:'기본',importedTag:'가져옴',noLut:'LUT를 찾을 수 없음',noLutHelp:'다른 검색어를 입력하거나 CUBE / XMP 파일을 가져오세요.',openFolder:'폴더 열기 ↗',noHistory:'내보내기 기록이 없습니다',noHistoryHelp:'사진을 내보내거나 LUT를 변환하면 여기에 표시됩니다.',connecting:'로컬 서비스 연결 중…',operationFailed:'로컬 작업에 실패했습니다',importedToast:'LUT {count}개를 가져왔습니다.',exportToast:'{name} 내보냄 · {size}³',removedToast:'라이브러리에서 삭제했습니다.',settingsSaved:'설정이 저장되었습니다.',
      compareAria:'원본과 보정 결과 비교',
      tourSkip:'건너뛰기',tourPrev:'이전',tourNext:'다음',tourDone:'시작하기',
      tourSteps:[
        {target:'#compare-viewport',place:'bottom',title:'첫 번째 사진 가져오기 또는 드롭',body:'「사진 가져오기」를 누르거나 사진·폴더·LUT 파일을 창에 바로 끌어다 놓으면 실시간 LUT 색감과 EXIF를 바로 확인할 수 있습니다.'},
        {target:'#film-strip',place:'top',title:'많은 LUT도 편리하게 탐색',body:'고정 / 전체 / 가져온 항목을 전환하고 마우스 휠로 가로 스크롤하세요. 「편집」에서 드래그로 순서를 바꿀 수 있습니다.'},
        {target:'#inspector-panel',place:'left',inspectorTab:'grade',title:'자동 보정 · 자르기 · 필름 프레임',body:'「✦ 자동」 톤 보정, 15가지 파라미터, 비율 자르기·회전, 8가지 35mm/120/EXIF 프레임과 일괄 내보내기를 지원합니다.'},
        {target:'#inspector-panel',place:'left',inspectorTab:'convert',title:'핵심 기능: CUBE ↔ XMP 양방향 변환',body:'「형식 변환」 탭에서 .CUBE 3D LUT를 Lightroom / Camera Raw용 .XMP 프로필로 변환하거나 .XMP를 .CUBE로 되돌릴 수 있으며 그리드 크기와 그룹도 지정할 수 있습니다.'}
      ],
      filmNotes:['부드러운 인물','절제된 다큐멘터리','빈티지 네거티브','깊이 있는 흑백','자연스러운 표준','선명한 풍경']
    }
  };

  const language = () => (state?.settings?.language && messages[state.settings.language]) ? state.settings.language : 'zh';
  const tr = (key, values = {}) => String(messages[language()][key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
  const tourSteps = () => messages[language()].tourSteps;

  function noteFor(item) {
    if (item.customNote) return item.note || '';
    if (!item.builtin) return item.note || item.filename;
    const builtins = ['builtin:Fuji_Astia_Soft.cube','builtin:Fuji_Classic_Chrome.cube','builtin:Fuji_Classic_Negative_NC.cube','builtin:Fuji_Monochrome.cube','builtin:Fuji_Provia_Standard.cube','builtin:Fuji_Velvia_Vivid.cube'];
    const index = builtins.indexOf(item.id);
    return index >= 0 ? messages[language()].filmNotes[index] : (item.note || '');
  }

  function hasPhoto() {
    return Boolean(state?.photos?.length && state?.activePhotoId && state?.original);
  }

  function activePhotoObj() {
    return (state?.photos || []).find(p => p.id === state?.activePhotoId) || null;
  }

  function hasAdjustments(params) {
    if ((params.border || 'none') !== 'none') return true;
    if ((params.cropAspect || 'free') !== 'free') return true;
    if ((params.rotate || 0) !== 0 || params.flipH || params.flipV) return true;
    if ((params.cropX || 0) > 1e-4 || (params.cropY || 0) > 1e-4 || Math.abs((params.cropW ?? 1) - 1) > 1e-4 || Math.abs((params.cropH ?? 1) - 1) > 1e-4) return true;
    const skip = new Set(['strength','borderScale','borderRadius','frameFontScale','splitHiHue','splitShHue','cropX','cropY','cropW','cropH']);
    return NUMERIC_PARAMS.some(k => !skip.has(k)
      && Math.abs((params[k] || 0) - DEFAULT_PARAMS[k]) > 1e-4);
  }

  function syncHistoryButtons() {
    $('undo-grade').disabled = undoStack.length === 0;
    if ($('redo-grade')) $('redo-grade').disabled = redoStack.length === 0;
  }

  function pushUndo() {
    undoStack.push({lutId: state?.selected || null, params: {...currentParams}});
    if (undoStack.length > 35) undoStack.shift();
    redoStack.length = 0;
    syncHistoryButtons();
  }

  function saveActiveRecipe() {
    if (!state?.activePhotoId) return;
    photoRecipes.set(state.activePhotoId, {
      lutId: state.selected,
      params: {...currentParams}
    });
  }

  function formatParamValue(key, rawInt) {
    if (key === 'strength' || key === 'borderScale' || key === 'borderRadius' || key === 'frameFontScale') return `${rawInt}%`;
    if (key === 'splitHiHue' || key === 'splitShHue') return `${Math.round(rawInt)}°`;
    if (key === 'straighten') {
      const deg = rawInt / 10;
      return `${deg > 0 ? '+' : ''}${deg.toFixed(1)}°`;
    }
    if (key === 'exposure') {
      const ev = rawInt / 100;
      return `${ev > 0 ? '+' : ''}${ev.toFixed(2)}`;
    }
    return rawInt > 0 ? `+${rawInt}` : String(rawInt);
  }

  function updateSliderVisual(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const val = Number(input.value);
    const def = Number(input.dataset.default || 0);
    const pct = ((val - min) / (max - min)) * 100;
    const bipolar = input.dataset.bipolar === '1';
    const start = bipolar ? Math.min(50, pct) : 0;
    const end = bipolar ? Math.max(50, pct) : pct;
    input.style.setProperty('--fill-start', `${start}%`);
    input.style.setProperty('--fill-end', `${end}%`);
    const row = input.closest('.slider-row');
    if (row) row.classList.toggle('is-modified', val !== def);
  }

  let lastSprocketCount = -1;
  function renderFilmSprockets() {
    const border = currentParams.border || 'none';
    if (border !== 'film35') return;
    const w = $('compare').offsetWidth || 420;
    const count = Math.max(6, Math.min(26, Math.round(w / 22)));
    if (count === lastSprocketCount) return;
    lastSprocketCount = count;
    const html = '<span class="film-sprocket-hole"></span>'.repeat(count);
    $('film-sprockets-top').innerHTML = html;
    $('film-sprockets-bot').innerHTML = html;
  }

  function updateFrameOverlay() {
    const border = currentParams.border || 'none';
    const frame = $('compare-frame');
    frame.dataset.border = border;
    const scale = currentParams.borderScale ?? 1;
    const fscale = currentParams.frameFontScale ?? 1;
    const radiusPx = Math.round((currentParams.borderRadius || 0) * 18);
    frame.style.setProperty('--f-scale', String(scale));
    frame.style.setProperty('--f-font', String(fscale));
    frame.style.setProperty('--f-radius', `${radiusPx}px`);
    frame.classList.toggle('has-photo-shadow', Boolean(currentParams.frameShadow));
    const dotHex = ACCENT_DOT_HEX[currentParams.accentDot || 'red'];
    frame.classList.toggle('no-dot', !dotHex);
    if (dotHex) frame.style.setProperty('--f-dot', dotHex);

    const bgChoice = currentParams.frameBg || 'auto';
    let bgHex = '#faf9f5';
    let isDark = false;
    if (bgChoice !== 'auto' && FRAME_BG_MAP[bgChoice]) {
      bgHex = FRAME_BG_MAP[bgChoice].bg;
      isDark = FRAME_BG_MAP[bgChoice].dark;
    } else if (border === 'exif_dark') {
      bgHex = '#161615'; isDark = true;
    } else if (border === 'film35' || border === 'film120' || border === 'cinema') {
      bgHex = '#0d0c0b'; isDark = true;
    }
    frame.style.setProperty('--f-bg', bgHex);
    frame.style.setProperty('--f-ink', isDark ? '#f2f2ee' : '#1c1c1b');
    frame.style.setProperty('--f-muted', isDark ? '#989892' : '#82827c');

    const photo = activePhotoObj();
    const exif = photo?.exif || {};
    const lutName = state?.document?.displayName || '';
    const defaultSig = state?.preferences?.defaultSignature || '';
    const autoCamera = exif.camera || exif.lens || 'DIGITAL CAMERA';
    const autoSpecs = exif.specs || (photo ? `${photo.width} × ${photo.height}` : '');
    const now = new Date();
    const today = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    const autoDate = exif.date || today;

    const camera = currentParams.showCamera ? (currentParams.customCamera || autoCamera) : '';
    const lensShow = (currentParams.showLens && exif.lens && exif.lens.toLowerCase() !== camera.toLowerCase()) ? exif.lens : '';
    const specs = currentParams.showExif ? (currentParams.customSpecs || autoSpecs) : '';
    const caption = currentParams.customCaption || defaultSig || lutName;
    const dateText = currentParams.showDate ? autoDate : '';

    // Update custom input placeholders so user immediately sees real extracted EXIF!
    $('fc-input-camera').placeholder = exif.camera || exif.lens || 'FUJIFILM X-T5';
    $('fc-input-specs').placeholder = autoSpecs || '35mm  f/2.0  1/250s  ISO 400';
    $('fc-input-caption').placeholder = defaultSig || lutName || 'KODAK PORTRA 400';
    document.querySelectorAll('[data-camera-presets] button').forEach(btn => {
      const targetCam = btn.dataset.cam || '';
      btn.classList.toggle('active', (currentParams.customCamera || '') === targetCam);
    });

    if (border === 'polaroid') {
      $('fc-camera').textContent = caption || camera;
      const subParts = [camera && camera !== caption ? camera : '', lensShow, specs, dateText].filter(Boolean);
      $('fc-sub').textContent = subParts.join('  ·  ');
    } else if (border === 'gallery_mat') {
      $('fc-camera').textContent = camera || caption;
      $('fc-sub').textContent = [lensShow, specs, dateText].filter(Boolean).join('  ·  ');
    } else if (border === 'cinema') {
      $('fc-camera').textContent = currentParams.customCaption || [camera, specs].filter(Boolean).join('  ·  ') || caption;
      $('fc-sub').textContent = '';
    } else if (border === 'blur_glass') {
      $('fc-camera').textContent = camera || caption;
      $('fc-sub').textContent = [lensShow, specs, dateText].filter(Boolean).join('  ·  ');
    } else {
      $('fc-camera').textContent = camera || caption;
      const leftSubs = [lensShow, (camera && caption && caption !== camera) ? caption : ''].filter(Boolean);
      $('fc-sub').textContent = leftSubs.join('  ·  ');
      $('fc-specs').textContent = specs;
      $('fc-date').textContent = dateText;
    }

    // 90s quartz analog date stamp text
    const dsEl = $('frame-date-stamp');
    if (dsEl) {
      let stamp = currentParams.customCaption || '';
      if (!stamp) {
        const dp = (dateText || today).split('.');
        stamp = dp.length === 3 ? `'${dp[0].slice(-2)}  ${dp[1]}  ${dp[2]}` : (dateText || today);
      }
      dsEl.textContent = stamp;
    }

    const filmTag = (caption || 'COLOR STUDIO').toUpperCase();
    if (border === 'film120') {
      $('film-mark-tl').textContent = `120  ·  ${filmTag}`;
      $('film-mark-tc').textContent = '';
      $('film-mark-tr').textContent = '6×7  ·  08';
    } else {
      $('film-mark-tl').textContent = `FILM 400  ·  ${filmTag}`;
      $('film-mark-tc').textContent = '24';
      $('film-mark-tr').textContent = '▶ 24A';
    }
    $('film-mark-bl').textContent = [camera, specs].filter(Boolean).join('  ·  ').toUpperCase();
    $('film-mark-br').textContent = dateText;

    if (border === 'blur_glass' && state?.original) {
      $('frame-blur-bg').style.backgroundImage = `url("${state.original}")`;
    }

    $('frame-customizer').hidden = border === 'none';
    renderFilmSprockets();
  }

  function syncHslSliders() {
    document.querySelectorAll('[data-hsl-band] button').forEach(btn => {
      const b = btn.dataset.band;
      btn.classList.toggle('active', b === hslActiveBand);
      const edited = ['H', 'S', 'L'].some(ch => Math.abs(currentParams[`hsl${b}${ch}`] || 0) > 1e-4);
      btn.classList.toggle('has-edit', edited);
    });
    ['H', 'S', 'L'].forEach(ch => {
      const key = `hsl${hslActiveBand}${ch}`;
      const input = document.querySelector(`input[data-hsl-ch="${ch}"]`);
      if (!input) return;
      const intVal = Math.round((currentParams[key] || 0) * 100);
      input.value = String(intVal);
      const out = $(`val-hsl-${ch.toLowerCase()}`);
      if (out) out.textContent = intVal > 0 ? `+${intVal}` : String(intVal);
      updateSliderVisual(input);
    });
  }

  function syncSlidersFromParams() {
    document.querySelectorAll('input[data-param]').forEach(input => {
      const key = input.dataset.param;
      const mult = Number(input.dataset.scale || 100);
      const intVal = Math.round((currentParams[key] ?? DEFAULT_PARAMS[key]) * mult);
      input.value = String(intVal);
      const out = $(`val-${key}`);
      if (out) out.textContent = formatParamValue(key, intVal);
      updateSliderVisual(input);
    });
    syncHslSliders();
    const strengthRow = document.querySelector('[data-slider="strength"]');
    if (strengthRow) strengthRow.classList.toggle('is-muted', !state?.document);
    $('clear-lut-btn').classList.toggle('active', !state?.selected);
    $('flip-h').classList.toggle('active', Boolean(currentParams.flipH));
    $('flip-v').classList.toggle('active', Boolean(currentParams.flipV));
    if ($('crop-box-toggle')) $('crop-box-toggle').classList.toggle('active', Boolean(cropEditMode));
    const border = currentParams.border || 'none';
    document.querySelectorAll('[data-crop-aspect] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.aspect === (currentParams.cropAspect || 'free'));
    });
    document.querySelectorAll('[data-border-style] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.border === border);
    });
    document.querySelectorAll('[data-frame-bg] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.bg === (currentParams.frameBg || 'auto'));
    });
    document.querySelectorAll('[data-accent-dot] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.dot === (currentParams.accentDot || 'red'));
    });
    document.querySelectorAll('[data-frame-toggle]').forEach(btn => {
      btn.classList.toggle('active', Boolean(currentParams[btn.dataset.frameToggle]));
    });
    if (document.activeElement !== $('fc-input-camera')) $('fc-input-camera').value = currentParams.customCamera || '';
    if (document.activeElement !== $('fc-input-specs')) $('fc-input-specs').value = currentParams.customSpecs || '';
    if (document.activeElement !== $('fc-input-caption')) $('fc-input-caption').value = currentParams.customCaption || '';

    applyPhotoGeometry();
    updateFrameOverlay();
    requestAnimationFrame(() => { fitCompareStage(); renderFilmSprockets(); });
    if (useGpu) gpuGrader.setParams(currentParams);
  }

  /* Spring-gliding segmented pill engine */
  const gliderHosts = [];
  const gliderRO = typeof ResizeObserver === 'function'
    ? new ResizeObserver(entries => entries.forEach(e => syncGlider(e.target, true)))
    : null;
  function syncGlider(host, instant = false) {
    if (!host) return;
    const glider = host.querySelector(':scope > .seg-glider');
    const active = host.querySelector(':scope > button.active');
    if (!glider || !active || active.offsetWidth === 0) {
      if (glider) glider.style.opacity = '0';
      return;
    }
    if (instant) glider.style.transition = 'none';
    glider.style.opacity = '1';
    glider.style.width = `${active.offsetWidth}px`;
    glider.style.height = `${active.offsetHeight}px`;
    glider.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
    if (instant) {
      void glider.offsetWidth;
      glider.style.transition = '';
    }
  }
  function syncAllGliders(instant = false) {
    gliderHosts.forEach(h => syncGlider(h, instant));
  }
  function initGliders() {
    document.querySelectorAll('.inspector-tabs, [data-preview-mode], [data-dock-tab], [data-photo-fmt], [data-grade-cat], .segmented').forEach(host => {
      if (host.classList.contains('has-glider')) return;
      host.classList.add('has-glider');
      const glider = document.createElement('span');
      glider.className = 'seg-glider';
      glider.setAttribute('aria-hidden', 'true');
      host.prepend(glider);
      gliderHosts.push(host);
      if (gliderRO) gliderRO.observe(host);
    });
    requestAnimationFrame(() => syncAllGliders(true));
  }

  /* GSAP + Lenis offline motion helpers */
  const motionOn = () => Boolean(window.gsap)
    && document.documentElement.dataset.motion !== 'off'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function gsapPopIn(el, fromVars = {}) {
    if (!el || !motionOn()) return;
    window.gsap.killTweensOf(el);
    window.gsap.fromTo(
      el,
      {opacity: 0, y: 8, scale: 0.97, ...fromVars},
      {opacity: 1, y: 0, scale: 1, duration: 0.26, ease: 'back.out(1.25)', clearProps: 'transform,opacity', overwrite: 'auto'}
    );
  }

  function gsapStaggerCards(container, selector) {
    if (!container || !motionOn()) return;
    const cards = [...container.querySelectorAll(selector)].slice(0, 24);
    if (!cards.length) return;
    window.gsap.killTweensOf(cards);
    window.gsap.fromTo(
      cards,
      {opacity: 0, y: 12, scale: 0.985},
      {opacity: 1, y: 0, scale: 1, duration: 0.28, stagger: 0.022, ease: 'power3.out', clearProps: 'transform,opacity', overwrite: 'auto'}
    );
  }

  function applyGradeCategory(cat) {
    gradeCat = cat;
    document.querySelectorAll('[data-grade-cat] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.cat === cat);
    });
    const visibleGroups = [];
    document.querySelectorAll('.grade-group').forEach(group => {
      const g = group.dataset.group;
      const hide = cat !== 'all' && g !== 'lut' && g !== cat;
      group.hidden = hide;
      if (!hide && g !== 'lut') visibleGroups.push(group);
    });
    syncGlider(document.querySelector('[data-grade-cat]'));
    if (visibleGroups.length && motionOn()) {
      window.gsap.killTweensOf(visibleGroups);
      window.gsap.fromTo(
        visibleGroups,
        {opacity: 0, y: 6},
        {opacity: 1, y: 0, duration: 0.22, stagger: 0.028, ease: 'power2.out', clearProps: 'transform,opacity', overwrite: 'auto'}
      );
    }
    if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
  }

  function setPreviewMode(mode) {
    previewMode = mode;
    document.querySelectorAll('[data-preview-mode] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    syncGlider(document.querySelector('[data-preview-mode]'));
    updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
  }

  let panRafId = 0;
  function applyZoomTransform(smooth = false) {
    const pan = $('compare-pan');
    const vp = $('compare-viewport');
    zoom = Math.max(0.5, Math.min(4, zoom));
    if (Math.abs(zoom - 1) < 0.02) zoom = 1;
    if (zoom <= 1.01) {
      panX = 0; panY = 0;
    } else if (vp) {
      const maxX = (vp.clientWidth * (zoom - 1)) / 2;
      const maxY = (vp.clientHeight * (zoom - 1)) / 2;
      panX = Math.max(-maxX, Math.min(maxX, panX));
      panY = Math.max(-maxY, Math.min(maxY, panY));
    }
    const reduced = document.documentElement.dataset.motion === 'off';
    pan.classList.toggle('is-smooth-zoom', Boolean(smooth && !reduced));
    pan.style.setProperty('--inv-zoom', String(1 / zoom));
    pan.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})`;
    vp.classList.toggle('is-zoomed', zoom > 1.01);
    $('zoom-toggle').textContent = `${Math.round(zoom * 100)}%`;
    $('zoom-toggle').classList.toggle('active', Math.abs(zoom - 1) > 0.02);
  }

  function resetZoom(smooth = false) { zoom = 1; panX = 0; panY = 0; applyZoomTransform(smooth); }

  function applySettings() {
    const settings = state?.settings || {language:'zh', theme:'light', motion:true};
    const lang = language();
    document.documentElement.lang = langTags[lang] || 'zh-CN';
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.motion = settings.motion ? 'on' : 'off';
    try {
      localStorage.setItem('studio_theme_hint', settings.theme);
      localStorage.setItem('studio_motion_hint', settings.motion ? 'on' : 'off');
    } catch (_) {}
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = tr(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = tr(el.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', tr(el.dataset.i18nAria)); });
    $('dock-edit-toggle').textContent = dockEditing ? tr('done') : tr('editDock');
    $('local-chip').title = tr('localPrivacy');
    const themeLabel = settings.theme === 'dark' ? tr('switchLight') : tr('switchDark');
    $('theme-toggle').setAttribute('aria-label', themeLabel);
    $('theme-toggle').title = themeLabel;
    $('settings-toggle').setAttribute('aria-label', tr('settings'));
    $('settings-toggle').dataset.tip = tr('settings');
    $('settings-toggle').removeAttribute('title');
    if ($('dock-collapse-toggle')) {
      $('dock-collapse-toggle').dataset.tip = tr('toggleDockTip');
      $('dock-collapse-toggle').removeAttribute('title');
    }
    if ($('dock-expand-toggle')) {
      $('dock-expand-toggle').dataset.tip = tr('expandDockTip');
      $('dock-expand-toggle').removeAttribute('title');
    }
    if ($('sidebar-toggle')) {
      $('sidebar-toggle').setAttribute('aria-label', tr('toggleSidebar'));
      $('sidebar-toggle').dataset.tip = tr('toggleSidebar');
      $('sidebar-toggle').removeAttribute('title');
    }
    const navTipMap = {studio: tr('studio'), photos: tr('photoLib'), library: tr('library'), history: tr('history')};
    document.querySelectorAll('.sidebar .nav-item').forEach(btn => {
      const label = navTipMap[btn.dataset.view];
      if (label) btn.dataset.tip = label;
    });
    if ($('start-tour')) $('start-tour').dataset.tip = tr('quickGuide');
    $('settings-panel').setAttribute('aria-label', tr('settings'));
    $('settings-close').setAttribute('aria-label', tr('close'));
    $('compare').setAttribute('aria-label', tr('compareAria'));
    document.querySelectorAll('.setting-options[data-setting]').forEach(group => group.querySelectorAll('button').forEach(button => {
      const selected = String(settings[group.dataset.setting]) === button.dataset.value;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    }));
    document.querySelectorAll('[data-welcome-lang] button').forEach(button => {
      const selected = lang === button.dataset.lang;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    updatePhotoBatchActions();
    syncStageBgWithTheme();
    if (useGpu && hasPhoto()) {
      if ($('histogram-empty-label')) $('histogram-empty-label').hidden = true;
      gpuGrader.drawHistogram();
    } else drawEmptyHistogram();
    if (tourIndex >= 0) renderTourStep();
    syncLenisMotionState();
    requestAnimationFrame(() => syncAllGliders(true));
  }

  function setInspectorTab(tab) {
    inspectorTab = tab;
    document.querySelectorAll('.inspector-tab').forEach(btn => {
      const active = btn.dataset.inspector === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('panel-grade').hidden = tab !== 'grade';
    $('panel-grade').classList.toggle('active', tab === 'grade');
    $('panel-convert').hidden = tab !== 'convert';
    $('panel-convert').classList.toggle('active', tab === 'convert');
    syncGlider(document.querySelector('.inspector-tabs'));
    if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
    const targetPane = tab === 'grade' ? $('panel-grade') : $('panel-convert');
    if (targetPane && motionOn()) {
      window.gsap.killTweensOf(targetPane);
      window.gsap.fromTo(
        targetPane,
        {opacity: 0, y: 8},
        {opacity: 1, y: 0, duration: 0.24, ease: 'power3.out', clearProps: 'transform,opacity', overwrite: 'auto'}
      );
    }
    if (tab === 'grade') requestAnimationFrame(() => syncAllGliders(true));
  }

  function setSettingsOpen(open) {
    const panel = $('settings-panel');
    panel.hidden = !open;
    $('settings-toggle').setAttribute('aria-expanded', String(open));
    $('settings-toggle').classList.toggle('active', open);
    if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
    if (open) gsapPopIn(panel, {y: 8, scale: 0.965});
  }

  let toastActionHandler = null;
  function toast(message, error = false, action = null) {
    const el = $('toast');
    const msgEl = $('toast-msg');
    const actEl = $('toast-action');
    if (msgEl) msgEl.textContent = message;
    else el.textContent = message;
    el.classList.toggle('error', error);
    if (actEl) {
      if (action && action.label && typeof action.onClick === 'function') {
        actEl.textContent = action.label;
        actEl.hidden = false;
        toastActionHandler = action.onClick;
        el.classList.add('has-action');
      } else {
        actEl.hidden = true;
        toastActionHandler = null;
        el.classList.remove('has-action');
      }
    }
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('visible', 'has-action');
      toastActionHandler = null;
    }, action ? 4400 : 2800);
  }
  $('toast-action').onclick = () => {
    if (toastActionHandler) {
      const fn = toastActionHandler;
      toastActionHandler = null;
      $('toast').classList.remove('visible', 'has-action');
      fn();
    }
  };

  function drawEmptyHistogram() {
    const canvas = $('histogram-canvas');
    const emptyLabel = $('histogram-empty-label');
    if (emptyLabel) emptyLabel.hidden = false;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const dark = document.documentElement.dataset.theme === 'dark';
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(27,27,26,0.09)';
    ctx.lineWidth = 1;
    // Subtle vertical quarter grid lines + horizontal baseline
    [0.25, 0.5, 0.75].forEach(f => {
      const x = Math.round(w * f) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, h - 4); ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(4, h - 6.5);
    ctx.lineTo(w - 4, h - 6.5);
    ctx.stroke();
  }

  let geomNaturalW = 0;
  let geomNaturalH = 0;
  let lastGeomSig = '';

  function solvePerspectiveCoeffs(dstPts, srcPts) {
    const aug = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = dstPts[i];
      const [u, v] = srcPts[i];
      aug.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      aug.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    const n = 8;
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
      }
      if (Math.abs(aug[pivot][col]) < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0];
      if (pivot !== col) { const t = aug[col]; aug[col] = aug[pivot]; aug[pivot] = t; }
      const diag = aug[col][col];
      for (let j = col; j <= n; j++) aug[col][j] /= diag;
      for (let r = 0; r < n; r++) {
        if (r !== col) {
          const factor = aug[r][col];
          if (factor !== 0) {
            for (let j = col; j <= n; j++) aug[r][j] -= factor * aug[col][j];
          }
        }
      }
    }
    return aug.map(row => row[n]);
  }

  function largestRotatedRect(w, h, angleRad) {
    if (w <= 0 || h <= 0) return [1, 1];
    let angle = Math.abs(angleRad) % Math.PI;
    if (angle > Math.PI / 2) angle = Math.PI - angle;
    if (angle < 1e-6) return [w, h];
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const widthLonger = w >= h;
    const sideLong = widthLonger ? w : h;
    const sideShort = widthLonger ? h : w;
    let wr, hr;
    if (sideShort <= 2 * sinA * cosA * sideLong || Math.abs(sinA - cosA) < 1e-6) {
      const x = 0.5 * sideShort;
      if (widthLonger) { wr = x / sinA; hr = x / cosA; }
      else { wr = x / cosA; hr = x / sinA; }
    } else {
      const cos2a = cosA * cosA - sinA * sinA;
      wr = (w * cosA - h * sinA) / cos2a;
      hr = (h * cosA - w * sinA) / cos2a;
    }
    return [Math.max(1, Math.min(w, Math.floor(wr))), Math.max(1, Math.min(h, Math.floor(hr)))];
  }

  function drawProjectiveWarp(srcCanvas, pv, ph) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const insetX = Math.abs(pv) * 0.22 * w;
    const insetY = Math.abs(ph) * 0.22 * h;
    const srcPts = [
      [pv > 0 ? insetX : 0, ph > 0 ? insetY : 0],
      [pv > 0 ? w - insetX : w, ph < 0 ? insetY : 0],
      [pv < 0 ? w - insetX : w, ph < 0 ? h - insetY : h],
      [pv < 0 ? insetX : 0, ph > 0 ? h - insetY : h],
    ];
    const dstPts = [[0, 0], [w, 0], [w, h], [0, h]];
    const c = solvePerspectiveCoeffs(dstPts, srcPts);
    const mapPt = (x, y) => {
      const denom = c[6] * x + c[7] * y + 1;
      return [(c[0] * x + c[1] * y + c[2]) / denom, (c[3] * x + c[4] * y + c[5]) / denom];
    };

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    const N = 16;
    const drawTri = (d0, d1, d2, s0, s1, s2) => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(d0[0], d0[1]);
      ctx.lineTo(d1[0], d1[1]);
      ctx.lineTo(d2[0], d2[1]);
      ctx.closePath();
      ctx.clip();
      const denom = s0[0] * (s1[1] - s2[1]) + s1[0] * (s2[1] - s0[1]) + s2[0] * (s0[1] - s1[1]);
      if (Math.abs(denom) > 1e-6) {
        const a = (d0[0] * (s1[1] - s2[1]) + d1[0] * (s2[1] - s0[1]) + d2[0] * (s0[1] - s1[1])) / denom;
        const b = (d0[1] * (s1[1] - s2[1]) + d1[1] * (s2[1] - s0[1]) + d2[1] * (s0[1] - s1[1])) / denom;
        const cc = (d0[0] * (s2[0] - s1[0]) + d1[0] * (s0[0] - s2[0]) + d2[0] * (s1[0] - s0[0])) / denom;
        const d = (d0[1] * (s2[0] - s1[0]) + d1[1] * (s0[0] - s2[0]) + d2[1] * (s1[0] - s0[0])) / denom;
        const e = (d0[0] * (s1[0] * s2[1] - s2[0] * s1[1]) + d1[0] * (s2[0] * s0[1] - s0[0] * s2[1]) + d2[0] * (s0[0] * s1[1] - s1[0] * s0[1])) / denom;
        const f = (d0[1] * (s1[0] * s2[1] - s2[0] * s1[1]) + d1[1] * (s2[0] * s0[1] - s0[0] * s2[1]) + d2[1] * (s0[0] * s1[1] - s1[0] * s0[1])) / denom;
        ctx.setTransform(a, b, cc, d, e, f);
        ctx.drawImage(srcCanvas, 0, 0);
      }
      ctx.restore();
    };
    for (let gy = 0; gy < N; gy++) {
      const y0 = (gy / N) * h;
      const y1 = ((gy + 1) / N) * h;
      for (let gx = 0; gx < N; gx++) {
        const x0 = (gx / N) * w;
        const x1 = ((gx + 1) / N) * w;
        // Expand triangles slightly to hide subpixel seams
        const pad = 0.35;
        const d00 = [x0 - pad, y0 - pad], d10 = [x1 + pad, y0 - pad];
        const d01 = [x0 - pad, y1 + pad], d11 = [x1 + pad, y1 + pad];
        const s00 = mapPt(d00[0], d00[1]), s10 = mapPt(d10[0], d10[1]);
        const s01 = mapPt(d01[0], d01[1]), s11 = mapPt(d11[0], d11[1]);
        drawTri(d00, d10, d11, s00, s10, s11);
        drawTri(d00, d11, d01, s00, s11, s01);
      }
    }
    return out;
  }

  function applyPhotoGeometry(force = false) {
    const img = $('original-image');
    const origCanvas = $('original-canvas');
    if (!hasPhoto() || !img || !img.naturalWidth || !img.naturalHeight) {
      geomNaturalW = 0;
      geomNaturalH = 0;
      lastGeomSig = '';
      if (origCanvas) origCanvas.hidden = true;
      if (img) img.hidden = false;
      return;
    }
    const rot = ((currentParams.rotate || 0) % 360 + 360) % 360;
    const flipH = Boolean(currentParams.flipH);
    const flipV = Boolean(currentParams.flipV);
    const straighten = Number(currentParams.straighten || 0);
    const perspV = Number(currentParams.perspV || 0);
    const perspH = Number(currentParams.perspH || 0);
    const stretch = Number(currentParams.aspectStretch || 0);
    const aspectKey = currentParams.cropAspect || 'free';
    const cxN = Number(currentParams.cropX || 0);
    const cyN = Number(currentParams.cropY || 0);
    const cwN = Number(currentParams.cropW ?? 1);
    const chN = Number(currentParams.cropH ?? 1);
    const hasCustomBox = cxN > 1e-4 || cyN > 1e-4 || Math.abs(cwN - 1) > 1e-4 || Math.abs(chN - 1) > 1e-4;
    const applyCrop = !cropEditMode && (aspectKey !== 'free' || hasCustomBox);
    const sig = `${renderedPhotoGen}:${img.naturalWidth}x${img.naturalHeight}:${rot}:${flipH ? 1 : 0}:${flipV ? 1 : 0}:${straighten.toFixed(2)}:${perspV.toFixed(3)}:${perspH.toFixed(3)}:${stretch.toFixed(3)}:${applyCrop ? `${aspectKey}:${cxN.toFixed(4)},${cyN.toFixed(4)},${cwN.toFixed(4)},${chN.toFixed(4)}` : 'nocrop'}`;
    if (!force && sig === lastGeomSig) return;
    lastGeomSig = sig;

    const isIdentity = rot === 0 && !flipH && !flipV && Math.abs(straighten) < 1e-3
      && Math.abs(perspV) < 1e-4 && Math.abs(perspH) < 1e-4 && Math.abs(stretch) < 1e-4 && !applyCrop;
    if (isIdentity) {
      geomNaturalW = img.naturalWidth;
      geomNaturalH = img.naturalHeight;
      origCanvas.hidden = true;
      img.hidden = false;
      if (useGpu) {
        gpuGrader.setImage(img);
        const tbl = state?.lutTable || lutTableCache.get(state?.selected);
        if (state?.document && tbl) gpuGrader.setLut(tbl);
        gpuGrader.setParams(currentParams);
      }
      return;
    }

    // 1. 90-degree rotate + mirror flip
    const swap = rot === 90 || rot === 270;
    const rw = swap ? img.naturalHeight : img.naturalWidth;
    const rh = swap ? img.naturalWidth : img.naturalHeight;
    const maxPreview = 1400;
    const scale = Math.min(1, maxPreview / Math.max(rw, rh));
    let workW = Math.max(1, Math.round(rw * scale));
    let workH = Math.max(1, Math.round(rh * scale));

    let workCanvas = document.createElement('canvas');
    workCanvas.width = workW;
    workCanvas.height = workH;
    const rctx = workCanvas.getContext('2d');
    rctx.translate(workW / 2, workH / 2);
    rctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    rctx.rotate((rot * Math.PI) / 180);
    const dw = swap ? workH : workW;
    const dh = swap ? workW : workH;
    rctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);

    // 2. Perspective keystone correction (zero black borders)
    if ((Math.abs(perspV) > 1e-4 || Math.abs(perspH) > 1e-4) && workW > 4 && workH > 4) {
      workCanvas = drawProjectiveWarp(workCanvas, perspV, perspH);
    }

    // 3. Fine straighten rotation + centered max inscribed rectangle (zero black borders)
    if (Math.abs(straighten) > 1e-3 && workCanvas.width > 2 && workCanvas.height > 2) {
      const w0 = workCanvas.width;
      const h0 = workCanvas.height;
      const [cw, ch] = largestRotatedRect(w0, h0, (straighten * Math.PI) / 180);
      const sCanvas = document.createElement('canvas');
      sCanvas.width = cw;
      sCanvas.height = ch;
      const sctx = sCanvas.getContext('2d');
      sctx.translate(cw / 2, ch / 2);
      sctx.rotate((straighten * Math.PI) / 180);
      sctx.drawImage(workCanvas, -w0 / 2, -h0 / 2, w0, h0);
      workCanvas = sCanvas;
    }

    // 4. Area-balanced aspect stretch (-0.4 .. +0.4)
    if (Math.abs(stretch) > 1e-4 && workCanvas.width > 2 && workCanvas.height > 2) {
      const sx = Math.max(0.6, 1 + stretch * 0.5);
      const sy = Math.max(0.6, 1 - stretch * 0.5);
      const nw = Math.max(1, Math.round(workCanvas.width * sx));
      const nh = Math.max(1, Math.round(workCanvas.height * sy));
      const stCanvas = document.createElement('canvas');
      stCanvas.width = nw;
      stCanvas.height = nh;
      stCanvas.getContext('2d').drawImage(workCanvas, 0, 0, nw, nh);
      workCanvas = stCanvas;
    }

    // 5. Custom free-box crop or centered preset aspect crop
    let cx = 0, cy = 0, cw = workCanvas.width, ch = workCanvas.height;
    if (applyCrop) {
      if (aspectKey === 'custom' || hasCustomBox) {
        cx = Math.max(0, Math.min(workCanvas.width - 1, Math.round(cxN * workCanvas.width)));
        cy = Math.max(0, Math.min(workCanvas.height - 1, Math.round(cyN * workCanvas.height)));
        cw = Math.max(1, Math.min(workCanvas.width - cx, Math.round(cwN * workCanvas.width)));
        ch = Math.max(1, Math.min(workCanvas.height - cy, Math.round(chN * workCanvas.height)));
      } else {
        const targetRatio = CROP_RATIOS[aspectKey];
        if (targetRatio) {
          const curRatio = workCanvas.width / workCanvas.height;
          if (Math.abs(curRatio - targetRatio) > 1e-3) {
            if (curRatio > targetRatio) {
              cw = Math.max(1, Math.round(workCanvas.height * targetRatio));
              cx = Math.floor((workCanvas.width - cw) / 2);
            } else {
              ch = Math.max(1, Math.round(workCanvas.width / targetRatio));
              cy = Math.floor((workCanvas.height - ch) / 2);
            }
          }
        }
      }
    }
    origCanvas.width = cw;
    origCanvas.height = ch;
    origCanvas.getContext('2d').drawImage(workCanvas, cx, cy, cw, ch, 0, 0, cw, ch);

    geomNaturalW = cw;
    geomNaturalH = ch;
    img.hidden = true;
    origCanvas.hidden = false;
    if (useGpu) {
      gpuGrader.setImage(origCanvas);
      const tbl = state?.lutTable || lutTableCache.get(state?.selected);
      if (state?.document && tbl) gpuGrader.setLut(tbl);
      gpuGrader.setParams(currentParams);
    }
  }

  async function call(method, ...args) {
    if (!window.pywebview?.api) { toast(tr('connecting'), true); return null; }
    if (busy) return null;
    busy = true;
    document.body.classList.add('working');
    try {
      const response = await window.pywebview.api[method](...args);
      if (!response?.ok) throw new Error(response?.error || tr('operationFailed'));
      return response.data;
    } catch (error) {
      toast(error.message || String(error), true);
      return null;
    } finally {
      busy = false;
      document.body.classList.remove('working');
    }
  }

  function setSplit(value) {
    split = Math.max(0, Math.min(100, value));
    const effective = savedSplitBeforePeek !== null ? 100 : (previewMode === 'final' ? 0 : split);
    const clip = `inset(0 0 0 ${effective}%)`;
    $('processed-image').style.clipPath = clip;
    $('graded-canvas').style.clipPath = clip;
    $('divider').style.left = `${split}%`;
    $('compare').setAttribute('aria-valuenow', String(Math.round(split)));
  }

  function fitCompareStage() {
    if (!hasPhoto()) return;
    const viewport = $('compare-viewport');
    const stage = $('compare');
    const img = $('original-image');
    const nw = geomNaturalW || img?.naturalWidth || 0;
    const nh = geomNaturalH || img?.naturalHeight || 0;
    if (!viewport || !stage || !nw || !nh) return;
    const border = currentParams.border || 'none';
    const scale = currentParams.borderScale ?? 1;
    const basePads = {
      none: [12, 12],
      date_stamp: [12, 12],
      classic: [36, 36],
      gallery_mat: [68, 96],
      polaroid: [36, 72],
      exif_light: [30, 68],
      exif_dark: [30, 68],
      film35: [34, 92],
      film120: [48, 74],
      blur_glass: [60, 92],
      cinema: [16, 72],
    };
    const [bx, by] = basePads[border] || [12, 12];
    const padX = border === 'none' ? bx : Math.round(bx * (0.55 + 0.45 * scale));
    const padY = border === 'none' ? by : Math.round(by * (0.55 + 0.45 * scale));
    const vw = Math.max(120, viewport.clientWidth - padX);
    const vh = Math.max(120, viewport.clientHeight - padY);
    const ratio = nw / nh;
    let w = vw;
    let h = vw / ratio;
    if (h > vh) {
      h = vh;
      w = vh * ratio;
    }
    stage.style.width = `${Math.max(100, Math.round(w))}px`;
    stage.style.height = `${Math.max(100, Math.round(h))}px`;
  }

  function setView(view) {
    currentView = view;
    if (view !== 'studio' && dockEditing) setDockEditing(false);
    if (view !== 'studio' && document.body.classList.contains('focus-canvas')) setFocusCanvas(false);
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === `${view}-view`));
    document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === view));
    document.querySelector('.main-area').scrollTop = 0;
    if (view === 'studio') requestAnimationFrame(() => { fitCompareStage(); renderFilmSprockets(); updateDockScrollState(); syncAllGliders(true); });
    if (view === 'photos') { renderPhotoLibrary(true); gsapStaggerCards($('photo-library-grid'), '.photo-lib-card'); }
    if (view === 'library') { renderLibrary(true); gsapStaggerCards($('library-grid'), '.library-tile'); requestAnimationFrame(() => syncAllGliders(true)); }
    if (view === 'history') renderHistory();
    const activeViewEl = $(`${view}-view`);
    if (activeViewEl && motionOn()) {
      window.gsap.killTweensOf(activeViewEl);
      const fromVars = view === 'studio' ? {opacity: 0} : {opacity: 0, y: 8};
      window.gsap.fromTo(
        activeViewEl,
        fromVars,
        {opacity: 1, y: 0, duration: view === 'studio' ? 0.18 : 0.26, ease: 'power3.out', clearProps: 'transform,opacity', overwrite: 'auto'}
      );
    }
    if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
  }

  function updatePhotoBatchActions() {
    const count = state?.photos?.length || 0;
    const loaded = hasPhoto();
    const isBatch = count > 1;
    $('batch-count-pill').hidden = !isBatch;
    if (isBatch) $('batch-count-pill').textContent = tr('batchCount', {count});
    $('sync-all-photos').hidden = !isBatch;
    if (isBatch) $('sync-all-photos').textContent = tr('syncAll', {count});
    $('export-photo-btn').disabled = !loaded;
    $('auto-grade').disabled = !loaded;
    $('peek-original').disabled = !loaded;
    $('zoom-toggle').disabled = !loaded;
    $('export-photo-label').textContent = isBatch ? tr('exportBatch', {count}) : tr('exportPhoto');
    $('export-single-link').hidden = !isBatch;
    const active = activePhotoObj();
    $('photo-name').textContent = active ? active.name : tr('noPhotoLoaded');
    const rawBadge = $('photo-raw-badge');
    if (rawBadge) rawBadge.hidden = !(active && active.isRaw);
    $('photo-dims').textContent = active ? `${active.width} × ${active.height}` : '';
    $('photos-count').textContent = String(count);
  }

  function renderPhotoStrip() {
    const photos = state?.photos || [];
    const strip = $('photo-strip');
    const isBatch = photos.length > 1;
    strip.hidden = !isBatch;
    if (!isBatch) return;
    const closeSvg = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.2 3.2l5.6 5.6M8.8 3.2l-5.6 5.6"/></svg>';
    strip.innerHTML = photos.map(photo => {
      const rec = photoRecipes.get(photo.id);
      const edited = Boolean(rec && (rec.lutId || hasAdjustments(rec.params)));
      return `<div class="photo-chip ${photo.id === state.activePhotoId ? 'active' : ''}" data-photo-id="${escapeHtml(photo.id)}">
        <button class="photo-chip-btn" data-select-photo="${escapeHtml(photo.id)}" title="${escapeHtml(photo.name)}">
          <img src="${photo.thumb}" alt="${escapeHtml(photo.name)}" decoding="async">
          ${edited ? '<span class="photo-edited-dot" aria-hidden="true"></span>' : ''}
        </button>
        <button class="photo-chip-remove" data-remove-photo="${escapeHtml(photo.id)}" aria-label="${escapeHtml(tr('close'))}">${closeSvg}</button>
      </div>`;
    }).join('');
    requestAnimationFrame(fitCompareStage);
  }

  function renderPhotoLibrary(animate = false) {
    const photos = state?.photos || [];
    // Clean stale checked ids
    const validSet = new Set(photos.map(p => p.id));
    [...checkedPhotoIds].forEach(id => { if (!validSet.has(id)) checkedPhotoIds.delete(id); });
    const bar = $('photos-batch-bar');
    bar.hidden = photos.length === 0;
    if (photos.length > 0) {
      const selCount = checkedPhotoIds.size;
      const allChecked = selCount === photos.length;
      $('photos-select-all').textContent = allChecked ? tr('unselectAll') : tr('selectAll');
      $('photos-selected-info').textContent = selCount > 0 ? tr('selectedOf', {sel:selCount, total:photos.length}) : tr('allCount', {total:photos.length});
      $('photos-export-selected').textContent = selCount > 0 ? tr('exportSelected', {count:selCount}) : tr('exportAllPhotos', {count:photos.length});
      $('photos-remove-selected').disabled = selCount === 0;
    }
    const lutMap = new Map((state?.items || []).map(it => [it.id, it.name]));
    const checkSvg = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.3 6.3 4.8 8.8 9.7 3.4"/></svg>';
    const grid = $('photo-library-grid');
    grid.classList.toggle('is-stagger', Boolean(animate));
    grid.innerHTML = photos.length ? photos.map((photo, idx) => {
      const checked = checkedPhotoIds.has(photo.id);
      const active = photo.id === state.activePhotoId;
      const rec = photoRecipes.get(photo.id);
      const lutLabel = rec?.lutId ? lutMap.get(rec.lutId) : null;
      const exifLine = [photo.exif?.camera, photo.exif?.specs].filter(Boolean).join(' · ') || `${photo.width} × ${photo.height}`;
      return `<article class="photo-lib-card ${active ? 'is-active' : ''} ${checked ? 'is-checked' : ''}" style="--card-i:${Math.min(idx, 11)}" data-photo-id="${escapeHtml(photo.id)}">
        <button class="photo-check ${checked ? 'checked' : ''}" data-check-photo="${escapeHtml(photo.id)}" aria-label="select" aria-pressed="${checked}">${checkSvg}</button>
        <button class="photo-lib-thumb" data-open-photo="${escapeHtml(photo.id)}">
          <img src="${photo.thumb}" alt="${escapeHtml(photo.name)}" decoding="async">
          ${photo.isRaw ? '<span class="photo-raw-tag">RAW</span>' : ''}
          ${lutLabel ? `<span class="photo-lut-tag">${escapeHtml(lutLabel)}</span>` : ''}
        </button>
        <div class="photo-lib-meta">
          <strong title="${escapeHtml(photo.name)}">${escapeHtml(photo.name)}</strong>
          <small title="${escapeHtml(exifLine)}">${escapeHtml(exifLine)}</small>
        </div>
      </article>`;
    }).join('') : `<div class="empty-state"><strong>${tr('noPhotosYet')}</strong>${tr('noPhotosYetHelp')}</div>`;
  }

  function updateCompareSurface(doc, lutTable, processedSrc) {
    const loaded = hasPhoto();
    $('empty-photo-canvas').hidden = loaded;
    $('compare-pan').hidden = !loaded;
    $('compare-foot').classList.toggle('no-photo', !loaded);
    $('auto-grade').disabled = !loaded;
    $('copy-grade').disabled = !loaded;
    $('reset-grade').disabled = !loaded;
    if ($('copy-photo-clip')) $('copy-photo-clip').disabled = !loaded;
    if (!loaded) {
      drawEmptyHistogram();
      $('compare-foot').classList.add('is-empty');
      $('applied-label').textContent = doc ? doc.displayName : tr('appliedFallback');
      $('compare-caption').textContent = doc ? doc.displayName : tr('originalPreview');
      return;
    }
    if ($('histogram-empty-label')) $('histogram-empty-label').hidden = true;
    const hasLut = Boolean(doc);
    const hasEffect = hasLut || hasAdjustments(currentParams);
    const showDivider = hasEffect && previewMode === 'split' && savedSplitBeforePeek === null;
    if (useGpu) {
      $('graded-canvas').hidden = false;
      $('processed-image').hidden = true;
      if (hasLut && lutTable) gpuGrader.setLut(lutTable);
      else if (!hasLut) gpuGrader.clearLut();
      gpuGrader.setParams(currentParams);
    } else {
      $('graded-canvas').hidden = true;
      $('processed-image').hidden = false;
      if (processedSrc && $('processed-image').src !== processedSrc) {
        $('processed-image').src = processedSrc;
      }
    }
    $('compare').classList.toggle('is-empty', !hasEffect);
    $('compare').classList.toggle('is-final', previewMode === 'final');
    $('divider').hidden = !showDivider;
    $('compare-empty-hint').hidden = hasEffect;
    $('compare').tabIndex = showDivider ? 0 : -1;
    $('compare-foot').classList.toggle('is-empty', !hasEffect);
    $('applied-label').textContent = hasLut ? doc.displayName : (hasEffect ? tr('appliedFallback') : tr('compareEmptyFoot'));
    $('compare-caption').textContent = hasLut ? tr('originalApplied', {name:doc.displayName}) : tr('originalPreview');
    setSplit(hasEffect ? split : 100);
  }

  function updateInspectorAndCompare(doc, lutTable, processedSrc, previousSelected) {
    if ($('histogram-empty-label')) $('histogram-empty-label').hidden = true;
    const hasLut = Boolean(doc);
    const activeItem = hasLut ? (state?.items || []).find(it => it.id === state?.selected) : null;
    const swatchHtml = activeItem?.thumbnail
      ? `<div class="selected-swatch-wrap"><img src="${activeItem.thumbnail}" alt="" decoding="async"></div>`
      : '';
    $('grade-lut-name').textContent = hasLut ? doc.displayName : tr('noLookSelected');
    $('selected-card').innerHTML = hasLut ?
      `<div class="selected-compact"><div class="selected-head-row">${swatchHtml}<div class="selected-head-info"><div class="selected-title-line"><h3>${escapeHtml(doc.displayName)}</h3><span class="selected-fmt-pill">${escapeHtml(doc.source)}</span></div><p class="selected-filename" title="${escapeHtml(doc.filename)}">${escapeHtml(doc.filename)}</p></div></div><div class="selected-spec-row"><span>${tr('grid',{size:doc.size})}</span><span class="spec-dot" aria-hidden="true">·</span><span>${tr('samples',{count:(doc.size ** 3).toLocaleString()})}</span></div></div>` :
      `<div class="empty-orb">◈</div><h3>${tr('emptyLut')}</h3><p>${tr('emptyLutHelp')}</p>`;
    $('source-format').textContent = doc?.source || '—';
    $('target-format').textContent = doc?.target || '—';
    $('output-size').disabled = !hasLut;
    $('export').disabled = !hasLut;
    $('export').firstElementChild.textContent = hasLut ? tr('export',{format:doc.target}) : tr('exportDisabled');
    $('xmp-options').hidden = doc?.target !== 'XMP';
    $('size-hint').textContent = !hasLut ? tr('sizeEmpty') : doc.target === 'XMP' ? tr('sizeXmp') : tr('sizeCube');
    $('conversion-note').textContent = doc?.target === 'XMP' ? tr('noteXmp') : tr('noteCube');
    if (state.selected !== previousSelected && doc) {
      const values = [...$('output-size').options].map(o => Number(o.value));
      $('output-size').value = String(values.includes(doc.size) ? doc.size : 16);
    }
    syncOutputSizeSelect();
    syncSlidersFromParams();
    updateCompareSurface(doc, lutTable, processedSrc);
  }

  function syncActiveClasses(selectedId) {
    let activeCard = null;
    document.querySelectorAll('#film-strip .film-card').forEach(el => {
      const isAct = el.dataset.id === selectedId;
      el.classList.toggle('active', isAct);
      if (isAct) activeCard = el;
    });
    if (activeCard) {
      activeCard.scrollIntoView({behavior: 'smooth', inline: 'nearest', block: 'nearest'});
      if (motionOn()) {
        window.gsap.fromTo(
          activeCard,
          {scale: 0.965},
          {scale: 1, duration: 0.24, ease: 'back.out(2.2)', clearProps: 'transform', overwrite: 'auto'}
        );
      }
    }
    document.querySelectorAll('#recent-list .recent-item').forEach(el => {
      el.classList.toggle('active', el.dataset.select === selectedId);
    });
    document.querySelectorAll('#library-grid .library-tile').forEach(el => {
      el.classList.toggle('active', el.dataset.id === selectedId);
    });
  }

  function applyPreferences() {
    const prefs = state?.preferences || {exportFormat:'jpg', exportQuality:94, exportMaxEdge:0, keepExif:true, filenameSuffix:'{lut}', defaultSignature:''};
    photoFormat = prefs.exportFormat || 'jpg';
    document.querySelectorAll('[data-photo-fmt] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.fmt === photoFormat);
    });
    syncGlider(document.querySelector('[data-photo-fmt]'), true);
    document.querySelectorAll('[data-pref]').forEach(group => {
      const key = group.dataset.pref;
      const cur = String(prefs[key]);
      group.querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === cur);
      });
    });
    const qInput = $('pref-quality');
    if (qInput) {
      qInput.value = String(prefs.exportQuality ?? 94);
      $('pref-quality-val').textContent = `${prefs.exportQuality ?? 94}%`;
    }
    const sigInput = $('pref-signature');
    if (sigInput && document.activeElement !== sigInput) {
      sigInput.value = prefs.defaultSignature || '';
    }
    const verLabel = $('current-version-label');
    if (verLabel && state?.appVersion) {
      verLabel.textContent = tr('currentVersionFmt', {ver: state.appVersion});
    }
  }

  function renderRecipes() {
    const list = $('recipes-list');
    if (!list) return;
    const recipes = state?.recipes || [];
    list.innerHTML = recipes.map(rec =>
      `<span class="recipe-chip" title="${escapeHtml(rec.lutName || tr('noLutPill'))}">
        <button class="recipe-chip-apply" data-apply-recipe="${escapeHtml(rec.id)}">${escapeHtml(rec.name)}</button>
        <button class="recipe-chip-del" data-del-recipe="${escapeHtml(rec.id)}" aria-label="${escapeHtml(tr('close'))}">×</button>
      </span>`
    ).join('');
  }

  function render(data) {
    if (!data) return;
    const hadPhotoBefore = hasPhoto();
    const previous = state?.selected;
    state = data;
    applySettings();
    applyPreferences();
    renderRecipes();
    // Smart intent routing: default to Convert when no photo is loaded; auto-switch to Grade once a photo arrives
    if (!userPickedInspectorTab) {
      const wantTab = hasPhoto() ? 'grade' : 'convert';
      if (inspectorTab !== wantTab) setInspectorTab(wantTab);
    } else if (!hadPhotoBefore && hasPhoto() && inspectorTab === 'convert') {
      setInspectorTab('grade');
    }
    const photoGen = data.photoGen ?? 0;
    if (data.lutTable && data.selected) {
      lutTableCache.set(data.selected, data.lutTable);
    }
    if (renderedPhotoGen !== photoGen) {
      previewCache.clear();
      resetZoom();
      if (data.original) $('original-image').src = data.original;
      else $('original-image').removeAttribute('src');
      renderedPhotoGen = photoGen;
    }
    if (data.selected && data.processed) {
      previewCache.set(`${photoGen}:${data.selected}`, data.processed);
    }
    if (data.activePhotoId && !photoRecipes.has(data.activePhotoId)) {
      photoRecipes.set(data.activePhotoId, {lutId: data.selected, params: {...currentParams}});
    }
    $('library-count').textContent = String(data.items.length);
    $('history-count').textContent = String(data.history.length);
    $('history-count').hidden = data.history.length === 0;
    updatePhotoBatchActions();
    renderPhotoStrip();
    updateInspectorAndCompare(data.document, data.lutTable || lutTableCache.get(data.selected), data.processed, previous);
    renderRecent();
    renderFilm();
    if (currentView === 'photos') renderPhotoLibrary();
    if (currentView === 'library') renderLibrary();
    if (currentView === 'history') renderHistory();
    if (pickerOpen) renderPicker();
    if (!tourPrompted && data.onboardingDone === false) {
      tourPrompted = true;
      requestAnimationFrame(() => openWelcome());
    }
  }

  /* Recent LUTs: ONLY recorded when a LUT is actually exported (photo or LUT export) */
  const MAX_RECENT = 6;
  const RECENT_KEY = 'studio_recent_exported_luts';
  let recentLutIds = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(saved) ? saved.filter(v => typeof v === 'string').slice(0, MAX_RECENT) : [];
    } catch (_) { return []; }
  })();

  function saveRecentLuts() {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recentLutIds)); } catch (_) {}
  }

  function recordExportedLut(id) {
    if (!id) return;
    recentLutIds = [id, ...recentLutIds.filter(item => item !== id)].slice(0, MAX_RECENT);
    saveRecentLuts();
    if (state) renderRecent();
  }

  function renderRecent() {
    const map = new Map((state?.items || []).map(item => [item.id, item]));
    const cleaned = recentLutIds.filter(id => map.has(id));
    if (cleaned.length !== recentLutIds.length) {
      recentLutIds = cleaned;
      saveRecentLuts();
    }
    const shown = recentLutIds.map(id => map.get(id)).filter(Boolean);
    $('recent-list').innerHTML = shown.length ? shown.map(item =>
      `<button class="recent-item ${item.id === state.selected ? 'active' : ''}" data-select="${escapeHtml(item.id)}" data-from-recent="1" title="${escapeHtml(item.filename)}"><span class="recent-swatch"></span><span class="recent-name">${escapeHtml(item.name)}</span><span class="recent-fmt">${escapeHtml(item.source)}</span></button>`
    ).join('') : `<p class="recent-empty">${escapeHtml(tr('recentEmpty'))}</p>`;
  }

  function pinnedItems() {
    const map = new Map(state.items.map(item => [item.id, item]));
    const pins = state.pins || [];
    return pins.map(id => map.get(id)).filter(Boolean);
  }

  function dockItems() {
    if (dockTab === 'all') return state.items || [];
    if (dockTab === 'imported') return (state.items || []).filter(item => !item.builtin);
    return pinnedItems();
  }

  let customDockTrayH = null;
  let dockLevel = 'compact'; // 'collapsed' | 'compact' | 'expanded'

  function measureOneRowDockHeight(overrideWrapW = null) {
    if (overrideWrapW === null) {
      const strip = $('film-strip');
      const card = strip?.querySelector('.film-card');
      if (card) {
        const h = card.getBoundingClientRect().height;
        if (h > 36) return Math.ceil(h + 6);
      }
    }
    const wrapW = overrideWrapW !== null ? overrideWrapW : ($('film-strip-wrap')?.clientWidth || 640);
    const cols = window.innerWidth <= 860 ? 4 : window.innerWidth <= 1080 ? 6 : 8;
    const gap = 6;
    const thumbW = Math.max(48, (wrapW - 15 - (cols - 1) * gap) / cols - 8);
    return Math.ceil(thumbW * (2 / 3) + 38);
  }

  function measureExpandedDockHeight() {
    const oneRow = measureOneRowDockHeight();
    return Math.max(oneRow + 110, Math.min(340, Math.round(window.innerHeight * 0.34)));
  }

  function syncDockTrayHeight(overrideWrapW = null) {
    const dock = $('film-dock');
    if (!dock || dock.classList.contains('is-collapsed')) return;
    const oneRowH = measureOneRowDockHeight(overrideWrapW);
    const target = dockLevel === 'expanded'
      ? (customDockTrayH !== null ? Math.max(oneRowH + 24, Math.min(380, Math.round(customDockTrayH))) : measureExpandedDockHeight())
      : (customDockTrayH !== null ? Math.max(oneRowH, Math.min(380, Math.round(customDockTrayH))) : oneRowH);
    dock.style.setProperty('--dock-tray-h', `${target}px`);
  }

  function updateDockScrollState() {
    syncDockTrayHeight();
  }

  function setDockTab(nextTab) {
    dockTab = nextTab;
    if (dockTab !== 'pinned' && dockEditing) setDockEditing(false);
    document.querySelectorAll('[data-dock-tab] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.dtab === dockTab);
    });
    syncGlider(document.querySelector('[data-dock-tab]'));
    if (state) renderFilm();
  }

  function renderFilm(scrollActiveIntoView = false) {
    const items = dockItems();
    const strip = $('film-strip');
    const isEditingNow = dockEditing && dockTab === 'pinned';
    const countPill = $('dock-count-pill');
    if (countPill) countPill.textContent = String(items.length);
    strip.classList.toggle('is-editing', isEditingNow);
    $('dock-add').hidden = !isEditingNow || (state.pins || []).length >= MAX_PINNED;
    $('dock-edit-toggle').hidden = false;

    if (!items.length && dockTab === 'imported') {
      strip.innerHTML = `<div class="dock-empty-inline"><span>${escapeHtml(tr('dockNoImported'))}</span><button class="subtle-action add-pill" data-quick-import="1">＋ ${escapeHtml(tr('importLut'))}</button></div>`;
      requestAnimationFrame(updateDockScrollState);
      return;
    }

    const closeSvg = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>';
    const cardsHtml = items.map(item => {
      const removeBadge = isEditingNow ?
        `<button class="dock-remove" data-unpin="${escapeHtml(item.id)}" title="${escapeHtml(tr('unpinAction'))}" aria-label="${escapeHtml(tr('unpinAction'))}">${closeSvg}</button>` : '';
      return `<div class="film-card ${item.id === state.selected ? 'active' : ''}" data-id="${escapeHtml(item.id)}">
        <button class="film-card-trigger" ${isEditingNow ? '' : `data-select="${escapeHtml(item.id)}"`} tabindex="${isEditingNow ? '-1' : '0'}">
          <span class="film-thumb"><img src="${item.thumbnail}" alt="${escapeHtml(tr('previewAlt',{name:item.name}))}" draggable="false" decoding="async"></span>
          <span class="film-card-head"><strong>${escapeHtml(item.name)}</strong><span class="film-active-dot" aria-hidden="true"></span></span>
          <small>${escapeHtml(noteFor(item))}</small>
        </button>
        ${removeBadge}
      </div>`;
    }).join('');

    strip.innerHTML = cardsHtml;
    requestAnimationFrame(() => {
      updateDockScrollState();
      if (scrollActiveIntoView) {
        const activeCard = strip.querySelector('.film-card.active');
        if (activeCard) activeCard.scrollIntoView({behavior: 'smooth', inline: 'nearest', block: 'nearest'});
      }
    });
  }

  function setDockEditing(editing) {
    dockEditing = editing;
    $('dock-edit-toggle').textContent = editing ? tr('done') : tr('editDock');
    $('dock-edit-toggle').classList.toggle('active', editing);
    $('dock-reset').hidden = !editing;
    $('dock-edit-tip').hidden = !editing;
    $('dock-add').hidden = !editing || (state?.pins?.length || 0) >= MAX_PINNED;
    if (state) renderFilm();
  }

  function renderLibrary(animate = false) {
    const term = $('library-search').value.trim().toLowerCase();
    const pinSet = new Set(state.pins || []);
    const items = state.items.filter(item => {
      const matchFilter = filter === 'all'
        || (filter === 'pinned' && pinSet.has(item.id))
        || (filter === 'builtin' && item.builtin)
        || (filter === 'imported' && !item.builtin);
      if (!matchFilter) return false;
      const hay = `${item.name} ${noteFor(item)} ${item.source} ${item.filename}`.toLowerCase();
      return hay.includes(term);
    });
    const grid = $('library-grid');
    grid.classList.toggle('is-stagger', Boolean(animate));
    grid.innerHTML = items.length ? items.map((item, idx) => {
      const isPinned = pinSet.has(item.id);
      const pinTitle = isPinned ? tr('unpinAction') : tr('pinAction');
      return `<article class="library-tile ${item.id === state.selected ? 'active' : ''}" style="--card-i:${Math.min(idx, 11)}" data-id="${escapeHtml(item.id)}">
        <button class="tile-preview" data-select="${escapeHtml(item.id)}" aria-label="${escapeHtml(tr('previewAlt',{name:item.name}))}">
          <img class="tile-art" src="${item.thumbnail || state.original}" alt="" decoding="async">
          ${isPinned ? `<span class="tile-pin-dot" title="${escapeHtml(tr('pinned'))}">${ICONS.pin}</span>` : ''}
        </button>
        <div class="tile-details">
          <div class="tile-top">
            <strong title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</strong>
            <span class="tile-spec">${escapeHtml(item.source)} · ${item.size}³</span>
          </div>
          <div class="tile-foot">
            <span class="tile-note" title="${escapeHtml(noteFor(item))}">${escapeHtml(noteFor(item) || (item.builtin ? tr('builtinTag') : tr('importedTag')))}</span>
            <div class="tile-icon-actions">
              <button class="tile-icon-btn ${isPinned ? 'pinned' : ''}" data-toggle-pin="${escapeHtml(item.id)}" title="${escapeHtml(pinTitle)}" aria-label="${escapeHtml(pinTitle)}">${ICONS.pin}</button>
              <button class="tile-icon-btn" data-edit="${escapeHtml(item.id)}" title="${escapeHtml(tr('editAction'))}" aria-label="${escapeHtml(tr('editAction'))}">${ICONS.edit}</button>
              ${item.builtin ? '' : `<button class="tile-icon-btn danger" data-remove="${escapeHtml(item.id)}" title="${escapeHtml(tr('removeAction'))}" aria-label="${escapeHtml(tr('removeAction'))}">${ICONS.trash}</button>`}
            </div>
          </div>
        </div>
      </article>`;
    }).join('') : `<div class="empty-state"><strong>${tr('noLut')}</strong>${tr('noLutHelp')}</div>`;
  }

  function renderHistory() {
    $('history-list').innerHTML = state.history.length ? state.history.map((item, index) => {
      const sizeText = typeof item.size === 'number' ? `${item.size}³` : escapeHtml(item.size);
      return `<div class="history-row"><div><strong>${escapeHtml(item.filename)}</strong><small>${escapeHtml(item.path)}</small></div><span class="format-value">${escapeHtml(item.source)} → ${escapeHtml(item.target)}</span><span>${sizeText} · ${escapeHtml(item.createdAt)}</span><button data-folder="${index}">${tr('openFolder')}</button></div>`;
    }).join('') : `<div class="empty-state"><strong>${tr('noHistory')}</strong>${tr('noHistoryHelp')}</div>`;
  }

  function renderPicker() {
    const pinSet = new Set(state.pins || []);
    const candidates = state.items.filter(item => !pinSet.has(item.id));
    $('picker-list').innerHTML = candidates.length ? candidates.map(item =>
      `<button class="picker-item" data-pin-add="${escapeHtml(item.id)}">
        <img src="${item.thumbnail || ''}" alt="">
        <span class="picker-meta"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.source)} · ${item.size}³ · ${escapeHtml(noteFor(item))}</small></span>
        <span class="picker-plus">＋</span>
      </button>`
    ).join('') : `<p class="picker-empty">${escapeHtml(tr('allPinned'))}</p>`;
  }

  function openPicker() {
    pickerOpen = true;
    renderPicker();
    $('picker-layer').hidden = false;
    requestAnimationFrame(() => {
      $('picker-layer').classList.add('visible');
      gsapPopIn(document.querySelector('#picker-layer .modal-card'), {y: 12, scale: 0.96});
    });
  }

  function closePicker() {
    pickerOpen = false;
    $('picker-layer').classList.remove('visible');
    $('picker-layer').hidden = true;
  }

  function openEditModal(itemId) {
    const item = state.items.find(entry => entry.id === itemId);
    if (!item) return;
    editingItemId = itemId;
    $('edit-thumb').src = item.thumbnail || '';
    $('edit-meta-format').textContent = `${item.source} · ${item.size}³`;
    $('edit-meta-file').textContent = item.filename;
    $('edit-name').value = item.name;
    $('edit-note').value = noteFor(item);
    $('edit-layer').hidden = false;
    requestAnimationFrame(() => {
      $('edit-layer').classList.add('visible');
      gsapPopIn(document.querySelector('#edit-layer .modal-card'), {y: 12, scale: 0.96});
      $('edit-name').focus();
      $('edit-name').select();
    });
  }

  function closeEditModal() {
    editingItemId = null;
    $('edit-layer').classList.remove('visible');
    $('edit-layer').hidden = true;
  }

  async function saveEditModal() {
    if (!editingItemId) return;
    const name = $('edit-name').value.trim();
    const note = $('edit-note').value.trim();
    if (!name) { $('edit-name').focus(); return; }
    const data = await call('update_item', editingItemId, name, note);
    if (data) {
      state.items = data.items;
      state.document = data.document;
      closeEditModal();
      updateInspectorAndCompare(state.document, lutTableCache.get(state.selected), null, state.selected);
      renderRecent();
      renderFilm();
      if (currentView === 'library') renderLibrary();
      toast(tr('savedLutToast'));
    }
  }

  function openWelcome() {
    setSettingsOpen(false);
    welcomeOpen = true;
    $('welcome-layer').hidden = false;
    requestAnimationFrame(() => {
      $('welcome-layer').classList.add('visible');
      $('welcome-start').focus();
    });
  }

  function closeWelcome() {
    welcomeOpen = false;
    $('welcome-layer').classList.remove('visible');
    $('welcome-layer').hidden = true;
  }

  function positionTour() {
    if (tourIndex < 0) return;
    const steps = tourSteps();
    const step = steps[tourIndex];
    const target = document.querySelector(step.target);
    const spot = $('tour-spotlight');
    const card = $('tour-card');
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const pad = 6;
    const sx = Math.max(4, rect.left - pad);
    const sy = Math.max(4, rect.top - pad);
    const sw = Math.min(window.innerWidth - sx - 4, rect.width + pad * 2);
    const sh = Math.min(window.innerHeight - sy - 4, rect.height + pad * 2);
    spot.style.left = `${sx}px`;
    spot.style.top = `${sy}px`;
    spot.style.width = `${sw}px`;
    spot.style.height = `${sh}px`;

    const cw = card.offsetWidth || 308;
    const ch = card.offsetHeight || 168;
    const gap = 16;
    let cx = sx + (sw - cw) / 2;
    let cy = sy + sh + gap;
    if (step.place === 'top') {
      cy = sy - ch - gap;
    } else if (step.place === 'left') {
      cx = sx - cw - gap;
      cy = sy + Math.min(84, Math.max(12, (sh - ch) / 3));
    } else if (step.place === 'bottom' && sy + sh + gap + ch > window.innerHeight - 12) {
      cy = sy + sh - ch - 18;
    }
    cx = Math.max(14, Math.min(window.innerWidth - cw - 14, cx));
    cy = Math.max(14, Math.min(window.innerHeight - ch - 14, cy));
    card.style.left = `${cx}px`;
    card.style.top = `${cy}px`;
  }

  let tourSavedInspectorTab = null;

  function renderTourStep() {
    const steps = tourSteps();
    const step = steps[tourIndex];
    if (!step) return;
    if (step.inspectorTab && inspectorTab !== step.inspectorTab) {
      setInspectorTab(step.inspectorTab);
    }
    $('tour-step-badge').textContent = `${String(tourIndex + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`;
    $('tour-title').textContent = step.title;
    $('tour-body').textContent = step.body;
    $('tour-prev').hidden = tourIndex === 0;
    $('tour-next').textContent = tourIndex === steps.length - 1 ? tr('tourDone') : tr('tourNext');
    $('tour-dots').innerHTML = steps.map((_, idx) => `<span class="tour-dot ${idx === tourIndex ? 'active' : ''}"></span>`).join('');
    requestAnimationFrame(positionTour);
  }

  function startTour(index = 0) {
    closeWelcome();
    setSettingsOpen(false);
    if (currentView !== 'studio') setView('studio');
    if (tourSavedInspectorTab === null) tourSavedInspectorTab = inspectorTab;
    tourIndex = index;
    $('tour-layer').hidden = false;
    requestAnimationFrame(() => {
      $('tour-layer').classList.add('visible');
      renderTourStep();
      $('tour-next').focus();
    });
  }

  async function finishOnboarding() {
    closeWelcome();
    if (tourIndex >= 0) {
      tourIndex = -1;
      $('tour-layer').classList.remove('visible');
      $('tour-layer').hidden = true;
    }
    if (tourSavedInspectorTab !== null) {
      setInspectorTab(tourSavedInspectorTab);
      tourSavedInspectorTab = null;
    }
    if (state && !state.onboardingDone) {
      state.onboardingDone = true;
      await call('set_onboarding_done', true);
    }
  }

  async function chooseItem(id, recordUndo = true) {
    if (!window.pywebview?.api || !state) return;
    if (recordUndo && state.selected !== id) pushUndo();
    const seq = ++selectSeq;
    const previous = state.selected;
    const photoGen = state.photoGen ?? 0;
    const cachedTable = lutTableCache.get(id);
    const cachedSrc = previewCache.get(`${photoGen}:${id}`);
    const localItem = state.items.find(entry => entry.id === id);

    state.selected = id;
    saveActiveRecipe();
    syncActiveClasses(id);
    if (currentView === 'library') setView('studio');
    if (localItem && (cachedTable || cachedSrc || !hasPhoto())) {
      const optimisticDoc = {
        title: localItem.name,
        displayName: localItem.name,
        source: localItem.source,
        target: localItem.source === 'CUBE' ? 'XMP' : 'CUBE',
        size: localItem.size,
        filename: localItem.filename,
      };
      state.document = optimisticDoc;
      if (cachedSrc) state.processed = cachedSrc;
      updateInspectorAndCompare(optimisticDoc, cachedTable, cachedSrc, previous);
    }

    try {
      const response = await window.pywebview.api.select(id, true, useGpu);
      if (seq !== selectSeq) return;
      if (!response?.ok) throw new Error(response?.error || tr('operationFailed'));
      const delta = response.data;
      state.selected = delta.selected;
      state.document = delta.document;
      if (delta.lutTable) lutTableCache.set(delta.selected, delta.lutTable);
      if (delta.processed) {
        state.processed = delta.processed;
        previewCache.set(`${delta.photoGen ?? photoGen}:${delta.selected}`, delta.processed);
      }
      if (delta.photoGen !== undefined) state.photoGen = delta.photoGen;
      saveActiveRecipe();
      updateInspectorAndCompare(delta.document, delta.lutTable || lutTableCache.get(delta.selected), delta.processed, previous);
      renderRecent();
      renderPhotoStrip();
      syncActiveClasses(delta.selected);
    } catch (error) {
      if (seq === selectSeq) toast(error.message || String(error), true);
    }
  }

  async function selectBatchPhoto(photoId, switchToStudio = false) {
    if (!state) return;
    if (photoId === state.activePhotoId) {
      if (switchToStudio) setView('studio');
      return;
    }
    saveActiveRecipe();
    const data = await call('select_photo', photoId);
    if (!data) return;
    state.activePhotoId = data.activePhotoId;
    state.photoName = data.photoName;
    state.photoGen = data.photoGen;
    state.original = data.original;
    state.processed = data.processed;
    state.photos = data.photos;
    renderedPhotoGen = data.photoGen;
    resetZoom();
    $('original-image').src = data.original;

    const saved = photoRecipes.get(photoId);
    if (saved) {
      currentParams = {...DEFAULT_PARAMS, ...saved.params};
      if (saved.lutId && saved.lutId !== state.selected) {
        await chooseItem(saved.lutId, false);
      } else {
        syncSlidersFromParams();
        updateCompareSurface(state.document, lutTableCache.get(state.selected), data.processed);
      }
    } else {
      photoRecipes.set(photoId, {lutId: state.selected, params: {...currentParams}});
      syncSlidersFromParams();
      updateCompareSurface(state.document, lutTableCache.get(state.selected), data.processed);
    }
    updatePhotoBatchActions();
    renderPhotoStrip();
    if (switchToStudio) setView('studio');
    else if (currentView === 'photos') renderPhotoLibrary();
  }

  async function removePhotosAction(photoIds) {
    const ids = Array.isArray(photoIds) ? photoIds : [photoIds];
    if (!ids.length) return;
    const data = await call('remove_photos', ids);
    if (!data) return;
    ids.forEach(id => { photoRecipes.delete(id); checkedPhotoIds.delete(id); });
    if (data.items) {
      render(data);
    } else {
      state.activePhotoId = data.activePhotoId;
      state.photoName = data.photoName;
      state.photoGen = data.photoGen;
      state.original = data.original;
      state.processed = data.processed;
      state.photos = data.photos;
      renderedPhotoGen = data.photoGen;
      resetZoom();
      if (data.original) $('original-image').src = data.original;
      else $('original-image').removeAttribute('src');
      updatePhotoBatchActions();
      renderPhotoStrip();
      updateCompareSurface(state.document, lutTableCache.get(state.selected), data.processed);
      if (currentView === 'photos') renderPhotoLibrary();
    }
    toast(tr('photosRemovedToast', {count: ids.length}));
  }

  function handleImportedPhotos(data, fromFolder = false) {
    if (!data || data.cancelled) return;
    const existingIds = new Set(photoRecipes.keys());
    (data.photos || []).forEach(photo => {
      if (!existingIds.has(photo.id)) {
        photoRecipes.set(photo.id, {lutId: data.selected, params: {...currentParams}});
      }
    });
    render(data);
    const added = data.addedCount || 0;
    if (added > 1 || (fromFolder && added >= 1 && (data.photos || []).length > 1)) {
      setView('photos');
      toast(tr('photosBatchAddedToast', {count: added}));
    } else if (added === 1) {
      setView('studio');
      toast(tr('photosAddedToast', {count: 1}));
    }
  }

  async function importPhotos() {
    const data = await call('import_photos', true);
    handleImportedPhotos(data, false);
  }

  async function importPhotoFolder() {
    const data = await call('import_photo_folder');
    handleImportedPhotos(data, true);
  }

  function syncRecipeToPhotos(targetIds) {
    const photos = state?.photos || [];
    const targets = targetIds && targetIds.length ? photos.filter(p => targetIds.includes(p.id)) : photos;
    if (!targets.length) return;
    saveActiveRecipe();
    targets.forEach(photo => {
      photoRecipes.set(photo.id, {lutId: state.selected, params: {...currentParams}});
    });
    renderPhotoStrip();
    if (currentView === 'photos') renderPhotoLibrary();
    toast(targetIds && targetIds.length ? tr('batchAppliedToast', {count: targets.length}) : tr('syncedToast', {count: targets.length}));
  }

  async function undoLastGrade() {
    if (!undoStack.length) return;
    redoStack.push({lutId: state?.selected || null, params: {...currentParams}});
    const prev = undoStack.pop();
    syncHistoryButtons();
    currentParams = {...DEFAULT_PARAMS, ...prev.params};
    if (prev.lutId && prev.lutId !== state?.selected) {
      await chooseItem(prev.lutId, false);
    } else if (!prev.lutId && state?.selected) {
      const res = await call('clear_lut');
      if (res) { state.selected = null; state.document = null; state.processed = res.processed; }
      saveActiveRecipe();
      syncSlidersFromParams();
      updateInspectorAndCompare(null, null, state?.processed, null);
      syncActiveClasses(null);
    } else {
      saveActiveRecipe();
      syncSlidersFromParams();
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    }
    toast(tr('undoneToast'));
  }

  async function redoLastGrade() {
    if (!redoStack.length) return;
    undoStack.push({lutId: state?.selected || null, params: {...currentParams}});
    const next = redoStack.pop();
    syncHistoryButtons();
    currentParams = {...DEFAULT_PARAMS, ...next.params};
    if (next.lutId && next.lutId !== state?.selected) {
      await chooseItem(next.lutId, false);
    } else if (!next.lutId && state?.selected) {
      const res = await call('clear_lut');
      if (res) { state.selected = null; state.document = null; state.processed = res.processed; }
      saveActiveRecipe();
      syncSlidersFromParams();
      updateInspectorAndCompare(null, null, state?.processed, null);
      syncActiveClasses(null);
    } else {
      saveActiveRecipe();
      syncSlidersFromParams();
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    }
    toast(tr('redoneToast'));
  }

  async function copyPhotoClipboardAction() {
    if (!hasPhoto()) return;
    saveActiveRecipe();
    const res = await call('copy_photo_clipboard', currentParams, state.selected || '');
    if (res) toast(tr('copiedClipToast'));
  }

  async function bakeRecipeLutAction(targetFmt) {
    saveActiveRecipe();
    const size = Number($('output-size').value) || 32;
    const baseTitle = state?.document?.displayName ? `${state.document.displayName}_Custom` : 'Custom_Grade';
    const res = await call('export_recipe_lut', currentParams, targetFmt, size, state?.selected || '', baseTitle, $('group').value, $('description').value);
    if (!res || res.cancelled) return;
    const updated = await call('state');
    if (updated) {
      state.history = updated.history;
      $('history-count').textContent = String(state.history.length);
      $('history-count').hidden = state.history.length === 0;
      if (currentView === 'history') renderHistory();
    }
    toast(tr('bakedLutToast', {name: res.filename, size: res.size}), false,
      res.path ? {label: tr('openFolder'), onClick: () => call('open_folder', res.path)} : null);
  }

  async function clearLutAction() {
    if (!state) return;
    pushUndo();
    const res = await call('clear_lut');
    if (!res) return;
    state.selected = null;
    state.document = null;
    state.processed = res.processed;
    saveActiveRecipe();
    updateInspectorAndCompare(null, null, res.processed, state.selected);
    syncActiveClasses(null);
    renderPhotoStrip();
  }

  async function applySavedRecipe(recipeId) {
    const rec = (state?.recipes || []).find(r => r.id === recipeId);
    if (!rec) return;
    pushUndo();
    currentParams = {...DEFAULT_PARAMS, ...rec.params};
    if (rec.lutId && state.items.some(i => i.id === rec.lutId)) {
      await chooseItem(rec.lutId, false);
    } else if (!rec.lutId && state.selected) {
      await clearLutAction();
    } else {
      saveActiveRecipe();
      syncSlidersFromParams();
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    }
    toast(tr('recipeAppliedToast', {name: rec.name}));
  }

  async function batchConvertLutsAction() {
    const size = Number($('output-size').value) || 16;
    const res = await call('batch_convert_luts', size, $('group').value, $('description').value);
    if (!res || res.cancelled) return;
    const updated = await call('state');
    if (updated) {
      state.history = updated.history;
      $('history-count').textContent = String(state.history.length);
      $('history-count').hidden = state.history.length === 0;
      if (currentView === 'history') renderHistory();
    }
    toast(tr('batchConvertToast', {count: res.count}), false,
      res.folder ? {label: tr('openFolder'), onClick: () => call('open_folder', res.folder)} : null);
  }

  async function exportSinglePhoto() {
    if (!hasPhoto()) return;
    saveActiveRecipe();
    const exportedLutId = state.selected || '';
    const res = await call('export_photo', currentParams, photoFormat, null, exportedLutId);
    if (!res || res.cancelled) return;
    if (exportedLutId) recordExportedLut(exportedLutId);
    const updated = await call('state');
    if (updated) {
      state.history = updated.history;
      $('history-count').textContent = String(state.history.length);
      $('history-count').hidden = state.history.length === 0;
      if (currentView === 'history') renderHistory();
    }
    toast(tr('photoExportedToast', {name: res.filename}), false,
      res.path ? {label: tr('openFolder'), onClick: () => call('open_folder', res.path)} : null);
  }

  async function exportBatchPhotosAction(photoIds = null) {
    if (!state?.photos?.length) return;
    saveActiveRecipe();
    const recipes = state.photos.map(photo => {
      const rec = photoRecipes.get(photo.id) || {lutId: state.selected, params: {...currentParams}};
      return {photoId: photo.id, lutId: rec.lutId || '', params: rec.params};
    });
    const res = await call('export_batch', recipes, photoFormat, null, photoIds);
    if (!res || res.cancelled) return;
    const targetSet = photoIds ? new Set(photoIds) : null;
    const usedLuts = [...new Set(recipes.filter(r => (!targetSet || targetSet.has(r.photoId)) && r.lutId).map(r => r.lutId))];
    usedLuts.reverse().forEach(id => recordExportedLut(id));
    const updated = await call('state');
    if (updated) {
      state.history = updated.history;
      $('history-count').textContent = String(state.history.length);
      $('history-count').hidden = state.history.length === 0;
      if (currentView === 'history') renderHistory();
    }
    toast(tr('batchExportedToast', {count: res.count}), false,
      res.folder ? {label: tr('openFolder'), onClick: () => call('open_folder', res.folder)} : null);
  }

  async function updatePins(nextPins, messageKey) {
    const data = await call('set_pins', nextPins);
    if (data) {
      state.pins = data.pins;
      renderFilm();
      if (currentView === 'library') renderLibrary();
      if (pickerOpen) renderPicker();
      if (messageKey) toast(tr(messageKey));
    }
  }

  async function togglePin(itemId) {
    const pins = [...(state.pins || [])];
    const index = pins.indexOf(itemId);
    if (index >= 0) {
      pins.splice(index, 1);
      await updatePins(pins, 'unpinToast');
    } else {
      if (pins.length >= MAX_PINNED) { toast(tr('dockFull'), true); return; }
      pins.push(itemId);
      await updatePins(pins, 'pinToast');
    }
  }

  async function importLuts() {
    const count = state?.items.length || 0;
    const data = await call('import_luts');
    if (data) {
      render(data);
      if (data.items.length > count) {
        if (!pickerOpen) setView('studio');
        if (!hasPhoto()) setInspectorTab('convert');
        toast(tr('importedToast', {count: data.items.length - count}));
      }
    }
  }

  async function exportLut() {
    if (!state?.document) return;
    const exportedLutId = state.selected || '';
    const size = Number($('output-size').value);
    const result = await call('export', size, $('group').value, $('description').value);
    if (!result || result.cancelled) return;
    if (exportedLutId) recordExportedLut(exportedLutId);
    const updated = await call('state');
    if (updated) render(updated);
    toast(tr('exportToast', {name: result.filename, size: result.size}), false,
      result.path ? {label: tr('openFolder'), onClick: () => call('open_folder', result.path)} : null);
  }

  let gradeRafId = 0;
  function scheduleGradeRender() {
    if (gradeRafId) return;
    gradeRafId = requestAnimationFrame(() => {
      gradeRafId = 0;
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    });
  }

  /* Slider bindings */
  document.querySelectorAll('input[data-param]').forEach(input => {
    const key = input.dataset.param;
    const mult = Number(input.dataset.scale || 100);
    const onInput = () => {
      const intVal = Number(input.value);
      currentParams[key] = intVal / mult;
      const out = $(`val-${key}`);
      if (out) out.textContent = formatParamValue(key, intVal);
      updateSliderVisual(input);
      saveActiveRecipe();
      if (key === 'borderScale' || key === 'borderRadius' || key === 'frameFontScale') {
        updateFrameOverlay();
        requestAnimationFrame(() => { fitCompareStage(); renderFilmSprockets(); });
      } else if (key === 'straighten' || key === 'perspV' || key === 'perspH' || key === 'aspectStretch') {
        if (!geomRafId) {
          geomRafId = requestAnimationFrame(() => {
            geomRafId = 0;
            applyPhotoGeometry(true);
            fitCompareStage();
            if (cropEditMode) renderCropOverlay();
            updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
          });
        }
      } else {
        scheduleGradeRender();
      }
    };
    input.addEventListener('pointerdown', () => pushUndo());
    input.addEventListener('input', onInput);
    input.addEventListener('dblclick', () => {
      pushUndo();
      input.value = input.dataset.default || '0';
      onInput();
    });
    const lbl = input.closest('.slider-row')?.querySelector('label');
    if (lbl) lbl.addEventListener('dblclick', () => { pushUndo(); input.value = input.dataset.default || '0'; onInput(); });
  });

  /* 6-Band HSL band selector & H/S/L sliders */
  document.querySelectorAll('[data-hsl-band] button').forEach(btn => {
    btn.onclick = () => {
      hslActiveBand = btn.dataset.band;
      syncHslSliders();
    };
  });
  document.querySelectorAll('input[data-hsl-ch]').forEach(input => {
    const ch = input.dataset.hslCh;
    const onInput = () => {
      const key = `hsl${hslActiveBand}${ch}`;
      const intVal = Number(input.value);
      currentParams[key] = intVal / 100;
      const out = $(`val-hsl-${ch.toLowerCase()}`);
      if (out) out.textContent = intVal > 0 ? `+${intVal}` : String(intVal);
      updateSliderVisual(input);
      syncHslSliders();
      saveActiveRecipe();
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    };
    input.addEventListener('pointerdown', () => pushUndo());
    input.addEventListener('input', onInput);
    input.addEventListener('dblclick', () => { pushUndo(); input.value = '0'; onInput(); });
    const lbl = input.closest('.slider-row')?.querySelector('label');
    if (lbl) lbl.addEventListener('dblclick', () => { pushUndo(); input.value = '0'; onInput(); });
  });
  $('hsl-reset-band').onclick = () => {
    pushUndo();
    ['H', 'S', 'L'].forEach(ch => { currentParams[`hsl${hslActiveBand}${ch}`] = 0; });
    saveActiveRecipe();
    syncHslSliders();
    updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
  };

  /* Frame style, background, EXIF toggles, and custom text inputs */
  document.querySelectorAll('[data-border-style] button').forEach(btn => {
    btn.onclick = () => {
      const border = btn.dataset.border;
      if (currentParams.border === border) return;
      pushUndo();
      currentParams.border = border;
      saveActiveRecipe();
      syncSlidersFromParams();
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    };
  });
  document.querySelectorAll('[data-frame-bg] button').forEach(btn => {
    btn.onclick = () => {
      pushUndo();
      currentParams.frameBg = btn.dataset.bg;
      saveActiveRecipe();
      syncSlidersFromParams();
    };
  });
  document.querySelectorAll('[data-accent-dot] button').forEach(btn => {
    btn.onclick = () => {
      pushUndo();
      currentParams.accentDot = btn.dataset.dot;
      saveActiveRecipe();
      syncSlidersFromParams();
    };
  });
  document.querySelectorAll('[data-frame-toggle]').forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.frameToggle;
      pushUndo();
      currentParams[key] = !currentParams[key];
      saveActiveRecipe();
      syncSlidersFromParams();
    };
  });
  [['fc-input-camera','customCamera'], ['fc-input-specs','customSpecs'], ['fc-input-caption','customCaption']].forEach(([id, key]) => {
    $(id).addEventListener('input', () => {
      currentParams[key] = $(id).value;
      saveActiveRecipe();
      updateFrameOverlay();
    });
  });

  document.querySelectorAll('[data-camera-presets] button').forEach(btn => {
    btn.onclick = () => {
      pushUndo();
      currentParams.customCamera = btn.dataset.cam || '';
      currentParams.showCamera = true;
      saveActiveRecipe();
      syncSlidersFromParams();
    };
  });

  document.querySelectorAll('.fc-editable').forEach(el => {
    el.addEventListener('click', event => {
      event.stopPropagation();
      const targetId = el.dataset.focusField;
      setInspectorTab('grade');
      applyGradeCategory('frame');
      const input = targetId ? $(targetId) : null;
      if (input) {
        input.scrollIntoView({block: 'nearest', behavior: 'smooth'});
        setTimeout(() => { input.focus(); input.select(); }, 80);
      }
    });
  });

  /* Crop aspect ratio, interactive free-crop box, & 90-degree rotation bindings */
  function renderCropOverlay() {
    const box = $('crop-box');
    if (!box) return;
    box.style.left = `${(cropDraftBox.x * 100).toFixed(3)}%`;
    box.style.top = `${(cropDraftBox.y * 100).toFixed(3)}%`;
    box.style.width = `${(cropDraftBox.w * 100).toFixed(3)}%`;
    box.style.height = `${(cropDraftBox.h * 100).toFixed(3)}%`;
  }

  function makeCenteredBoxForRatio(aspectKey) {
    const ratio = CROP_RATIOS[aspectKey];
    const baseW = geomNaturalW || 1;
    const baseH = geomNaturalH || 1;
    if (!ratio || baseW <= 0 || baseH <= 0) return {x: 0, y: 0, w: 1, h: 1};
    const curRatio = baseW / baseH;
    if (curRatio > ratio) {
      const w = Math.max(0.05, Math.min(1, ratio / curRatio));
      return {x: (1 - w) / 2, y: 0, w, h: 1};
    }
    const h = Math.max(0.05, Math.min(1, curRatio / ratio));
    return {x: 0, y: (1 - h) / 2, w: 1, h};
  }

  function enterCropEditMode() {
    if (!hasPhoto()) return;
    cropEditMode = true;
    cropPreEditParams = {...currentParams};
    resetZoom(false);
    // Show full uncropped frame first so user drags over the whole image
    applyPhotoGeometry(true);
    fitCompareStage();
    const aspectKey = currentParams.cropAspect || 'free';
    const hasCustom = (currentParams.cropX || 0) > 1e-4 || (currentParams.cropY || 0) > 1e-4
      || Math.abs((currentParams.cropW ?? 1) - 1) > 1e-4 || Math.abs((currentParams.cropH ?? 1) - 1) > 1e-4;
    if (aspectKey === 'custom' || hasCustom) {
      cropDraftBox = {
        x: currentParams.cropX || 0,
        y: currentParams.cropY || 0,
        w: currentParams.cropW ?? 1,
        h: currentParams.cropH ?? 1,
      };
    } else {
      cropDraftBox = makeCenteredBoxForRatio(aspectKey);
    }
    renderCropOverlay();
    $('crop-overlay').hidden = false;
    $('divider').hidden = true;
    if ($('crop-box-toggle')) $('crop-box-toggle').classList.add('active');
    updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
  }

  function exitCropEditMode(apply) {
    if (!cropEditMode) return;
    cropEditMode = false;
    $('crop-overlay').hidden = true;
    $('divider').hidden = false;
    if ($('crop-box-toggle')) $('crop-box-toggle').classList.remove('active');
    if (apply) {
      pushUndo();
      currentParams.cropX = Math.max(0, Math.min(0.95, cropDraftBox.x));
      currentParams.cropY = Math.max(0, Math.min(0.95, cropDraftBox.y));
      currentParams.cropW = Math.max(0.05, Math.min(1 - currentParams.cropX, cropDraftBox.w));
      currentParams.cropH = Math.max(0.05, Math.min(1 - currentParams.cropY, cropDraftBox.h));
      const full = currentParams.cropX < 1e-3 && currentParams.cropY < 1e-3
        && currentParams.cropW > 0.999 && currentParams.cropH > 0.999;
      if (full && currentParams.cropAspect === 'custom') {
        currentParams.cropAspect = 'free';
      }
      saveActiveRecipe();
    } else if (cropPreEditParams) {
      currentParams = {...cropPreEditParams};
    }
    cropPreEditParams = null;
    syncSlidersFromParams();
    updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    renderPhotoStrip();
  }

  if ($('crop-box-toggle')) {
    $('crop-box-toggle').onclick = () => {
      if (!hasPhoto()) return;
      if (cropEditMode) exitCropEditMode(true);
      else enterCropEditMode();
    };
  }
  if ($('crop-reset-btn')) {
    $('crop-reset-btn').onclick = () => {
      cropDraftBox = {x: 0, y: 0, w: 1, h: 1};
      renderCropOverlay();
    };
  }
  if ($('crop-apply-btn')) {
    $('crop-apply-btn').onclick = () => exitCropEditMode(true);
  }

  // Drag-to-move & 8-handle resize inside #crop-overlay (with optional ratio lock)
  const cropOverlay = $('crop-overlay');
  if (cropOverlay) {
    cropOverlay.addEventListener('pointerdown', event => {
      if (!cropEditMode || event.target.closest('.crop-action-bar')) return;
      const handleEl = event.target.closest('.crop-handle');
      const boxEl = event.target.closest('#crop-box');
      if (!handleEl && !boxEl) return;
      event.preventDefault();
      event.stopPropagation();

      const mode = handleEl ? handleEl.dataset.handle : 'move';
      const rect = cropOverlay.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return;
      const startX = event.clientX;
      const startY = event.clientY;
      const startBox = {...cropDraftBox};
      const aspectKey = currentParams.cropAspect || 'free';
      const lockedRatio = CROP_RATIOS[aspectKey]; // null for 'free' / 'custom'
      // Convert ratio into normalized overlay coordinates
      const normRatio = lockedRatio ? (lockedRatio * (rect.height / rect.width)) : null;
      const minSize = 0.06;

      cropOverlay.setPointerCapture(event.pointerId);
      const onMove = e => {
        const dx = (e.clientX - startX) / rect.width;
        const dy = (e.clientY - startY) / rect.height;
        let {x, y, w, h} = startBox;
        if (mode === 'move') {
          x = Math.max(0, Math.min(1 - w, x + dx));
          y = Math.max(0, Math.min(1 - h, y + dy));
        } else {
          let l = x, t = y, r = x + w, b = y + h;
          if (mode.includes('w')) l = Math.max(0, Math.min(r - minSize, startBox.x + dx));
          if (mode.includes('e')) r = Math.min(1, Math.max(l + minSize, startBox.x + startBox.w + dx));
          if (mode.includes('n')) t = Math.max(0, Math.min(b - minSize, startBox.y + dy));
          if (mode.includes('s')) b = Math.min(1, Math.max(t + minSize, startBox.y + startBox.h + dy));
          if (normRatio) {
            const nw = r - l;
            const nh = b - t;
            if (mode === 'n' || mode === 's') {
              const targetW = nh * normRatio;
              const cx = (l + r) / 2;
              l = Math.max(0, cx - targetW / 2);
              r = Math.min(1, l + targetW);
              if (r >= 1) l = Math.max(0, 1 - targetW);
            } else if (mode === 'e' || mode === 'w') {
              const targetH = nw / normRatio;
              const cy = (t + b) / 2;
              t = Math.max(0, cy - targetH / 2);
              b = Math.min(1, t + targetH);
              if (b >= 1) t = Math.max(0, 1 - targetH);
            } else {
              let targetW = nw;
              let targetH = targetW / normRatio;
              if (targetH > nh) { targetH = nh; targetW = targetH * normRatio; }
              if (mode.includes('w')) l = r - targetW; else r = l + targetW;
              if (mode.includes('n')) t = b - targetH; else b = t + targetH;
            }
          }
          x = Math.max(0, l);
          y = Math.max(0, t);
          w = Math.max(minSize, Math.min(1 - x, r - x));
          h = Math.max(minSize, Math.min(1 - y, b - y));
        }
        cropDraftBox = {x, y, w, h};
        renderCropOverlay();
      };
      const onUp = () => {
        cropOverlay.removeEventListener('pointermove', onMove);
        cropOverlay.removeEventListener('pointerup', onUp);
        cropOverlay.removeEventListener('pointercancel', onUp);
      };
      cropOverlay.addEventListener('pointermove', onMove);
      cropOverlay.addEventListener('pointerup', onUp);
      cropOverlay.addEventListener('pointercancel', onUp);
    });
  }

  document.querySelectorAll('[data-crop-aspect] button').forEach(btn => {
    btn.onclick = () => {
      const next = btn.dataset.aspect;
      if (next === 'custom') {
        currentParams.cropAspect = 'custom';
        syncSlidersFromParams();
        if (hasPhoto() && !cropEditMode) enterCropEditMode();
        else if (cropEditMode) renderCropOverlay();
        return;
      }
      if (cropEditMode) {
        currentParams.cropAspect = next;
        cropDraftBox = makeCenteredBoxForRatio(next);
        renderCropOverlay();
        syncSlidersFromParams();
        return;
      }
      if (currentParams.cropAspect === next && (currentParams.cropX || 0) < 1e-4 && (currentParams.cropY || 0) < 1e-4 && Math.abs((currentParams.cropW ?? 1) - 1) < 1e-4 && Math.abs((currentParams.cropH ?? 1) - 1) < 1e-4) return;
      pushUndo();
      currentParams.cropAspect = next;
      currentParams.cropX = 0;
      currentParams.cropY = 0;
      currentParams.cropW = 1;
      currentParams.cropH = 1;
      saveActiveRecipe();
      syncSlidersFromParams();
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
      renderPhotoStrip();
    };
  });
  const rotateBy = delta => {
    if (!hasPhoto()) return;
    pushUndo();
    currentParams.rotate = (((currentParams.rotate || 0) + delta) % 360 + 360) % 360;
    saveActiveRecipe();
    syncSlidersFromParams();
    updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    renderPhotoStrip();
  };
  $('rotate-ccw').onclick = () => rotateBy(-90);
  $('rotate-cw').onclick = () => rotateBy(90);
  $('flip-h').onclick = () => {
    if (!hasPhoto()) return;
    pushUndo();
    currentParams.flipH = !currentParams.flipH;
    saveActiveRecipe();
    syncSlidersFromParams();
    updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
  };
  $('flip-v').onclick = () => {
    if (!hasPhoto()) return;
    pushUndo();
    currentParams.flipV = !currentParams.flipV;
    saveActiveRecipe();
    syncSlidersFromParams();
    updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
  };

  $('clear-lut-btn').onclick = clearLutAction;
  $('batch-convert-luts').onclick = batchConvertLutsAction;
  $('copy-photo-clip').onclick = copyPhotoClipboardAction;
  $('bake-grade-xmp').onclick = () => bakeRecipeLutAction('xmp');
  $('bake-grade-cube').onclick = () => bakeRecipeLutAction('cube');
  $('redo-grade').onclick = redoLastGrade;

  /* Saved Recipes UI */
  $('recipe-save-toggle').onclick = () => {
    const form = $('recipe-save-form');
    form.hidden = !form.hidden;
    if (!form.hidden) {
      const defName = state?.document?.displayName || 'Custom Look';
      $('recipe-name-input').value = defName;
      $('recipe-name-input').focus();
      $('recipe-name-input').select();
    }
  };
  const submitRecipe = async () => {
    const name = $('recipe-name-input').value.trim();
    if (!name) { $('recipe-name-input').focus(); return; }
    const recipes = await call('save_recipe', name, state?.selected || '', currentParams);
    if (recipes) {
      state.recipes = recipes;
      renderRecipes();
      $('recipe-save-form').hidden = true;
      toast(tr('recipeSavedToast', {name}));
    }
  };
  $('recipe-save-confirm').onclick = submitRecipe;
  $('recipe-name-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); submitRecipe(); }
    if (e.key === 'Escape') { $('recipe-save-form').hidden = true; }
  });

  /* Preferences bindings inside Settings panel */
  document.querySelectorAll('[data-pref] button').forEach(btn => {
    btn.onclick = async () => {
      const key = btn.parentElement.dataset.pref;
      let val = btn.dataset.value;
      if (key === 'keepExif' || key === 'autoCheckUpdates') val = val === 'true';
      if (key === 'exportMaxEdge') val = Number(val);
      const updated = await call('update_preferences', {[key]: val});
      if (updated) {
        state.preferences = updated;
        applyPreferences();
        toast(tr('settingsSaved'));
      }
    };
  });
  $('pref-quality').addEventListener('input', () => {
    $('pref-quality-val').textContent = `${$('pref-quality').value}%`;
  });
  $('pref-quality').addEventListener('change', async () => {
    const updated = await call('update_preferences', {exportQuality: Number($('pref-quality').value)});
    if (updated) { state.preferences = updated; applyPreferences(); toast(tr('settingsSaved')); }
  });
  let sigTimer = 0;
  $('pref-signature').addEventListener('input', () => {
    clearTimeout(sigTimer);
    sigTimer = setTimeout(async () => {
      const updated = await call('update_preferences', {defaultSignature: $('pref-signature').value});
      if (updated) {
        state.preferences = updated;
        updateFrameOverlay();
      }
    }, 320);
  });
  $('reset-layout-btn').onclick = () => {
    manualStageBg = null;
    try {
      localStorage.removeItem('studio_dock_h');
      localStorage.removeItem('studio_dock_tray_h');
      localStorage.removeItem('studio_dock_collapsed');
      localStorage.removeItem('studio_sidebar_collapsed');
      localStorage.removeItem('studio_inspector_w');
      localStorage.removeItem('studio_stage_bg_v2');
    } catch (_) {}
    setSidebarCollapsed(false, false);
    setDockCollapsed(false);
    setDockHeight(null);
    setInspectorWidth(296);
    setFocusCanvas(false);
    syncStageBgWithTheme();
    setSettingsOpen(false);
    toast(tr('layoutResetToast'));
  };

  /* Stage backdrop (honest Light / Neutral / Dark synced with theme by default), zoom stepper, focus canvas */
  let manualStageBg = null;
  try {
    const savedBg = localStorage.getItem('studio_stage_bg_v2');
    if (savedBg && ['light','neutral','dark'].includes(savedBg)) manualStageBg = savedBg;
  } catch (_) {}

  function setStageBg(mode, userPicked = false) {
    const resolved = ['light','neutral','dark'].includes(mode) ? mode : 'light';
    const vpEl = $('compare-viewport');
    vpEl.dataset.stageBg = resolved;
    document.querySelectorAll('[data-stage-bg] button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sbg === resolved);
    });
    if (userPicked) {
      manualStageBg = resolved;
      try { localStorage.setItem('studio_stage_bg_v2', resolved); } catch (_) {}
    }
  }
  function syncStageBgWithTheme() {
    const isDark = (state?.settings?.theme || document.documentElement.dataset.theme) === 'dark';
    setStageBg(isDark ? 'dark' : 'light', false);
  }
  document.querySelectorAll('[data-stage-bg] button').forEach(btn => {
    btn.onclick = () => setStageBg(btn.dataset.sbg, true);
  });
  syncStageBgWithTheme();

  /* Native Drag-and-Drop visual overlay + pywebview native drop handler */
  let dropDepth = 0;
  const dropOverlay = $('drop-overlay');
  const setDropVisible = show => {
    dropOverlay.hidden = !show;
    requestAnimationFrame(() => dropOverlay.classList.toggle('visible', show));
  };
  window.addEventListener('dragenter', event => {
    if (flipDrag || !event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dropDepth += 1;
    setDropVisible(true);
  });
  window.addEventListener('dragover', event => {
    if (flipDrag || !event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', event => {
    if (flipDrag) return;
    dropDepth = Math.max(0, dropDepth - 1);
    if (dropDepth === 0) setDropVisible(false);
  });
  window.addEventListener('drop', event => {
    dropDepth = 0;
    setDropVisible(false);
    if (event.dataTransfer?.types?.includes('Files')) event.preventDefault();
  });

  window.__onNativeDrop = response => {
    dropDepth = 0;
    setDropVisible(false);
    if (!response) return;
    if (!response.ok) {
      toast(response.error || tr('operationFailed'), true);
      return;
    }
    const data = response.data;
    if (!data || data.cancelled) return;
    const photosAdded = data.addedCount || 0;
    const lutsAdded = data.lutsAdded || 0;
    const existingIds = new Set(photoRecipes.keys());
    (data.photos || []).forEach(photo => {
      if (!existingIds.has(photo.id)) {
        photoRecipes.set(photo.id, {lutId: data.selected, params: {...currentParams}});
      }
    });
    render(data);
    if (photosAdded > 1 || (data.fromFolder && photosAdded >= 1 && (data.photos || []).length > 1)) {
      setView('photos');
      setInspectorTab('grade');
    } else if (photosAdded === 1) {
      setView('studio');
      setInspectorTab('grade');
    } else if (lutsAdded > 0) {
      setView('studio');
      if (!hasPhoto()) setInspectorTab('convert');
    }
    const parts = [];
    if (photosAdded > 0) parts.push(tr('photosAddedToast', {count: photosAdded}));
    if (lutsAdded > 0) parts.push(tr('importedToast', {count: lutsAdded}));
    if (parts.length) toast(parts.join(' · '));
  };

  let dockCollapseTimer = 0;
  function setDockLevel(level, persist = true) {
    const dock = $('film-dock');
    const next = (level === 'collapsed' || level === 'expanded') ? level : 'compact';
    const prev = dockLevel;
    const animate = prev !== next && !document.body.classList.contains('is-resizing')
      && document.documentElement.dataset.motion !== 'off';
    dockLevel = next;
    if (next !== 'expanded') customDockTrayH = null;
    if (animate) document.body.classList.add('is-dock-toggling');
    dock.dataset.level = next;
    dock.classList.toggle('is-collapsed', next === 'collapsed');
    if ($('dock-collapse-toggle')) $('dock-collapse-toggle').setAttribute('aria-expanded', String(next !== 'collapsed'));
    if ($('dock-expand-toggle')) {
      $('dock-expand-toggle').classList.toggle('active', next === 'expanded');
      $('dock-expand-toggle').setAttribute('aria-expanded', String(next === 'expanded'));
    }
    if (persist) {
      try {
        localStorage.setItem('studio_dock_level', next);
        localStorage.setItem('studio_dock_collapsed', next === 'collapsed' ? '1' : '0');
        if (next !== 'expanded') localStorage.removeItem('studio_dock_tray_h');
      } catch (_) {}
    }
    if (next !== 'collapsed') syncDockTrayHeight();
    const syncAfter = () => {
      document.body.classList.remove('is-dock-toggling');
      fitCompareStage();
      renderFilmSprockets();
      if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
    };
    clearTimeout(dockCollapseTimer);
    if (animate) dockCollapseTimer = setTimeout(syncAfter, 220);
    else requestAnimationFrame(syncAfter);
  }

  function setDockCollapsed(collapsed) {
    setDockLevel(collapsed ? 'collapsed' : 'compact');
  }

  function setDockHeight(trayPx, persist = true) {
    if (trayPx === null || trayPx === undefined) {
      customDockTrayH = null;
      if (persist) { try { localStorage.removeItem('studio_dock_tray_h'); } catch (_) {} }
      setDockLevel('compact', persist);
      return;
    }
    const oneRowH = measureOneRowDockHeight();
    const maxH = Math.max(oneRowH + 40, Math.min(380, Math.round(window.innerHeight * 0.44)));
    customDockTrayH = Math.max(oneRowH, Math.min(maxH, Math.round(trayPx)));
    const nextLevel = customDockTrayH > oneRowH + 20 ? 'expanded' : 'compact';
    dockLevel = nextLevel;
    const dock = $('film-dock');
    dock.dataset.level = nextLevel;
    dock.classList.toggle('is-collapsed', false);
    if ($('dock-expand-toggle')) {
      $('dock-expand-toggle').classList.toggle('active', nextLevel === 'expanded');
      $('dock-expand-toggle').setAttribute('aria-expanded', String(nextLevel === 'expanded'));
    }
    if (persist) { try { localStorage.setItem('studio_dock_tray_h', String(customDockTrayH)); } catch (_) {} }
    syncDockTrayHeight();
    if (persist) {
      requestAnimationFrame(() => {
        fitCompareStage();
        renderFilmSprockets();
        if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
      });
    }
  }

  $('dock-collapse-toggle').onclick = e => {
    e.stopPropagation();
    setDockLevel(dockLevel === 'collapsed' ? 'compact' : 'collapsed');
  };
  if ($('dock-expand-toggle')) {
    $('dock-expand-toggle').onclick = e => {
      e.stopPropagation();
      setDockLevel(dockLevel === 'expanded' ? 'compact' : 'expanded');
    };
  }
  document.querySelector('#film-dock .film-heading')?.addEventListener('click', () => {
    if (dockLevel === 'collapsed') setDockLevel('compact');
  });
  try {
    const savedLevel = localStorage.getItem('studio_dock_level');
    const savedTrayH = Number(localStorage.getItem('studio_dock_tray_h'));
    if (savedTrayH >= 110 && savedTrayH <= 380) customDockTrayH = savedTrayH;
    if (savedLevel === 'collapsed' || savedLevel === 'expanded' || savedLevel === 'compact') {
      setDockLevel(savedLevel, false);
    } else if (localStorage.getItem('studio_dock_collapsed') === '1') {
      setDockLevel('collapsed', false);
    } else {
      setDockLevel('compact', false);
    }
  } catch (_) { setDockLevel('compact', false); }

  const dockResizer = $('dock-resizer');
  dockResizer.addEventListener('pointerdown', event => {
    event.preventDefault();
    const dock = $('film-dock');
    const startedCollapsed = dock.classList.contains('is-collapsed');
    const startY = event.clientY;
    const startH = startedCollapsed ? 0 : ($('film-strip-wrap').getBoundingClientRect().height || measureOneRowDockHeight());
    let pendingH = null;
    let rafId = 0;
    dockResizer.setPointerCapture(event.pointerId);
    dockResizer.classList.add('active');
    document.body.classList.add('is-resizing', 'is-resizing-v');
    const flushDrag = () => {
      rafId = 0;
      if (pendingH === null) return;
      const nextH = pendingH;
      pendingH = null;
      if (nextH < 48) {
        if (dockLevel !== 'collapsed') setDockLevel('collapsed', false);
        return;
      }
      setDockHeight(nextH, false);
    };
    const onMove = e => {
      pendingH = startH + (startY - e.clientY);
      if (!rafId) rafId = requestAnimationFrame(flushDrag);
    };
    const onUp = () => {
      if (rafId) { cancelAnimationFrame(rafId); flushDrag(); }
      try {
        localStorage.setItem('studio_dock_level', dockLevel);
        localStorage.setItem('studio_dock_collapsed', dockLevel === 'collapsed' ? '1' : '0');
        if (dockLevel === 'expanded' && customDockTrayH !== null) {
          localStorage.setItem('studio_dock_tray_h', String(customDockTrayH));
        } else {
          localStorage.removeItem('studio_dock_tray_h');
        }
      } catch (_) {}
      dockResizer.classList.remove('active');
      document.body.classList.remove('is-resizing', 'is-resizing-v');
      dockResizer.removeEventListener('pointermove', onMove);
      dockResizer.removeEventListener('pointerup', onUp);
      dockResizer.removeEventListener('pointercancel', onUp);
      requestAnimationFrame(() => {
        fitCompareStage();
        renderFilmSprockets();
        if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
      });
    };
    dockResizer.addEventListener('pointermove', onMove);
    dockResizer.addEventListener('pointerup', onUp);
    dockResizer.addEventListener('pointercancel', onUp);
  });
  dockResizer.addEventListener('dblclick', () => {
    setDockLevel('compact');
  });

  function setInspectorWidth(px, persist = true) {
    const clamped = Math.max(248, Math.min(420, Math.round(px)));
    document.documentElement.style.setProperty('--inspector-w', `${clamped}px`);
    if (persist) {
      try { localStorage.setItem('studio_inspector_w', String(clamped)); } catch (_) {}
      requestAnimationFrame(() => {
        fitCompareStage();
        renderFilmSprockets();
        if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
      });
    }
    return clamped;
  }
  try {
    const savedInsW = Number(localStorage.getItem('studio_inspector_w'));
    if (savedInsW >= 248 && savedInsW <= 420) document.documentElement.style.setProperty('--inspector-w', `${savedInsW}px`);
  } catch (_) {}

  const inspResizer = $('inspector-resizer');
  inspResizer.addEventListener('pointerdown', event => {
    event.preventDefault();
    const startX = event.clientX;
    const startW = $('inspector-panel').getBoundingClientRect().width || 296;
    let lastW = startW;
    let pendingW = null;
    let rafId = 0;
    inspResizer.setPointerCapture(event.pointerId);
    inspResizer.classList.add('active');
    document.body.classList.add('is-resizing', 'is-resizing-h');
    const flushW = () => {
      rafId = 0;
      if (pendingW === null) return;
      lastW = setInspectorWidth(pendingW, false);
      pendingW = null;
    };
    const onMove = e => {
      pendingW = startW + (startX - e.clientX);
      if (!rafId) rafId = requestAnimationFrame(flushW);
    };
    const onUp = () => {
      if (rafId) { cancelAnimationFrame(rafId); flushW(); }
      try { localStorage.setItem('studio_inspector_w', String(lastW)); } catch (_) {}
      inspResizer.classList.remove('active');
      document.body.classList.remove('is-resizing', 'is-resizing-h');
      inspResizer.removeEventListener('pointermove', onMove);
      inspResizer.removeEventListener('pointerup', onUp);
      inspResizer.removeEventListener('pointercancel', onUp);
      requestAnimationFrame(() => {
        fitCompareStage();
        renderFilmSprockets();
        if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
      });
    };
    inspResizer.addEventListener('pointermove', onMove);
    inspResizer.addEventListener('pointerup', onUp);
    inspResizer.addEventListener('pointercancel', onUp);
  });
  inspResizer.addEventListener('dblclick', () => setInspectorWidth(296));

  let sidebarSyncTimer = 0;
  function setSidebarCollapsed(collapsed, persist = true) {
    const next = Boolean(collapsed);
    const prev = document.body.classList.contains('sidebar-collapsed');
    const changed = next !== prev;
    const wrap = $('film-strip-wrap');
    const canAnimate = changed && window.innerWidth > 1200 && document.documentElement.dataset.motion !== 'off';
    const predictedWrapW = (canAnimate && wrap)
      ? Math.max(200, wrap.clientWidth + (next ? 124 : -124))
      : null;
    if (canAnimate) document.body.classList.add('is-sidebar-animating');
    document.body.classList.toggle('sidebar-collapsed', next);
    const btn = $('sidebar-toggle');
    if (btn) {
      btn.classList.toggle('active', next);
      btn.setAttribute('aria-pressed', String(next));
    }
    if (persist) {
      try { localStorage.setItem('studio_sidebar_collapsed', next ? '1' : '0'); } catch (_) {}
    }
    if (predictedWrapW !== null) {
      syncDockTrayHeight(predictedWrapW);
    }
    clearTimeout(sidebarSyncTimer);
    if (canAnimate) {
      sidebarSyncTimer = setTimeout(() => {
        // Sync the real tray height while the height transition is still
        // active, then drop the animating class once it has settled, so
        // any residual pixel difference eases instead of snapping.
        syncDockTrayHeight();
        fitCompareStage();
        renderFilmSprockets();
        syncAllGliders(true);
        sidebarSyncTimer = setTimeout(() => {
          document.body.classList.remove('is-sidebar-animating');
        }, 260);
      }, 250);
    } else {
      requestAnimationFrame(() => {
        document.body.classList.remove('is-sidebar-animating');
        fitCompareStage();
        renderFilmSprockets();
        syncDockTrayHeight();
        syncAllGliders(true);
      });
    }
  }
  if ($('sidebar-toggle')) {
    $('sidebar-toggle').onclick = () => setSidebarCollapsed(!document.body.classList.contains('sidebar-collapsed'));
  }
  try {
    if (localStorage.getItem('studio_sidebar_collapsed') === '1') setSidebarCollapsed(true, false);
  } catch (_) {}

  function setFocusCanvas(active) {
    document.body.classList.toggle('focus-canvas', active);
    $('focus-canvas-toggle').classList.toggle('active', active);
    $('focus-canvas-toggle').setAttribute('aria-pressed', String(active));
    requestAnimationFrame(() => { fitCompareStage(); renderFilmSprockets(); });
  }
  $('focus-canvas-toggle').onclick = () => setFocusCanvas(!document.body.classList.contains('focus-canvas'));

  $('zoom-out').onclick = () => {
    if (!hasPhoto()) return;
    zoom = Math.max(0.5, Math.round((zoom - 0.25) * 100) / 100);
    applyZoomTransform(true);
  };
  $('zoom-in').onclick = () => {
    if (!hasPhoto()) return;
    zoom = Math.min(4, Math.round((zoom + 0.25) * 100) / 100);
    applyZoomTransform(true);
  };

  document.querySelectorAll('[data-grade-cat] button').forEach(btn => {
    btn.onclick = () => applyGradeCategory(btn.dataset.cat);
  });

  document.querySelectorAll('[data-preview-mode] button').forEach(btn => {
    btn.onclick = () => setPreviewMode(btn.dataset.mode);
  });

  const peekBtn = $('peek-original');
  const startPeek = () => {
    if (!hasPhoto()) return;
    if (savedSplitBeforePeek === null) {
      savedSplitBeforePeek = split;
      peekBtn.classList.add('active');
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    }
  };
  const endPeek = () => {
    if (savedSplitBeforePeek !== null) {
      savedSplitBeforePeek = null;
      peekBtn.classList.remove('active');
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    }
  };
  peekBtn.addEventListener('pointerdown', startPeek);
  peekBtn.addEventListener('pointerup', endPeek);
  peekBtn.addEventListener('pointerleave', endPeek);
  peekBtn.addEventListener('pointercancel', endPeek);

  $('zoom-toggle').onclick = () => {
    if (!hasPhoto()) return;
    zoom = Math.abs(zoom - 1) > 0.05 ? 1 : 2;
    panX = 0; panY = 0;
    applyZoomTransform(true);
  };

  const vp = $('compare-viewport');
  vp.addEventListener('wheel', event => {
    if (currentView !== 'studio' || !hasPhoto()) return;
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
    zoom = Math.max(0.5, Math.min(4, zoom * factor));
    if (!panRafId) {
      panRafId = requestAnimationFrame(() => { panRafId = 0; applyZoomTransform(false); });
    }
  }, {passive: false});
  vp.addEventListener('dblclick', event => {
    if (!hasPhoto() || event.target.closest('.divider-handle')) return;
    if (zoom > 1.05) resetZoom(true);
    else { zoom = 2; applyZoomTransform(true); }
  });
  vp.addEventListener('pointerdown', event => {
    if (zoom <= 1.01 || !hasPhoto()) return;
    if (previewMode === 'split' && event.target.closest('#compare') && Math.abs(event.clientX - $('divider').getBoundingClientRect().left) < 18) return;
    isPanning = true;
    panOrigin = {x: event.clientX - panX, y: event.clientY - panY};
    vp.setPointerCapture(event.pointerId);
    vp.classList.add('is-panning');
  });
  vp.addEventListener('pointermove', event => {
    if (!isPanning || !panOrigin) return;
    panX = event.clientX - panOrigin.x;
    panY = event.clientY - panOrigin.y;
    if (!panRafId) {
      panRafId = requestAnimationFrame(() => { panRafId = 0; applyZoomTransform(false); });
    }
  });
  const stopPan = () => { isPanning = false; panOrigin = null; vp.classList.remove('is-panning'); };
  vp.addEventListener('pointerup', stopPan);
  vp.addEventListener('pointercancel', stopPan);

  $('auto-grade').onclick = async () => {
    if (!hasPhoto()) return;
    const data = await call('auto_grade', currentParams);
    if (!data || !data.params) return;
    pushUndo();
    currentParams = {...DEFAULT_PARAMS, ...data.params};
    saveActiveRecipe();
    syncSlidersFromParams();
    updateCompareSurface(state.document, lutTableCache.get(state.selected), state.processed);
    renderPhotoStrip();
    const tagMap = messages[language()].autoTagMap || {};
    const summary = (data.tags || []).map(tag => tagMap[tag] || tag).join(' · ');
    toast(tr('autoDoneToast', {summary}));
  };
  $('undo-grade').onclick = undoLastGrade;
  $('copy-grade').onclick = () => {
    copiedRecipe = {lutId: state?.selected || null, params: {...currentParams}};
    $('paste-grade').disabled = false;
    toast(tr('copiedToast'));
  };
  $('paste-grade').onclick = async () => {
    if (!copiedRecipe) return;
    pushUndo();
    currentParams = {...DEFAULT_PARAMS, ...copiedRecipe.params};
    if (copiedRecipe.lutId && copiedRecipe.lutId !== state?.selected) {
      await chooseItem(copiedRecipe.lutId, false);
    } else {
      saveActiveRecipe();
      syncSlidersFromParams();
      updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    }
    toast(tr('pastedToast'));
  };
  $('reset-grade').onclick = () => {
    pushUndo();
    currentParams = {...DEFAULT_PARAMS};
    saveActiveRecipe();
    syncSlidersFromParams();
    updateCompareSurface(state?.document, lutTableCache.get(state?.selected), state?.processed);
    renderPhotoStrip();
    toast(tr('resetGradeToast'));
  };

  document.querySelectorAll('.inspector-tab').forEach(btn => {
    btn.onclick = () => {
      userPickedInspectorTab = true;
      setInspectorTab(btn.dataset.inspector);
    };
  });
  document.querySelectorAll('[data-photo-fmt] button').forEach(btn => {
    btn.onclick = () => {
      photoFormat = btn.dataset.fmt;
      document.querySelectorAll('[data-photo-fmt] button').forEach(other => other.classList.toggle('active', other === btn));
      syncGlider(document.querySelector('[data-photo-fmt]'));
    };
  });

  document.querySelectorAll('[data-dock-tab] button').forEach(btn => {
    btn.onclick = () => setDockTab(btn.dataset.dtab);
  });

  $('sync-all-photos').onclick = () => syncRecipeToPhotos(null);
  $('export-photo-btn').onclick = () => {
    if ((state?.photos?.length || 0) > 1) exportBatchPhotosAction(null);
    else exportSinglePhoto();
  };
  $('export-single-link').onclick = exportSinglePhoto;

  /* Lightroom Photo Library & dual-path empty canvas controls */
  $('empty-import-lut').onclick = importLuts;
  $('empty-batch-convert').onclick = () => { setInspectorTab('convert'); batchConvertLutsAction(); };
  $('empty-import-photos').onclick = importPhotos;
  $('empty-import-folder').onclick = importPhotoFolder;
  $('photos-import-btn').onclick = importPhotos;
  $('photos-import-folder').onclick = importPhotoFolder;
  $('photos-select-all').onclick = () => {
    const photos = state?.photos || [];
    if (checkedPhotoIds.size === photos.length) checkedPhotoIds.clear();
    else photos.forEach(p => checkedPhotoIds.add(p.id));
    renderPhotoLibrary();
  };
  $('photos-apply-recipe').onclick = () => {
    const ids = checkedPhotoIds.size > 0 ? [...checkedPhotoIds] : null;
    syncRecipeToPhotos(ids);
  };
  $('photos-export-selected').onclick = () => {
    const ids = checkedPhotoIds.size > 0 ? [...checkedPhotoIds] : null;
    exportBatchPhotosAction(ids);
  };
  $('photos-remove-selected').onclick = () => {
    if (checkedPhotoIds.size > 0) removePhotosAction([...checkedPhotoIds]);
  };

  let themeSwitchAnim = null;
  let themeRevealCleanupTimer = 0;
  function themeOrigin(event, el) {
    if (event && (event.clientX || event.clientY)) return {x: event.clientX, y: event.clientY};
    const rect = el?.getBoundingClientRect?.();
    if (rect && rect.width) return {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2};
    return {x: window.innerWidth - 70, y: 32};
  }

  async function switchTheme(nextTheme, event, el) {
    if (!state || state.settings.theme === nextTheme) return;
    const updated = await call('update_settings', {theme: nextTheme});
    if (!updated) return;
    // Theme is pure CSS: swapping settings alone re-themes the whole UI.
    // A full render() here would rebuild cards/canvas inside the transition
    // capture and cause visible jank, so apply settings directly.
    const applyTheme = () => { state.settings = updated; applySettings(); };
    const root = document.documentElement;
    if (!motionOn() || themeSwitchAnim) { applyTheme(); return; }
    const origin = themeOrigin(event, el);
    root.style.setProperty('--theme-origin-x', `${Math.round(origin.x)}px`);
    root.style.setProperty('--theme-origin-y', `${Math.round(origin.y)}px`);
    if (typeof document.startViewTransition === 'function') {
      clearTimeout(themeRevealCleanupTimer);
      root.classList.add('theme-reveal-active');
      let transition;
      try {
        transition = document.startViewTransition(() => applyTheme());
      } catch (_) {
        root.classList.remove('theme-reveal-active');
        applyTheme();
        return;
      }
      // The circle expansion is a compositor CSS animation on the snapshot
      // (GSAP still drives the fallback dip below); drive the guard with the
      // transition itself so a re-click mid-reveal applies instantly.
      themeSwitchAnim = transition;
      try { await transition.finished; } catch (_) {}
      themeSwitchAnim = null;
      // Defer removing the reveal class: doing it in the finished frame
      // forces a full style recalc that shows up as a hitch on the swap.
      themeRevealCleanupTimer = setTimeout(() => root.classList.remove('theme-reveal-active'), 250);
      return;
    }
    // No View Transition support: GSAP blur-dip out, swap, and ease back in.
    themeSwitchAnim = window.gsap.timeline({onComplete: () => { themeSwitchAnim = null; }})
      .to(root, {opacity: 0.3, filter: 'blur(6px)', scale: 0.995, duration: 0.18, ease: 'power2.in'})
      .add(() => applyTheme())
      .to(root, {opacity: 1, filter: 'blur(0px)', scale: 1, duration: 0.4, ease: 'power3.out', clearProps: 'opacity,filter,transform'});
    await themeSwitchAnim;
  }

  $('theme-toggle').onclick = event => {
    if (!state) return;
    switchTheme(state.settings.theme === 'dark' ? 'light' : 'dark', event, $('theme-toggle'));
  };
  $('settings-toggle').onclick = () => setSettingsOpen($('settings-panel').hidden);
  $('settings-close').onclick = () => { setSettingsOpen(false); $('settings-toggle').focus(); };
  $('open-library-folder').onclick = () => call('open_library_folder');
  $('replay-tour').onclick = () => startTour(0);
  $('start-tour').onclick = () => startTour(0);
  $('welcome-skip').onclick = () => finishOnboarding();
  $('welcome-start').onclick = () => startTour(0);
  $('tour-skip').onclick = () => finishOnboarding();
  $('tour-backdrop').onclick = () => finishOnboarding();
  $('tour-prev').onclick = () => { if (tourIndex > 0) { tourIndex -= 1; renderTourStep(); } };
  $('tour-next').onclick = () => {
    if (tourIndex < tourSteps().length - 1) { tourIndex += 1; renderTourStep(); }
    else finishOnboarding();
  };
  $('dock-edit-toggle').onclick = () => {
    if (dockTab !== 'pinned') {
      setDockTab('pinned');
      setDockEditing(true);
    } else {
      setDockEditing(!dockEditing);
    }
  };
  $('dock-reset').onclick = async () => {
    const data = await call('reset_pins');
    if (data) {
      state.pins = data.pins;
      renderFilm();
      if (currentView === 'library') renderLibrary();
      toast(tr('pinsResetToast'));
    }
  };
  $('edit-close').onclick = $('edit-cancel').onclick = closeEditModal;
  $('edit-save').onclick = saveEditModal;
  $('edit-layer').onclick = event => { if (event.target === $('edit-layer')) closeEditModal(); };
  $('picker-close').onclick = $('picker-done').onclick = closePicker;
  $('picker-import').onclick = () => importLuts();
  $('picker-layer').onclick = event => { if (event.target === $('picker-layer')) closePicker(); };

  document.querySelectorAll('[data-welcome-lang] button').forEach(button => button.onclick = async () => {
    if (!state) return;
    const lang = button.dataset.lang;
    if (state.settings.language === lang) return;
    const updated = await call('update_settings', {language: lang});
    if (updated) { state.settings = updated; render(state); }
  });
  document.querySelectorAll('.setting-options[data-setting] button').forEach(button => button.onclick = async () => {
    if (!state) return;
    const key = button.parentElement.dataset.setting;
    const value = key === 'motion' ? button.dataset.value === 'true' : button.dataset.value;
    if (state.settings[key] === value) return;
    if (key === 'theme') {
      await switchTheme(value, null, button);
      toast(tr('settingsSaved'));
      return;
    }
    const updated = await call('update_settings', {[key]: value});
    if (updated) { state.settings = updated; render(state); toast(tr('settingsSaved')); }
  });

  /* macOS-style custom cursor toggle (saved locally, applies inside app window only) */
  function applyCursorStyle(style) {
    const next = style === 'system' ? 'system' : 'macos';
    document.documentElement.dataset.cursor = next;
    try { localStorage.setItem('studio_cursor_style', next); } catch (_) {}
    document.querySelectorAll('[data-cursor-opt] button').forEach(btn => {
      const active = btn.dataset.value === next;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }
  try { applyCursorStyle(localStorage.getItem('studio_cursor_style') || 'macos'); } catch (_) { applyCursorStyle('macos'); }
  document.querySelectorAll('[data-cursor-opt] button').forEach(btn => {
    btn.onclick = () => {
      applyCursorStyle(btn.dataset.value);
      toast(tr('settingsSaved'));
    };
  });

  document.addEventListener('click', async event => {
    if (!$('settings-panel').hidden && !event.target.closest('.settings-wrap') && !event.target.closest('#vf-scrollbars-layer')) setSettingsOpen(false);
    const action = event.target.closest('[data-select],[data-remove],[data-edit],[data-toggle-pin],[data-unpin],[data-open-picker],[data-quick-import],[data-pin-add],[data-select-photo],[data-open-photo],[data-check-photo],[data-remove-photo],[data-apply-recipe],[data-del-recipe],[data-folder],[data-view],[data-window]');
    if (!action) return;
    if (action.dataset.view) setView(action.dataset.view);
    if (action.dataset.select) chooseItem(action.dataset.select);
    if (action.dataset.applyRecipe) applySavedRecipe(action.dataset.applyRecipe);
    if (action.dataset.delRecipe) {
      const recipes = await call('delete_recipe', action.dataset.delRecipe);
      if (recipes) { state.recipes = recipes; renderRecipes(); toast(tr('recipeDeletedToast')); }
    }
    if (action.dataset.edit) openEditModal(action.dataset.edit);
    if (action.dataset.togglePin) togglePin(action.dataset.togglePin);
    if (action.dataset.unpin) togglePin(action.dataset.unpin);
    if (action.dataset.openPicker) openPicker();
    if (action.dataset.quickImport) importLuts();
    if (action.dataset.selectPhoto) selectBatchPhoto(action.dataset.selectPhoto, false);
    if (action.dataset.openPhoto) selectBatchPhoto(action.dataset.openPhoto, true);
    if (action.dataset.checkPhoto) {
      const id = action.dataset.checkPhoto;
      if (checkedPhotoIds.has(id)) checkedPhotoIds.delete(id);
      else checkedPhotoIds.add(id);
      renderPhotoLibrary();
    }
    if (action.dataset.removePhoto) removePhotosAction([action.dataset.removePhoto]);
    if (action.dataset.pinAdd) {
      const pins = [...(state.pins || [])];
      if (pins.length >= MAX_PINNED) { toast(tr('dockFull'), true); return; }
      if (!pins.includes(action.dataset.pinAdd)) {
        pins.push(action.dataset.pinAdd);
        await updatePins(pins, 'pinToast');
      }
    }
    if (action.dataset.remove) {
      const data = await call('remove', action.dataset.remove);
      if (data) { render(data); toast(tr('removedToast')); }
    }
    if (action.dataset.folder) {
      const row = state.history[Number(action.dataset.folder)];
      if (row) call('open_folder', row.path);
    }
    if (action.dataset.window) {
      if (action.dataset.window === 'maximize') {
        const maximized = document.body.classList.toggle('maximized');
        call('window_action', maximized ? 'maximize' : 'restore');
      } else call('window_action', action.dataset.window);
    }
  });

  $('import-main').onclick = importLuts;
  $('import-hero').onclick = importLuts;
  $('change-photo').onclick = importPhotos;
  $('open-library').onclick = () => setView('library');
  $('export').onclick = exportLut;
  $('library-search').oninput = () => state && renderLibrary();
  document.querySelectorAll('[data-filter]').forEach(button => button.onclick = () => {
    filter = button.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach(other => other.classList.toggle('active', other === button));
    syncGlider(button.parentElement);
    if (state) renderLibrary();
  });

  const compare = $('compare');
  function point(event) { const box = compare.getBoundingClientRect(); setSplit((event.clientX - box.left) / box.width * 100); }
  compare.addEventListener('pointerdown', event => {
    if (!hasPhoto() || compare.classList.contains('is-empty') || previewMode !== 'split') return;
    if (zoom > 1.01 && Math.abs(event.clientX - $('divider').getBoundingClientRect().left) > 18) return;
    compare.setPointerCapture(event.pointerId);
    point(event);
    compare.focus();
  });
  compare.addEventListener('pointermove', event => {
    if (hasPhoto() && !compare.classList.contains('is-empty') && previewMode === 'split' && compare.hasPointerCapture(event.pointerId)) point(event);
  });
  compare.addEventListener('keydown', event => {
    if (!hasPhoto() || compare.classList.contains('is-empty') || previewMode !== 'split') return;
    const delta = event.key === 'ArrowLeft' ? -5 : event.key === 'ArrowRight' ? 5 : null;
    if (delta !== null) { setSplit(split + delta); event.preventDefault(); }
    if (event.key === 'Home') { setSplit(0); event.preventDefault(); }
    if (event.key === 'End') { setSplit(100); event.preventDefault(); }
  });

  /* Smooth 2D Pointer + GSAP FLIP reorder (uses untransformed offset slots + deadzone to eliminate ping-pong) */
  const filmStrip = $('film-strip');
  let flipDrag = null;

  function animateFlipSwap(mutateDom) {
    const cards = [...filmStrip.querySelectorAll('.film-card')];
    const before = new Map(cards.map(c => [c, {x: c.offsetLeft, y: c.offsetTop}]));
    mutateDom();
    if (!motionOn()) return;
    cards.forEach(c => {
      if (c === flipDrag?.slot) return;
      const prev = before.get(c);
      const dx = prev.x - c.offsetLeft;
      const dy = prev.y - c.offsetTop;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      window.gsap.fromTo(
        c,
        {x: dx, y: dy},
        {x: 0, y: 0, duration: 0.24, ease: 'power3.out', clearProps: 'transform', overwrite: 'auto'}
      );
    });
  }

  filmStrip.addEventListener('pointerdown', event => {
    if (!dockEditing || dockTab !== 'pinned' || event.button !== 0) return;
    if (event.target.closest('.dock-remove')) return;
    const card = event.target.closest('.film-card');
    if (!card) return;
    event.preventDefault();

    const startX = event.clientX;
    const startY = event.clientY;
    const rect = card.getBoundingClientRect();
    let started = false;
    let ghost = null;
    let autoScrollRaf = 0;
    let lastClientX = startX;
    let orderChanged = false;
    let lastSwapId = null;
    let lastSwapTime = 0;

    const startGhost = () => {
      started = true;
      ghost = card.cloneNode(true);
      ghost.className = 'film-card-drag-ghost';
      ghost.style.left = `${rect.left}px`;
      ghost.style.top = `${rect.top}px`;
      ghost.style.width = `${rect.width}px`;
      ghost.style.height = `${rect.height}px`;
      ghost.style.transform = 'translate3d(0, -2px, 0) scale(1.035)';
      document.body.appendChild(ghost);
      card.classList.add('is-drag-slot');
      document.body.style.cursor = 'grabbing';
      flipDrag = {slot: card, ghost};
    };

    const stripWrap = $('film-strip-wrap');
    let lastClientY = startY;
    const stepAutoScroll = () => {
      if (!started || !stripWrap || stripWrap.scrollHeight <= stripWrap.clientHeight + 2) {
        autoScrollRaf = 0;
        return;
      }
      const sr = stripWrap.getBoundingClientRect();
      const edge = 36;
      if (lastClientY < sr.top + edge) {
        stripWrap.scrollTop -= 6;
        autoScrollRaf = requestAnimationFrame(stepAutoScroll);
      } else if (lastClientY > sr.bottom - edge) {
        stripWrap.scrollTop += 6;
        autoScrollRaf = requestAnimationFrame(stepAutoScroll);
      } else {
        autoScrollRaf = 0;
      }
    };

    const onMove = e => {
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!started) {
        if (Math.hypot(dx, dy) < 4) return;
        startGhost();
      }
      // Smooth 2D tracking across both columns and rows
      ghost.style.transform = `translate3d(${dx}px, ${dy - 2}px, 0) scale(1.035)`;

      // Use true untransformed layout slots + 14% inset deadzone so FLIP animations never cause ping-pong jitter
      const stripRect = filmStrip.getBoundingClientRect();
      const lx = rect.left + dx + rect.width / 2 - stripRect.left;
      const ly = rect.top + dy + rect.height / 2 - stripRect.top;
      const now = performance.now();
      const siblings = [...filmStrip.querySelectorAll('.film-card')];
      for (const other of siblings) {
        if (other === card) continue;
        const oid = other.dataset.id;
        if (oid === lastSwapId && now - lastSwapTime < 110) continue;
        const padX = other.offsetWidth * 0.14;
        const padY = other.offsetHeight * 0.14;
        const ox0 = other.offsetLeft + padX;
        const ox1 = other.offsetLeft + other.offsetWidth - padX;
        const oy0 = other.offsetTop + padY;
        const oy1 = other.offsetTop + other.offsetHeight - padY;
        if (lx >= ox0 && lx <= ox1 && ly >= oy0 && ly <= oy1) {
          const cardIdx = siblings.indexOf(card);
          const otherIdx = siblings.indexOf(other);
          if (cardIdx < otherIdx) {
            animateFlipSwap(() => filmStrip.insertBefore(card, other.nextSibling));
          } else {
            animateFlipSwap(() => filmStrip.insertBefore(card, other));
          }
          lastSwapId = oid;
          lastSwapTime = now;
          orderChanged = true;
          break;
        }
      }
      if (!autoScrollRaf && stripWrap && stripWrap.scrollHeight > stripWrap.clientHeight + 2) {
        autoScrollRaf = requestAnimationFrame(stepAutoScroll);
      }
    };

    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      if (autoScrollRaf) cancelAnimationFrame(autoScrollRaf);
      document.body.style.cursor = '';
      if (!started || !ghost) {
        flipDrag = null;
        return;
      }
      const finalRect = card.getBoundingClientRect();
      const targetDx = finalRect.left - rect.left;
      const targetDy = finalRect.top - rect.top;
      const reduced = document.documentElement.dataset.motion === 'off';
      const settle = () => {
        ghost.remove();
        card.classList.remove('is-drag-slot');
        flipDrag = null;
        if (orderChanged) {
          const nextPins = [...filmStrip.querySelectorAll('.film-card')].map(el => el.dataset.id);
          call('set_pins', nextPins).then(data => {
            if (data) {
              state.pins = data.pins;
              if (currentView === 'library') renderLibrary();
              if (pickerOpen) renderPicker();
            }
          });
        }
      };
      if (reduced) {
        settle();
      } else {
        ghost.style.transition = 'transform 180ms cubic-bezier(.2,.8,.2,1), box-shadow 180ms ease';
        ghost.style.transform = `translate3d(${targetDx}px, ${targetDy}px, 0) scale(1)`;
        ghost.style.boxShadow = '0 3px 10px rgba(0,0,0,.1)';
        let done = false;
        const finish = () => { if (!done) { done = true; settle(); } };
        ghost.addEventListener('transitionend', finish, {once: true});
        setTimeout(finish, 210);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  });

  $('original-image').addEventListener('load', () => {
    applyPhotoGeometry(true);
    fitCompareStage();
    renderFilmSprockets();
    if (tourIndex >= 0) positionTour();
  });
  let resizeRafId = 0;
  let resizeEndTimer = 0;
  function scheduleResizeLayout() {
    document.body.classList.add('is-window-resizing');
    clearTimeout(resizeEndTimer);
    resizeEndTimer = setTimeout(() => {
      document.body.classList.remove('is-window-resizing');
    }, 140);
    if (resizeRafId) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = 0;
      fitCompareStage();
      renderFilmSprockets();
      applyZoomTransform(false);
      updateDockScrollState();
      syncAllGliders(true);
      if (tourIndex >= 0) positionTour();
    });
  }
  window.addEventListener('resize', scheduleResizeLayout, {passive: true});

  document.addEventListener('keydown', event => {
    if (cropEditMode) {
      if (event.key === 'Escape') { event.preventDefault(); exitCropEditMode(false); return; }
      if (event.key === 'Enter') { event.preventDefault(); exitCropEditMode(true); return; }
      return;
    }
    if (editingItemId) {
      if (event.key === 'Escape') { event.preventDefault(); closeEditModal(); return; }
      if (event.key === 'Enter') { event.preventDefault(); saveEditModal(); return; }
      return;
    }
    if (pickerOpen) {
      if (event.key === 'Escape') { event.preventDefault(); closePicker(); return; }
      return;
    }
    if (welcomeOpen) {
      if (event.key === 'Escape') { event.preventDefault(); finishOnboarding(); return; }
      if (event.key === 'Enter') { event.preventDefault(); startTour(0); return; }
      return;
    }
    if (tourIndex >= 0) {
      if (event.key === 'Escape') { event.preventDefault(); finishOnboarding(); return; }
      if (event.key === 'ArrowRight' || event.key === 'Enter') { event.preventDefault(); $('tour-next').click(); return; }
      if (event.key === 'ArrowLeft' && tourIndex > 0) { event.preventDefault(); $('tour-prev').click(); return; }
      return;
    }
    if (event.key === 'Escape' && !$('settings-panel').hidden) { setSettingsOpen(false); $('settings-toggle').focus(); return; }
    if (['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)) return;
    if (event.code === 'Space' && currentView === 'studio' && hasPhoto() && !compare.classList.contains('is-empty')) {
      event.preventDefault();
      startPeek();
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'f' && currentView === 'studio') {
      event.preventDefault();
      setFocusCanvas(!document.body.classList.contains('focus-canvas'));
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key === '0' && currentView === 'studio' && hasPhoto()) {
      event.preventDefault();
      resetZoom();
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        && currentView === 'studio' && document.activeElement !== compare && (state?.photos?.length || 0) > 1) {
      const list = state.photos;
      const idx = list.findIndex(p => p.id === state.activePhotoId);
      if (idx >= 0) {
        const nextIdx = (idx + (event.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length;
        event.preventDefault();
        selectBatchPhoto(list[nextIdx].id, false);
        return;
      }
    }
    if (event.key === 'Escape' && document.body.classList.contains('focus-canvas')) {
      setFocusCanvas(false);
      return;
    }
    if (!(event.ctrlKey || event.metaKey)) return;
    const k = event.key.toLowerCase();
    if (k === 'b' && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      setSidebarCollapsed(!document.body.classList.contains('sidebar-collapsed'));
      return;
    }
    if (k === 'j' && !event.shiftKey && !event.altKey && currentView === 'studio') {
      event.preventDefault();
      setDockCollapsed(!$('film-dock').classList.contains('is-collapsed'));
      return;
    }
    if (k === 'c' && event.shiftKey && currentView === 'studio' && hasPhoto()) {
      event.preventDefault();
      copyPhotoClipboardAction();
      return;
    }
    if (k === 'c' && currentView === 'studio' && hasPhoto() && !window.getSelection()?.toString()) {
      event.preventDefault();
      $('copy-grade').click();
      return;
    }
    if (k === 'v' && currentView === 'studio' && hasPhoto() && copiedRecipe) {
      event.preventDefault();
      $('paste-grade').click();
      return;
    }
    if (k === 'z' && event.shiftKey) { event.preventDefault(); redoLastGrade(); return; }
    if (k === 'y') { event.preventDefault(); redoLastGrade(); return; }
    if (k === 'z') { event.preventDefault(); undoLastGrade(); }
    if (k === 'o') { event.preventDefault(); importLuts(); }
    if (k === 'p') { event.preventDefault(); importPhotos(); }
    if (k === 's') {
      event.preventDefault();
      if (inspectorTab === 'grade') $('export-photo-btn').click();
      else exportLut();
    }
  });

  document.addEventListener('keyup', event => {
    if (event.code === 'Space') endPeek();
  });

  function dismissSplash(startedAt) {
    const splash = $('splash-screen');
    if (!splash) return;
    const reduced = document.documentElement.dataset.motion === 'off';
    const minShowMs = reduced ? 0 : 420;
    const waitMs = Math.max(0, minShowMs - (performance.now() - startedAt));
    setTimeout(() => {
      splash.classList.add('is-hidden');
      if (reduced) splash.hidden = true;
      else setTimeout(() => { splash.hidden = true; }, 360);
    }, waitMs);
  }

  let latestUpdateInfo = null;

  function openUpdateModal(info) {
    if (!info) return;
    latestUpdateInfo = info;
    $('update-cur-ver').textContent = `v${info.currentVersion || state?.appVersion || '3.1.0'}`;
    $('update-new-ver').textContent = `v${info.latestVersion || ''}`;
    $('update-notes').textContent = info.notes || '';
    $('update-notes').hidden = !info.notes;
    resetUpdateDownloadUi();
    syncUpdateDownloadState();
    $('update-layer').hidden = false;
    requestAnimationFrame(() => {
      $('update-layer').classList.add('visible');
      gsapPopIn(document.querySelector('#update-layer .modal-card'), {y: 12, scale: 0.96});
    });
  }

  function closeUpdateModal() {
    $('update-layer').classList.remove('visible');
    $('update-layer').hidden = true;
  }

  let updatePollTimer = 0;
  let downloadedUpdatePath = '';

  function formatUpdateBytes(n) {
    const mb = (Number(n) || 0) / 1048576;
    return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
  }

  async function updateApi(method, ...args) {
    try {
      const response = await window.pywebview.api[method](...args);
      return response?.ok ? response.data : null;
    } catch (_) { return null; }
  }

  function stopUpdatePolling() {
    if (updatePollTimer) { clearInterval(updatePollTimer); updatePollTimer = 0; }
  }

  function resetUpdateDownloadUi() {
    downloadedUpdatePath = '';
    stopUpdatePolling();
    $('update-progress-wrap').hidden = true;
    $('update-progress-bar').style.width = '0%';
    $('update-progress-text').textContent = '';
    $('update-cancel').hidden = true;
    $('update-ignore').disabled = false;
    $('update-download').disabled = false;
    $('update-download-label').textContent = tr('updateDownload');
    $('update-download-arrow').hidden = false;
  }

  function renderUpdateDownloadState(st) {
    if (!st || !st.status || st.status === 'idle') return;
    const wrap = $('update-progress-wrap');
    const bar = $('update-progress-bar');
    const text = $('update-progress-text');
    const btn = $('update-download');
    const label = $('update-download-label');
    if (st.status === 'downloading') {
      wrap.hidden = false;
      $('update-cancel').hidden = false;
      $('update-ignore').disabled = true;
      btn.disabled = true;
      label.textContent = tr('updateDownloading');
      $('update-download-arrow').hidden = true;
      const pct = st.total ? Math.min(100, Math.round((st.downloaded / st.total) * 100)) : 0;
      bar.style.width = `${pct}%`;
      text.textContent = st.total
        ? `${formatUpdateBytes(st.downloaded)} / ${formatUpdateBytes(st.total)}`
        : formatUpdateBytes(st.downloaded);
      return;
    }
    stopUpdatePolling();
    $('update-cancel').hidden = true;
    $('update-ignore').disabled = false;
    if (st.status === 'done') {
      downloadedUpdatePath = st.path || '';
      wrap.hidden = false;
      bar.style.width = '100%';
      text.textContent = tr('updateDownloadReady');
      btn.disabled = false;
      label.textContent = tr('openFolderAction');
      $('update-download-arrow').hidden = true;
      if ($('update-layer').hidden) {
        toast(tr('updateDownloadReady'), false, {
          label: tr('openFolderAction'),
          onClick: () => updateApi('open_downloaded_update'),
        });
      }
    } else {
      wrap.hidden = true;
      btn.disabled = false;
      label.textContent = tr('updateDownload');
      $('update-download-arrow').hidden = false;
      if (st.status === 'error') toast(tr('updateDownloadFailed'), true);
    }
  }

  async function pollUpdateDownload() {
    const st = await updateApi('update_download_state');
    if (st) renderUpdateDownloadState(st);
  }

  function startUpdatePolling() {
    stopUpdatePolling();
    updatePollTimer = setInterval(pollUpdateDownload, 400);
  }

  async function syncUpdateDownloadState() {
    const st = await updateApi('update_download_state');
    if (!st || st.status === 'idle') return;
    renderUpdateDownloadState(st);
    if (st.status === 'downloading') startUpdatePolling();
  }

  function showNotices(notices) {
    if (!Array.isArray(notices) || !notices.length) return;
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem('studio_seen_notices') || '[]'); } catch (_) {}
    if (!Array.isArray(seen)) seen = [];
    const fresh = notices.filter(n => n && n.id && !seen.includes(n.id));
    if (!fresh.length) return;
    const notice = fresh[fresh.length - 1];
    const ids = notices.map(n => n && n.id).filter(Boolean);
    try {
      localStorage.setItem('studio_seen_notices',
        JSON.stringify(Array.from(new Set([...seen, ...ids])).slice(-20)));
    } catch (_) {}
    const text = notice.title && notice.body ? `${notice.title}: ${notice.body}` : (notice.title || notice.body || '');
    if (!text) return;
    if (notice.url) {
      toast(text, false, {label: tr('noticeViewAction'), onClick: () => call('open_external_url', notice.url)});
    } else {
      toast(text);
    }
  }

  async function runUpdateCheck(force = false) {
    if (!window.pywebview?.api) return;
    if (force) {
      setSettingsOpen(false);
      toast(tr('checkingUpdates'));
    }
    let info = null;
    try {
      const response = await window.pywebview.api.check_updates(Boolean(force));
      if (!response?.ok) {
        if (force) toast(response?.error || tr('updateFailedToast'), true);
        return;
      }
      info = response.data;
    } catch (_) {
      if (force) toast(tr('updateFailedToast'), true);
      return;
    }
    if (!info) return;
    try { localStorage.setItem('studio_last_update_check', String(Date.now())); } catch (_) {}
    if (info.hasUpdate && !info.ignored) {
      if (force) {
        openUpdateModal(info);
      } else {
        latestUpdateInfo = info;
        toast(tr('updateAvailableToast', {ver: info.latestVersion}), false, {
          label: tr('updateViewAction'),
          onClick: () => openUpdateModal(info),
        });
      }
    } else {
      if (force && !info.offline) toast(tr('upToDateToast', {ver: info.currentVersion}));
      showNotices(info.notices);
    }
  }

  $('check-updates-btn').onclick = () => runUpdateCheck(true);
  $('update-close').onclick = closeUpdateModal;
  $('update-later').onclick = closeUpdateModal;
  $('update-layer').onclick = event => { if (event.target === $('update-layer')) closeUpdateModal(); };
  $('update-download').onclick = async () => {
    if (downloadedUpdatePath) {
      await updateApi('open_downloaded_update');
      closeUpdateModal();
      return;
    }
    if (!latestUpdateInfo?.downloadUrl) {
      if (latestUpdateInfo?.releaseUrl) call('open_external_url', latestUpdateInfo.releaseUrl);
      closeUpdateModal();
      return;
    }
    const started = await updateApi('download_latest_update');
    if (!started) {
      if (latestUpdateInfo?.releaseUrl) call('open_external_url', latestUpdateInfo.releaseUrl);
      closeUpdateModal();
      return;
    }
    renderUpdateDownloadState(started);
    startUpdatePolling();
  };
  $('update-cancel').onclick = async () => {
    await updateApi('cancel_update_download');
    pollUpdateDownload();
  };
  $('update-ignore').onclick = async () => {
    if (latestUpdateInfo?.latestVersion) {
      const updated = await call('update_preferences', {ignoredUpdateVersion: latestUpdateInfo.latestVersion});
      if (updated) state.preferences = updated;
      toast(tr('updateIgnoredToast', {ver: latestUpdateInfo.latestVersion}));
    }
    closeUpdateModal();
  };

  /* Global custom studio tooltip (replaces native browser title popups) */
  (() => {
    const tipEl = $('studio-tooltip');
    if (!tipEl) return;
    let activeTarget = null;
    let showTimer = 0;
    let pointerDown = false;

    function migrateTitle(el) {
      if (!el || !el.getAttribute) return '';
      const raw = el.getAttribute('title');
      if (raw !== null) {
        if (raw.trim()) el.dataset.tip = raw;
        else delete el.dataset.tip;
        el.removeAttribute('title');
      }
      return el.dataset.tip || '';
    }

    function hideTip() {
      clearTimeout(showTimer);
      showTimer = 0;
      activeTarget = null;
      tipEl.classList.remove('visible', 'is-below');
      tipEl.hidden = true;
    }

    function showTip(target, text) {
      if (!target || !text || !target.isConnected) return;
      tipEl.textContent = text;
      tipEl.classList.remove('visible', 'is-below');
      tipEl.hidden = false;
      tipEl.style.left = '0px';
      tipEl.style.top = '0px';
      const tr = target.getBoundingClientRect();
      const tw = tipEl.offsetWidth;
      const th = tipEl.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const placeBelow = tr.top < 48;
      let top = placeBelow ? tr.bottom + 7 : tr.top - th - 7;
      let left = tr.left + tr.width / 2 - tw / 2;
      left = Math.max(8, Math.min(vw - tw - 8, left));
      top = Math.max(8, Math.min(vh - th - 8, top));
      tipEl.style.left = `${Math.round(left)}px`;
      tipEl.style.top = `${Math.round(top)}px`;
      tipEl.classList.toggle('is-below', placeBelow);
      void tipEl.offsetWidth;
      tipEl.classList.add('visible');
    }

    document.addEventListener('pointerover', event => {
      if (pointerDown) { hideTip(); return; }
      const target = event.target.closest?.('[title],[data-tip]');
      if (!target) { hideTip(); return; }
      const text = migrateTitle(target);
      if (!text) { hideTip(); return; }
      if (target === activeTarget) return;
      hideTip();
      activeTarget = target;
      showTimer = setTimeout(() => {
        if (activeTarget === target && !pointerDown) showTip(target, migrateTitle(target) || text);
      }, 300);
    }, {passive: true});

    document.addEventListener('pointerout', event => {
      if (!activeTarget) return;
      const rel = event.relatedTarget;
      if (rel && activeTarget.contains(rel)) return;
      hideTip();
    }, {passive: true});

    document.addEventListener('pointerdown', () => { pointerDown = true; hideTip(); }, {passive: true, capture: true});
    document.addEventListener('pointerup', () => { pointerDown = false; }, {passive: true, capture: true});
    document.addEventListener('pointercancel', () => { pointerDown = false; }, {passive: true, capture: true});
    document.addEventListener('wheel', hideTip, {passive: true, capture: true});
    document.addEventListener('scroll', hideTip, {passive: true, capture: true});
    document.addEventListener('keydown', hideTip, {passive: true, capture: true});
    window.addEventListener('blur', () => { pointerDown = false; hideTip(); });
  })();

  /* Unified custom dropdown for #output-size (replaces native OS square popup) */
  const outSizeSel = $('output-size');
  const outSizeWrap = $('output-size-wrap');
  const outSizeTrigger = $('output-size-trigger');
  const outSizeLabel = $('output-size-label');
  const outSizeMenu = $('output-size-menu');
  let outSizeFocusIdx = -1;

  function closeOutputSizeMenu() {
    if (!outSizeWrap || !outSizeMenu || !outSizeTrigger) return;
    outSizeWrap.classList.remove('is-open');
    outSizeMenu.hidden = true;
    outSizeTrigger.setAttribute('aria-expanded', 'false');
    outSizeFocusIdx = -1;
    if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
  }

  function syncOutputSizeSelect() {
    if (!outSizeSel || !outSizeTrigger || !outSizeLabel || !outSizeMenu) return;
    outSizeTrigger.disabled = outSizeSel.disabled;
    if (outSizeSel.disabled) closeOutputSizeMenu();
    const opts = [...outSizeSel.options];
    const current = opts.find(o => o.value === outSizeSel.value) || opts[0];
    if (current) outSizeLabel.textContent = current.textContent;
    const checkSvg = '<svg class="custom-select-check" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.4 4.8 9l5-5.6"/></svg>';
    outSizeMenu.innerHTML = opts.map((o, idx) =>
      `<button type="button" role="option" class="custom-select-option${o.value === outSizeSel.value ? ' active' : ''}" data-value="${escapeHtml(o.value)}" data-idx="${idx}" aria-selected="${o.value === outSizeSel.value}"><span>${escapeHtml(o.textContent)}</span>${checkSvg}</button>`
    ).join('');
  }

  function openOutputSizeMenu() {
    if (!outSizeSel || outSizeSel.disabled || !outSizeWrap || !outSizeMenu || !outSizeTrigger) return;
    syncOutputSizeSelect();
    outSizeWrap.classList.add('is-open');
    outSizeMenu.hidden = false;
    outSizeTrigger.setAttribute('aria-expanded', 'true');
    const items = [...outSizeMenu.querySelectorAll('.custom-select-option')];
    outSizeFocusIdx = items.findIndex(el => el.classList.contains('active'));
    if (outSizeFocusIdx < 0) outSizeFocusIdx = 0;
    items.forEach((el, i) => el.classList.toggle('is-focused', i === outSizeFocusIdx));
    if (typeof window.__syncVfScrollbars === 'function') window.__syncVfScrollbars();
    gsapPopIn(outSizeMenu, {y: -6, scale: 0.97});
  }

  if (outSizeTrigger && outSizeMenu) {
    syncOutputSizeSelect();
    outSizeTrigger.onclick = () => {
      if (outSizeMenu.hidden) openOutputSizeMenu();
      else closeOutputSizeMenu();
    };
    outSizeMenu.onclick = event => {
      const opt = event.target.closest('.custom-select-option');
      if (!opt) return;
      outSizeSel.value = opt.dataset.value;
      syncOutputSizeSelect();
      closeOutputSizeMenu();
      outSizeTrigger.focus();
    };
    outSizeTrigger.addEventListener('keydown', event => {
      if (outSizeSel.disabled) return;
      if (event.key === 'Escape') { closeOutputSizeMenu(); return; }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (outSizeMenu.hidden) { openOutputSizeMenu(); return; }
        const items = [...outSizeMenu.querySelectorAll('.custom-select-option')];
        if (!items.length) return;
        outSizeFocusIdx = (outSizeFocusIdx + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle('is-focused', i === outSizeFocusIdx));
        items[outSizeFocusIdx]?.scrollIntoView({block: 'nearest'});
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (!outSizeMenu.hidden) {
          event.preventDefault();
          const items = [...outSizeMenu.querySelectorAll('.custom-select-option')];
          const chosen = items[outSizeFocusIdx];
          if (chosen) {
            outSizeSel.value = chosen.dataset.value;
            syncOutputSizeSelect();
          }
          closeOutputSizeMenu();
        }
      }
    });
    document.addEventListener('click', event => {
      if (!outSizeMenu.hidden && !event.target.closest('#output-size-wrap')) closeOutputSizeMenu();
    });
  }

  /* Website-style Viewfinder Scrollbars across all scrollable panels (no progress readout) */
  function initViewfinderScrollbars() {
    const selectors = [
      '.grade-scroll',
      '#panel-convert',
      '.main-area',
      '#film-strip-wrap',
      '.side-library',
      '#settings-panel',
      '#output-size-menu',
      '#picker-list',
      '.update-notes',
    ];
    let layer = $('vf-scrollbars-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'vf-scrollbars-layer';
      layer.className = 'vf-scrollbars-layer';
      document.body.appendChild(layer);
    }

    const entries = [];
    const syncAll = () => {
      entries.forEach(entry => entry.update());
    };
    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncAll();
      });
    };

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleSync) : null;
    const mo = typeof MutationObserver === 'function' ? new MutationObserver(scheduleSync) : null;

    selectors.forEach(sel => {
      const host = document.querySelector(sel);
      if (!host || host.dataset.vfScrollReady) return;
      host.dataset.vfScrollReady = '1';
      host.classList.add('vf-scroll-host');

      const bar = document.createElement('div');
      bar.className = 'vf-scrollbar';
      bar.setAttribute('aria-hidden', 'true');
      const track = document.createElement('div');
      track.className = 'vf-scrollbar-track';
      const thumb = document.createElement('div');
      thumb.className = 'vf-scrollbar-thumb';
      const dot = document.createElement('span');
      dot.className = 'vf-scrollbar-dot';
      thumb.appendChild(dot);
      track.appendChild(thumb);
      bar.appendChild(track);
      layer.appendChild(bar);

      const isOverlayHost = sel === '#settings-panel' || sel === '#output-size-menu' || sel === '#picker-list' || sel === '.update-notes';
      if (sel === '#settings-panel') bar.style.zIndex = '45';
      else if (sel === '#output-size-menu') bar.style.zIndex = '85';
      else if (sel === '#picker-list' || sel === '.update-notes') bar.style.zIndex = '130';
      else bar.style.zIndex = '15';

      let dragStartY = 0;
      let dragStartScroll = 0;
      let maxScroll = 0;
      let maxTravel = 0;

      const fixedSelf = sel === '#settings-panel';
      const getUntransformedRect = el => {
        if (fixedSelf && el === host) {
          const r = el.getBoundingClientRect();
          return {left: r.left, top: r.top, width: el.offsetWidth, height: el.offsetHeight, right: r.left + el.offsetWidth, bottom: r.top + el.offsetHeight};
        }
        // Compute layout box ignoring CSS transforms (translateY/scale) without forced getComputedStyle loops.
        let left = 0;
        let top = 0;
        let node = el;
        while (node && node !== document.body && node !== document.documentElement) {
          const op = node.offsetParent;
          left += node.offsetLeft - (op ? op.scrollLeft : 0);
          top += node.offsetTop - (op ? op.scrollTop : 0);
          node = op;
        }
        return {
          left,
          top,
          width: el.offsetWidth,
          height: el.offsetHeight,
          right: left + el.offsetWidth,
          bottom: top + el.offsetHeight,
        };
      };

      let lastTop = -1, lastLeft = -1, lastH = -1, lastThumbH = -1, scrollRaf = 0;
      const updateThumbOnly = () => {
        scrollRaf = 0;
        if (maxScroll <= 0) return;
        const p = Math.max(0, Math.min(1, host.scrollTop / maxScroll));
        const y = p * maxTravel;
        thumb.style.transform = `translate3d(-50%, ${y.toFixed(1)}px, 0)`;
      };

      const update = () => {
        const w = host.offsetWidth;
        const h = host.offsetHeight;
        if (host.hidden || w <= 12 || h <= 24) {
          bar.classList.remove('is-visible');
          return;
        }
        const sh = host.scrollHeight;
        const ch = host.clientHeight;
        maxScroll = Math.max(0, sh - ch);
        if (maxScroll <= 2) {
          bar.classList.remove('is-visible');
          return;
        }
        const rect = getUntransformedRect(host);
        const pad = 4;
        const trackH = Math.max(24, Math.round(rect.height - pad * 2));
        const rightInset = (sel === '.grade-scroll' || sel === '#panel-convert') ? 16 : 14;
        const barLeft = Math.round(rect.right - rightInset);
        const barTop = Math.round(rect.top + pad);
        if (!isOverlayHost) {
          const sp = $('settings-panel');
          if (sp && !sp.hidden) {
            const sr = sp.getBoundingClientRect();
            const overlapX = barLeft + 14 > sr.left && barLeft < sr.right;
            const overlapY = barTop + trackH > sr.top && barTop < sr.bottom;
            if (overlapX && overlapY) {
              bar.classList.remove('is-visible');
              return;
            }
          }
        }
        const ratio = Math.max(0.08, Math.min(1, ch / sh));
        const thumbH = Math.max(36, Math.round(trackH * ratio));
        maxTravel = Math.max(0, trackH - thumbH);
        const p = Math.max(0, Math.min(1, host.scrollTop / maxScroll));
        const y = p * maxTravel;

        if (barTop !== lastTop) { lastTop = barTop; bar.style.top = `${barTop}px`; }
        if (barLeft !== lastLeft) { lastLeft = barLeft; bar.style.left = `${barLeft}px`; }
        if (trackH !== lastH) { lastH = trackH; bar.style.height = `${trackH}px`; }
        if (thumbH !== lastThumbH) { lastThumbH = thumbH; thumb.style.height = `${thumbH}px`; }
        thumb.style.transform = `translate3d(-50%, ${y.toFixed(1)}px, 0)`;
        bar.classList.add('is-visible');
      };

      host.addEventListener('scroll', () => {
        if (!scrollRaf) scrollRaf = requestAnimationFrame(updateThumbOnly);
      }, {passive: true});
      if (ro) ro.observe(host);
      if (mo) {
        mo.observe(host, {attributes: true, attributeFilter: ['hidden', 'class', 'style']});
      }

      thumb.addEventListener('pointerdown', e => {
        if (maxScroll <= 0 || maxTravel <= 0) return;
        e.preventDefault();
        e.stopPropagation();
        bar.classList.add('is-dragging');
        document.body.classList.add('is-resizing');
        dragStartY = e.clientY;
        dragStartScroll = host.scrollTop;
        thumb.setPointerCapture(e.pointerId);
        const onMove = ev => {
          const dy = ev.clientY - dragStartY;
          const target = dragStartScroll + (dy / maxTravel) * maxScroll;
          if (host.__lenis) host.__lenis.scrollTo(target, {immediate: true});
          else host.scrollTop = target;
        };
        const onUp = () => {
          bar.classList.remove('is-dragging');
          document.body.classList.remove('is-resizing');
          thumb.removeEventListener('pointermove', onMove);
          thumb.removeEventListener('pointerup', onUp);
          thumb.removeEventListener('pointercancel', onUp);
        };
        thumb.addEventListener('pointermove', onMove);
        thumb.addEventListener('pointerup', onUp);
        thumb.addEventListener('pointercancel', onUp);
      });

      track.addEventListener('pointerdown', e => {
        if (e.target === thumb || maxScroll <= 0) return;
        e.preventDefault();
        e.stopPropagation();
        // Clicking the track pages one screen toward the click instead of
        // jumping straight to that proportional position.
        const thumbRect = thumb.getBoundingClientRect();
        const dir = e.clientY < thumbRect.top + thumbRect.height / 2 ? -1 : 1;
        const target = Math.max(0, Math.min(maxScroll, host.scrollTop + dir * host.clientHeight * 0.9));
        if (host.__lenis) host.__lenis.scrollTo(target);
        else host.scrollTop = target;
      });

      // Scrollbar interactions are not document clicks: swallow the click
      // that follows a drag so outside-click handlers (e.g. closing the
      // settings panel) do not fire when a drag ends on the bar.
      const swallowBarClick = e => { e.preventDefault(); e.stopPropagation(); };
      thumb.addEventListener('click', swallowBarClick);
      track.addEventListener('click', swallowBarClick);
      bar.addEventListener('click', swallowBarClick);

      entries.push({host, bar, update});
    });

    window.__syncVfScrollbars = syncAll;
    window.addEventListener('resize', scheduleSync, {passive: true});
    requestAnimationFrame(syncAll);
  }

  /* Desktop-tuned Lenis smooth inertia scroll (never intercepts #compare-viewport zoom wheel) */
  const lenisInstances = [];
  let lenisTickerFn = null;

  function syncLenisMotionState() {
    const enabled = motionOn() && typeof window.Lenis === 'function';
    lenisInstances.forEach(inst => {
      if (enabled) inst.start();
      else inst.stop();
    });
  }

  function initLenisDesktopScroll() {
    if (typeof window.Lenis !== 'function' || !window.gsap) return;
    const targets = ['.grade-scroll', '#panel-convert', '.main-area', '#settings-panel', '#film-strip-wrap'];
    targets.forEach(sel => {
      const el = document.querySelector(sel);
      if (!el || el.__lenis) return;
      const inst = new window.Lenis({
        wrapper: el,
        content: el,
        duration: 0.68,
        easing: t => 1 - Math.pow(1 - t, 3),
        smoothWheel: true,
        wheelMultiplier: 1.0,
        syncTouch: false,
      });
      el.__lenis = inst;
      lenisInstances.push(inst);
    });
    if (lenisInstances.length && !lenisTickerFn) {
      lenisTickerFn = time => {
        const ms = time * 1000;
        for (let i = 0; i < lenisInstances.length; i++) lenisInstances[i].raf(ms);
      };
      window.gsap.ticker.add(lenisTickerFn);
      window.gsap.ticker.lagSmoothing(0);
    }
    syncLenisMotionState();
  }

  async function initialize() {
    initViewfinderScrollbars();
    initLenisDesktopScroll();
    const bootStartedAt = performance.now();
    initGliders();
    try { const data = await call('state'); if (data) render(data); }
    finally {
      document.body.classList.add('app-ready');
      requestAnimationFrame(() => { syncAllGliders(true); updateDockScrollState(); });
      dismissSplash(bootStartedAt);
      setTimeout(() => {
        if (!state || state.preferences?.autoCheckUpdates === false) return;
        let last = 0;
        try { last = Number(localStorage.getItem('studio_last_update_check') || 0); } catch (_) {}
        if (Date.now() - last > 24 * 60 * 60 * 1000) {
          runUpdateCheck(false);
        }
      }, 2800);
    }
  }
  if (window.pywebview?.api) initialize(); else window.addEventListener('pywebviewready', initialize, {once:true});
})();

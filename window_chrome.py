"""Integrated Windows headers for the legacy Tk and current WebView shells.

Only the caption style is removed. Windows retains its resize border, taskbar,
minimize, maximize, snapping, and system menu without a WNDPROC hook.
"""
import ctypes
from ctypes import wintypes
import sys
import time


class WindowChrome:
    def __init__(self, app):
        self.app = app
        self.handle = None
        if sys.platform != "win32":
            return
        self.api = ctypes.WinDLL("user32", use_last_error=True)
        self.api.GetParent.argtypes = [wintypes.HWND]
        self.api.GetParent.restype = wintypes.HWND
        self.api.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
        self.api.GetWindowLongW.restype = ctypes.c_long
        self.api.SetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_long]
        self.api.SetWindowLongW.restype = ctypes.c_long
        self.api.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int,
                                         ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.UINT]
        self.api.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
        self.api.IsZoomed.argtypes = [wintypes.HWND]
        self.api.IsZoomed.restype = wintypes.BOOL
        self.api.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT,
                                         ctypes.c_size_t, ctypes.c_ssize_t]
        self.api.PostMessageW.restype = wintypes.BOOL

    def install(self):
        if sys.platform != "win32":
            return
        self.handle = self.api.GetParent(self.app.winfo_id())
        style = self.api.GetWindowLongW(self.handle, -16)
        # WS_CAPTION only: retain WS_THICKFRAME / WS_SYSMENU / minimize / maximize.
        self.api.SetWindowLongW(self.handle, -16, style & ~0x00C00000)
        self.api.SetWindowPos(self.handle, None, 0, 0, 0, 0,
                              0x0001 | 0x0002 | 0x0004 | 0x0020 | 0x0010)
        self.update_border()

    def update_border(self):
        if not self.handle:
            return
        rgb = self.app.colors["panel"].lstrip("#")
        value = ctypes.c_uint(int(rgb[0:2], 16) | int(rgb[2:4], 16) << 8 | int(rgb[4:6], 16) << 16)
        # Windows 11 border color; older Windows simply ignore this attribute.
        ctypes.windll.dwmapi.DwmSetWindowAttribute(wintypes.HWND(self.handle), 34,
                                                  ctypes.byref(value), ctypes.sizeof(value))

    def bind_drag(self, widget, recursive=False):
        widget.bind("<Button-1>", self.drag, add="+")
        widget.bind("<Double-Button-1>", lambda event: self.toggle_maximize(), add="+")
        if recursive:
            for child in widget.winfo_children():
                self.bind_drag(child, recursive=True)

    def drag(self, event):
        if not self.handle:
            return
        self.api.ReleaseCapture()
        # Delegate moving and drag-to-restore to the native caption action.
        point = (event.x_root & 0xFFFF) | ((event.y_root & 0xFFFF) << 16)
        # Return from the Python/Tcl callback before entering the Windows move
        # loop. A synchronous SendMessage here reenters Tk with a released GIL.
        self.api.PostMessageW(self.handle, 0x00A1, 2, point)  # WM_NCLBUTTONDOWN, HTCAPTION

    def minimize(self):
        if self.handle:
            self.api.ShowWindow(self.handle, 6)

    def toggle_maximize(self):
        if self.handle:
            self.api.ShowWindow(self.handle, 9 if self.api.IsZoomed(self.handle) else 3)

    def maximized(self):
        return bool(self.handle and self.api.IsZoomed(self.handle))


def install_webview_resize_frame(window):
    """Keep the native sizing border while the HTML draws the title bar.

    pywebview's Windows `frameless=True` changes FormBorderStyle to None, which
    removes the Windows hit targets for edge/corner resizing. This hook runs in
    `before_show`, after the WinForms handle exists and before it is visible.
    """
    if sys.platform != "win32":
        return
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    hwnd = wintypes.HWND(window.native.Handle.ToInt64())
    user32.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
    user32.GetWindowLongW.restype = ctypes.c_long
    user32.SetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_long]
    user32.SetWindowLongW.restype = ctypes.c_long
    user32.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int,
                                     ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.UINT]
    style = user32.GetWindowLongW(hwnd, -16)
    # Preserve WS_THICKFRAME, system menu, and minimize/maximize styles.
    style = (style | 0x00040000) & ~0x00C00000
    user32.SetWindowLongW(hwnd, -16, style)
    user32.SetWindowPos(hwnd, None, 0, 0, 0, 0,
                        0x0001 | 0x0002 | 0x0004 | 0x0020)


class _DwmMargins(ctypes.Structure):
    _fields_ = [
        ("cxLeftWidth", ctypes.c_int),
        ("cxRightWidth", ctypes.c_int),
        ("cyTopHeight", ctypes.c_int),
        ("cyBottomHeight", ctypes.c_int),
    ]


def color_webview_frame(window, theme="light"):
    """Blend the retained Windows resize frame into the HTML title bar."""
    if sys.platform != "win32":
        return
    hwnd = wintypes.HWND(window.native.Handle.ToInt64())
    dwm = ctypes.windll.dwmapi
    dwm.DwmSetWindowAttribute.argtypes = [wintypes.HWND, wintypes.DWORD,
                                         ctypes.c_void_p, wintypes.DWORD]
    dwm.DwmSetWindowAttribute.restype = ctypes.c_long
    # Windows 11: use DWMWCP_ROUND + subtle theme-matched hairline border +
    # 1px extended DWM frame so top-left/top-right rounded corners anti-alias
    # smoothly with zero stepped notch (DWMWA_COLOR_NONE causes corner notches).
    corner_round = ctypes.c_uint32(2)  # DWMWCP_ROUND
    dwm.DwmSetWindowAttribute(hwnd, 33, ctypes.byref(corner_round), ctypes.sizeof(corner_round))
    dark_flag = ctypes.c_uint32(1 if theme == "dark" else 0)
    dwm.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(dark_flag), ctypes.sizeof(dark_flag))
    margins = _DwmMargins(1, 1, 1, 1)
    dwm.DwmExtendFrameIntoClientArea(hwnd, ctypes.byref(margins))
    # COLORREF is 0x00BBGGRR
    border = ctypes.c_uint32(0x00383B3B if theme == "dark" else 0x00D1D6D6)
    caption = ctypes.c_uint32(0x00222424 if theme == "dark" else 0x00F6F8F8)
    border_result = dwm.DwmSetWindowAttribute(hwnd, 34, ctypes.byref(border), ctypes.sizeof(border))
    caption_result = dwm.DwmSetWindowAttribute(hwnd, 35, ctypes.byref(caption), ctypes.sizeof(caption))
    return border_result, caption_result


def prepare_webview_open(window):
    """Keep the native caption hidden until its replacement is installed."""
    if sys.platform == "win32":
        window.native.Opacity = 0.01


def get_centered_window_rect(default_w=1440, default_h=860):
    """Return centered (x, y, width, height) inside the primary monitor work area."""
    if sys.platform != "win32":
        return None, None, default_w, default_h
    try:
        user32 = ctypes.WinDLL("user32", use_last_error=True)
        rect = wintypes.RECT()
        if user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(rect), 0):  # SPI_GETWORKAREA
            work_w = max(960, rect.right - rect.left)
            work_h = max(640, rect.bottom - rect.top)
            w = min(max(default_w, int(work_w * 0.86)), work_w - 24)
            h = min(max(default_h, int(work_h * 0.88)), work_h - 24)
            w = max(960, min(w, 1600))
            h = max(640, min(h, 960))
            x = rect.left + max(0, (work_w - w) // 2)
            y = rect.top + max(0, (work_h - h) // 2)
            return int(x), int(y), int(w), int(h)
    except OSError:
        pass
    return None, None, default_w, default_h


def center_webview_window(window):
    """Center an existing WinForms/WebView2 window inside the primary work area."""
    if sys.platform != "win32":
        return
    try:
        user32 = ctypes.WinDLL("user32", use_last_error=True)
        hwnd = wintypes.HWND(window.native.Handle.ToInt64())
        work = wintypes.RECT()
        win_rect = wintypes.RECT()
        if (user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(work), 0)
                and user32.GetWindowRect(hwnd, ctypes.byref(win_rect))):
            cur_w = win_rect.right - win_rect.left
            cur_h = win_rect.bottom - win_rect.top
            work_w = work.right - work.left
            work_h = work.bottom - work.top
            w = min(cur_w, work_w)
            h = min(cur_h, work_h)
            x = work.left + max(0, (work_w - w) // 2)
            y = work.top + max(0, (work_h - h) // 2)
            user32.SetWindowPos(hwnd, None, int(x), int(y), int(w), int(h), 0x0004 | 0x0010)
    except (OSError, AttributeError):
        pass


def install_webview_restore_size_guard(window):
    """Prevent WinForms from inflating height/width on restore after WS_CAPTION removal."""
    if sys.platform != "win32":
        return
    try:
        from System import Action
        form = window.native
        if getattr(form, "_cube_restore_guard_installed", False):
            return
        form._cube_restore_guard_installed = True
        user32 = ctypes.WinDLL("user32", use_last_error=True)
        user32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
        user32.GetWindowRect.restype = wintypes.BOOL
        user32.SetWindowPos.argtypes = [
            wintypes.HWND, wintypes.HWND, ctypes.c_int,
            ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.UINT,
        ]
        user32.SetWindowPos.restype = wintypes.BOOL
        hwnd = wintypes.HWND(form.Handle.ToInt64())
        state = {
            "last_state": int(form.WindowState),
            "normal_size": None,
            "fixing": False,
            "restore_until": 0.0,
        }
        rect = wintypes.RECT()
        if user32.GetWindowRect(hwnd, ctypes.byref(rect)):
            state["normal_size"] = (rect.right - rect.left, rect.bottom - rect.top)

        def snap_back():
            if state["normal_size"] is None or int(form.WindowState) != 0:
                return
            nw, nh = state["normal_size"]
            cur_rect = wintypes.RECT()
            if (user32.GetWindowRect(hwnd, ctypes.byref(cur_rect))
                    and (cur_rect.right - cur_rect.left != nw or cur_rect.bottom - cur_rect.top != nh)):
                state["fixing"] = True
                try:
                    user32.SetWindowPos(hwnd, None, 0, 0, nw, nh, 0x0002 | 0x0004 | 0x0010)
                finally:
                    state["fixing"] = False

        def on_size_changed(*_args):
            if state["fixing"]:
                return
            cur = int(form.WindowState)
            prev = state["last_state"]
            state["last_state"] = cur
            now = time.monotonic()
            if cur == 0:
                if prev != 0:
                    state["restore_until"] = now + 0.25
                    form.BeginInvoke(Action(snap_back))
                elif now < state["restore_until"]:
                    form.BeginInvoke(Action(snap_back))
                else:
                    cur_rect = wintypes.RECT()
                    if user32.GetWindowRect(hwnd, ctypes.byref(cur_rect)):
                        state["normal_size"] = (
                            cur_rect.right - cur_rect.left,
                            cur_rect.bottom - cur_rect.top,
                        )

        form.SizeChanged += on_size_changed
    except Exception:
        pass


def reveal_webview_window(window, motion=True, theme="light", center=True):
    install_webview_resize_frame(window)
    if center:
        center_webview_window(window)
    color_webview_frame(window, theme)
    install_webview_restore_size_guard(window)
    if sys.platform != "win32" or not motion:
        return
    try:
        steps = 12
        for step in range(1, steps + 1):
            t = step / steps
            window.native.Opacity = 1.0 - (1.0 - t) ** 2
            time.sleep(.011)
    finally:
        window.native.Opacity = 1.0

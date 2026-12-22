#include "titlebar.h"
#include "theme.h"
#include <QHBoxLayout>
#include <QMainWindow>
#include <QMenuBar>
#include <QMouseEvent>
#include <QPainter>
#include <QWindow>
#ifdef Q_OS_WIN
#include <dwmapi.h>
#include <windows.h>
#include <windowsx.h>
#include <qpa/qplatformwindow_p.h>
#endif

namespace {
constexpr int MarkWidth = 34;
int barHeight() { return qMax(32, QFontMetrics(Theme::ui()).height() + 16); }
}

bool TitleBar::available() {
#ifdef Q_OS_WIN
  return true;
#else
  return qEnvironmentVariableIsSet("SELAH_TITLE_BAR");
#endif
}

// ---- Buttons ----
WindowButton::WindowButton(Kind k, QWidget *parent) : QAbstractButton(parent), kind(k) {
  setFixedSize(46, barHeight());
  setFocusPolicy(Qt::NoFocus);
  static const char *const names[] = {"Minimize", "Maximize", "Close"};
  setAccessibleName(names[k]);
}
void WindowButton::setHot(bool hover, bool press) {
  if (hot == hover && down == press) return;
  hot = hover;
  down = press;
  update();
}
void WindowButton::paintEvent(QPaintEvent *) {
  const Theme &t = Theme::now();
  QPainter p(this);
  const bool hover = hot || underMouse(), press = down || isDown();
  QColor ink = window()->isActiveWindow() || hover ? t.text : t.faint;
  if (kind == Close && hover) {
    p.fillRect(rect(), press ? QColor("#a32a22") : QColor("#c4382e"));
    ink = Qt::white;
  } else if (hover) {
    QColor wash = t.text;
    wash.setAlphaF(press ? .16f : .09f);
    p.fillRect(rect(), wash);
  }
  // Snap the lines to real pixels so they stay crisp at 125%, 150% and 200%.
  const qreal r = devicePixelRatioF(), w = qMax(1.0, qRound(r) / r);
  const auto snap = [&](qreal v) { return (qRound(v * r) + (qRound(w * r) % 2 ? .5 : 0)) / r; };
  const qreal s = qRound(10 * r) / r, x = snap((width() - s) / 2), y = snap((height() - s) / 2);
  p.setPen(QPen(ink, w, Qt::SolidLine, Qt::FlatCap, Qt::MiterJoin));
  if (kind == Minimize) {
    const qreal m = snap(height() / 2.0);
    p.drawLine(QPointF(x, m), QPointF(x + s, m));
  } else if (kind == Maximize) {
    if (window()->isMaximized()) {
      const qreal o = qRound(2 * r) / r;
      p.drawRect(QRectF(x, y + o, s - o, s - o));
      p.drawPolyline(QPolygonF({{x + o, y + o}, {x + o, y}, {x + s, y}, {x + s, y + s - o}, {x + s - o, y + s - o}}));
    } else p.drawRect(QRectF(x, y, s, s));
  } else {
    p.setRenderHint(QPainter::Antialiasing);
    p.setPen(QPen(ink, 1.15));
    p.drawLine(QPointF(x, y), QPointF(x + s, y + s));
    p.drawLine(QPointF(x + s, y), QPointF(x, y + s));
  }
}

// ---- The bar ----
TitleBar::TitleBar(QMainWindow *w) : QWidget(w), window(w) {
  setFixedHeight(barHeight());
  auto *h = new QHBoxLayout(this);
  h->setContentsMargins(MarkWidth, 0, 0, 0);
  h->setSpacing(0);
  menus = new QMenuBar(this);
  menus->setNativeMenuBar(false);
  menus->setProperty("_phantom_menubar_no_ruler", true);
  menus->setContentsMargins(0, 2, 0, 0);
  menus->setSizePolicy(QSizePolicy::Maximum, QSizePolicy::Preferred);
  h->addWidget(menus, 0, Qt::AlignVCenter);
  h->addStretch(1);
  minimize = new WindowButton(WindowButton::Minimize, this);
  maximize = new WindowButton(WindowButton::Maximize, this);
  close = new WindowButton(WindowButton::Close, this);
  for (auto *b : {minimize, maximize, close}) h->addWidget(b);
  connect(minimize, &QAbstractButton::clicked, w, &QWidget::showMinimized);
  connect(maximize, &QAbstractButton::clicked, this, &TitleBar::toggleMaximized);
  connect(close, &QAbstractButton::clicked, w, &QWidget::close);
  w->installEventFilter(this);
}
void TitleBar::fitFont() {
  setFixedHeight(barHeight());
  for (auto *b : {minimize, maximize, close}) b->setFixedSize(46, barHeight());
  update();
}
void TitleBar::toggleMaximized() { window->isMaximized() ? window->showNormal() : window->showMaximized(); }

bool TitleBar::isCaption(const QPoint &p) const {
  if (!rect().contains(p)) return false;
  const QWidget *child = childAt(p);
  if (!child) return true;
  // The menu bar's empty end is part of the bar too.
  return child == menus && !menus->actionAt(menus->mapFrom(this, p));
}

void TitleBar::paintEvent(QPaintEvent *) {
  const Theme &t = Theme::now();
  QPainter p(this);
  p.drawPixmap(11, (height() - 16) / 2, Theme::mark(16, devicePixelRatioF()));
  // Center the title in the window. Move it aside when the menus are in the way.
  QString title = window->windowTitle();
  if (title.endsWith(QStringLiteral(" · Selah"))) title.chop(8);
  const int left = menus->geometry().right() + 14, right = (minimize->isVisibleTo(this) ? minimize->x() : width()) - 14;
  if (right - left < 60) return;
  p.setFont(Theme::ui());
  p.setPen(window->isActiveWindow() ? t.dim : t.faint);
  title = p.fontMetrics().elidedText(title, Qt::ElideRight, right - left);
  const int w = p.fontMetrics().horizontalAdvance(title);
  const int x = qBound(left, (width() - w) / 2, right - w);
  p.drawText(QRect(x, 0, w + 2, height()), Qt::AlignVCenter | Qt::AlignLeft, title);
}

bool TitleBar::eventFilter(QObject *o, QEvent *e) {
  switch (e->type()) {
    case QEvent::WindowStateChange:
      for (auto *b : {minimize, maximize, close}) b->setVisible(!window->isFullScreen());
      maximize->setAccessibleName(window->isMaximized() ? "Restore" : "Maximize");
      [[fallthrough]];
    case QEvent::WindowTitleChange:
    case QEvent::ActivationChange:
      update();
      for (auto *b : {minimize, maximize, close}) b->update();
      break;
    default: break;
  }
  return QWidget::eventFilter(o, e);
}

#ifndef Q_OS_WIN
void TitleBar::mouseDoubleClickEvent(QMouseEvent *) { toggleMaximized(); }
void TitleBar::attach() {}
void TitleBar::retheme() { fitFont(); }
void TitleBar::refreshMargins() {}
bool TitleBar::native(void *, qintptr *) { return false; }
void TitleBar::tint(QWidget *) {}
#else
void TitleBar::mouseDoubleClickEvent(QMouseEvent *) {}   // Windows handles it

namespace {
HWND handle(const QWidget *w) { return reinterpret_cast<HWND>(w->winId()); }
int borderHeight(HWND h) {
  const UINT dpi = GetDpiForWindow(h);
  return GetSystemMetricsForDpi(SM_CYSIZEFRAME, dpi) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi);
}
COLORREF ref(const QColor &c) { return RGB(c.red(), c.green(), c.blue()); }
}

// Windows 11 colors for the frame. Windows 10 ignores them.
void TitleBar::tint(QWidget *w) {
  const Theme &t = Theme::now();
  const HWND h = handle(w);
  const COLORREF border = ref(t.line), caption = ref(w->palette().color(QPalette::Window)), text = ref(t.text);
  DwmSetWindowAttribute(h, 34, &border, sizeof border);
  DwmSetWindowAttribute(h, 35, &caption, sizeof caption);
  DwmSetWindowAttribute(h, 36, &text, sizeof text);
}
void TitleBar::retheme() { tint(window); fitFont(); }

// Tell Qt the caption is gone, so sizes it saves and restores stay right.
void TitleBar::refreshMargins() {
  const HWND h = handle(window);
  RECT frame{};
  AdjustWindowRectExForDpi(&frame, DWORD(GetWindowLongPtrW(h, GWL_STYLE)) | WS_OVERLAPPEDWINDOW, FALSE,
    DWORD(GetWindowLongPtrW(h, GWL_EXSTYLE)), GetDpiForWindow(h));
  const int caption = -int(frame.top);
  if (auto *native = window->windowHandle()->nativeInterface<QNativeInterface::Private::QWindowsWindow>())
    native->setCustomMargins(QMargins(0, -caption, 0, 0));
}
void TitleBar::attach() {
  refreshMargins();
  const MARGINS shadow{0, 0, 1, 0};     // keeps the shadow and rounded corners
  DwmExtendFrameIntoClientArea(handle(window), &shadow);
  SetWindowPos(handle(window), nullptr, 0, 0, 0, 0, SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
}

bool TitleBar::native(void *message, qintptr *result) {
  const MSG *m = static_cast<MSG *>(message);
  const HWND h = m->hwnd;
  if (!window->internalWinId() || h != reinterpret_cast<HWND>(window->internalWinId())) return false;
  if (!(GetWindowLongPtrW(h, GWL_STYLE) & WS_THICKFRAME)) {
    // Full screen has no frame at all, so there is nothing to take away.
    if (m->message != WM_NCCALCSIZE) return false;
    *result = 0;
    return true;
  }
  switch (m->message) {
    case WM_NCCALCSIZE: {
      // Keep the side and bottom edges for resizing. Give the top to Selah.
      auto *r = m->wParam ? &reinterpret_cast<NCCALCSIZE_PARAMS *>(m->lParam)->rgrc[0] : reinterpret_cast<RECT *>(m->lParam);
      const LONG top = r->top;
      DefWindowProcW(h, WM_NCCALCSIZE, m->wParam, m->lParam);
      r->top = top;
      if (IsZoomed(h)) {
        r->top += borderHeight(h);
        // Leave one line free when nothing else does. Otherwise Qt mistakes this for
        // full screen, and an auto-hidden taskbar can't slide back in.
        MONITORINFO screen{};
        screen.cbSize = sizeof screen;
        if (GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &screen) &&
            r->top <= screen.rcMonitor.top && r->bottom >= screen.rcMonitor.bottom) r->bottom = screen.rcMonitor.bottom - 1;
      }
      *result = 0;
      return true;
    }
    case WM_NCHITTEST: {
      const LRESULT edge = DefWindowProcW(h, WM_NCHITTEST, m->wParam, m->lParam);
      if (edge == HTLEFT || edge == HTRIGHT || edge == HTBOTTOM || edge == HTBOTTOMLEFT || edge == HTBOTTOMRIGHT) { *result = edge; return true; }
      POINT pt{GET_X_LPARAM(m->lParam), GET_Y_LPARAM(m->lParam)};
      ScreenToClient(h, &pt);
      RECT client;
      GetClientRect(h, &client);
      if (!IsZoomed(h) && pt.y >= 0 && pt.y < borderHeight(h) * 2 / 3) {
        const int corner = borderHeight(h) * 2;
        *result = pt.x < corner ? HTTOPLEFT : pt.x >= client.right - corner ? HTTOPRIGHT : HTTOP;
        return true;
      }
      const qreal ratio = window->devicePixelRatioF();
      const QPoint p = mapFrom(window, QPoint(int(pt.x / ratio), int(pt.y / ratio)));
      if (isVisible() && maximize->geometry().contains(p)) *result = HTMAXBUTTON;   // shows the snap layouts
      else if (isCaption(p)) *result = p.x() < MarkWidth ? HTSYSMENU : HTCAPTION;
      else *result = HTCLIENT;
      return true;
    }
    case WM_NCMOUSEMOVE: {
      const bool over = m->wParam == HTMAXBUTTON;
      maximize->setHot(over, over && (GetKeyState(VK_LBUTTON) & 0x8000));
      if (over) {
        TRACKMOUSEEVENT track{sizeof track, TME_LEAVE | TME_NONCLIENT, h, 0};
        TrackMouseEvent(&track);
      }
      return false;
    }
    case WM_NCMOUSELEAVE:
    case WM_MOUSEMOVE:
      maximize->setHot(false, false);
      return false;
    case WM_NCLBUTTONDOWN:
    case WM_NCLBUTTONDBLCLK:
      if (m->wParam != HTMAXBUTTON) return false;
      maximize->setHot(true, true);
      *result = 0;
      return true;
    case WM_NCLBUTTONUP:
      if (m->wParam != HTMAXBUTTON) return false;
      maximize->setHot(false, false);
      ShowWindow(h, IsZoomed(h) ? SW_RESTORE : SW_MAXIMIZE);
      *result = 0;
      return true;
    case WM_DPICHANGED:
      QMetaObject::invokeMethod(this, &TitleBar::refreshMargins, Qt::QueuedConnection);
      return false;
    default: return false;
  }
}
#endif

// What ui/js/placement.js needs on macOS, in points with the origin at the top left of the main
// display (the same space Tauri's logical positions use): every display with its visible frame,
// menu bar height and fullscreen state, the active display, the display whose menu bar item was
// clicked, and where the item sits. desktop/mock/mac.js measures the same things.
//
// The menu bar item is the tray icon (tray.rs). Its picture is drawn here at 2x, 18 pt high.
use objc2::{rc::Retained, runtime::AnyObject, sel, MainThreadMarker};
use objc2_app_kit::{NSAccessibility, NSEvent, NSScreen, NSStatusBar, NSWorkspace};
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSObjectProtocol, NSPoint, NSRect, NSSize, NSString};
use serde_json::{json, Value};
use std::{ffi::c_void, sync::Mutex};
use tauri::tray::TrayIcon;

#[derive(Clone, Copy)]
struct Rect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

impl Rect {
    fn has(&self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.w && y >= self.y && y < self.y + self.h
    }
    fn mid(&self) -> (f64, f64) {
        (self.x + self.w / 2.0, self.y + self.h / 2.0)
    }
    fn json(&self) -> Value {
        json!({"x": self.x, "y": self.y, "w": self.w, "h": self.h})
    }
}

// Where the pointer was when the item was last clicked, top-left points.
static CLICKED: Mutex<Option<(f64, f64)>> = Mutex::new(None);

// AppKit counts y up from the bottom of the main display; Tauri and placement.js count down from its top.
fn flip(r: NSRect, top: f64) -> Rect {
    Rect { x: r.origin.x, y: top - (r.origin.y + r.size.height), w: r.size.width, h: r.size.height }
}

fn main_top(mtm: MainThreadMarker) -> f64 {
    NSScreen::screens(mtm).firstObject().map(|s| s.frame().size.height).unwrap_or(0.0)
}

// The tray's left click, on the main thread: remember which display's item it was.
pub fn item_clicked() {
    dispatch2::run_on_main(|mtm| {
        let p = NSEvent::mouseLocation();
        *CLICKED.lock().unwrap_or_else(|e| e.into_inner()) = Some((p.x, main_top(mtm) - p.y));
    });
}

// The menu bar item's frame in AppKit coordinates [x, y, w, h], or None before it exists.
pub fn item_frame(tray: &TrayIcon) -> Option<[f64; 4]> {
    tray.with_inner_tray_icon(|t| {
        let mtm = MainThreadMarker::new()?;
        let frame = t.ns_status_item()?.button(mtm)?.window()?.frame();
        Some([frame.origin.x, frame.origin.y, frame.size.width, frame.size.height])
    })
    .ok()
    .flatten()
}

// The picture is RGBA at 2x (ui/js/menubar-item.js), so it shows at half its pixel size: 18 pt high.
// Not a template image, so its colours stay. title: the words in it, for VoiceOver.
pub fn set_item(tray: &TrayIcon, icon: Option<(Vec<u8>, u32, u32)>, title: Option<String>) -> Result<(), String> {
    let icon = match icon {
        Some((rgba, w, h)) if rgba.len() == (w * h * 4) as usize => {
            Some(tray_icon::Icon::from_rgba_with_scale(rgba, w, h, 2.0).map_err(|e| e.to_string())?)
        }
        _ => None,
    };
    tray.with_inner_tray_icon(move |t| {
        if let Some(icon) = icon {
            if let Err(e) = t.set_icon(Some(icon)) {
                eprintln!("Noodle: menu bar item: {e}");
            }
        }
        if let (Some(title), Some(mtm)) = (title, MainThreadMarker::new()) {
            if let Some(button) = t.ns_status_item().and_then(|s| s.button(mtm)) {
                button.setAccessibilityLabel(Some(&NSString::from_str(&title)));
            }
        }
    })
    .map_err(|e| e.to_string())
}

// item: from item_frame. Measured on the main thread.
pub fn desk(item: Option<[f64; 4]>) -> Value {
    dispatch2::run_on_main(move |mtm| measure(mtm, item))
}

fn measure(mtm: MainThreadMarker, item: Option<[f64; 4]>) -> Value {
    let screens = NSScreen::screens(mtm);
    let top = main_top(mtm);
    let thickness = NSStatusBar::systemStatusBar().thickness();
    let windows = window_list();
    let me = std::process::id() as i64;

    let frames: Vec<Rect> = screens.iter().map(|s| flip(s.frame(), top)).collect();
    let index_at = |x: f64, y: f64| frames.iter().position(|f| f.has(x, y));
    // the menu bar item and the pointer on it: a hidden menu bar may sit just above its display
    let column_at = |x: f64, y: f64| index_at(x, y).or_else(|| frames.iter().position(|f| x >= f.x && x < f.x + f.w));

    let mut monitors = Vec::new();
    for (s, frame) in screens.iter().zip(&frames) {
        let visible = flip(s.visibleFrame(), top);
        // the notch: the safe area starts below it (macOS 12 and later)
        let notch = if s.respondsToSelector(sel!(safeAreaInsets)) { s.safeAreaInsets().top } else { 0.0 };
        // the menu bar is what the visible frame leaves out at the top; when it hides itself, its usual height
        let shown = visible.y - frame.y;
        let menu_bar = if shown > 0.0 { shown } else { notch.max(thickness) };
        // another app's fullscreen Space: one of its windows covers the whole display
        let fs = windows.iter().any(|w| w.layer == 0 && w.pid != me && same(&w.rect, frame));
        let work = if fs { *frame } else { visible };
        let name = s.localizedName().to_string();
        let mut m = frame.json();
        m["name"] = json!(name);
        m["work"] = work.json();
        m["scale"] = json!(1);
        m["fs"] = json!(fs);
        m["menuBar"] = json!(menu_bar);
        m["builtIn"] = json!(notch > 0.0);
        monitors.push(m);
    }

    // The active display: the frontmost app's front window, else the pointer.
    let pointer = {
        let p = NSEvent::mouseLocation();
        index_at(p.x, top - p.y)
    };
    let front = NSWorkspace::sharedWorkspace().frontmostApplication().map(|a| a.processIdentifier() as i64);
    let active = front
        .filter(|&pid| pid != me)
        .and_then(|pid| windows.iter().find(|w| w.pid == pid && w.layer == 0))
        .and_then(|w| {
            let (x, y) = w.rect.mid();
            index_at(x, y)
        })
        .or(pointer)
        .unwrap_or(0);

    // The item sits at the same distance from the right edge on every display's menu bar.
    let item = item.map(|[x, y, w, h]| flip(NSRect::new(NSPoint::new(x, y), NSSize::new(w, h)), top));
    let from_right = item.and_then(|it| {
        let (x, y) = it.mid();
        let f = frames[column_at(x, y)?];
        Some((f.x + f.w - it.x, it.w))
    });
    let items: Vec<Value> = frames
        .iter()
        .map(|f| {
            // before the item exists: about where a new one goes, left of the system's own
            let (d, w) = from_right.unwrap_or((240.0, 60.0));
            json!({"x": f.x + f.w - d, "w": w})
        })
        .collect();

    let clicked = *CLICKED.lock().unwrap_or_else(|e| e.into_inner());
    let anchor = clicked
        .and_then(|(x, y)| column_at(x, y))
        .or_else(|| item.and_then(|it| column_at(it.mid().0, it.mid().1)))
        .unwrap_or(active);

    json!({
        "os": "mac", "monitors": monitors, "primary": 0, "active": active, "anchor": anchor,
        "items": items, "pill": null, "pillAt": null,
    })
}

fn same(a: &Rect, b: &Rect) -> bool {
    (a.x - b.x).abs() < 1.0 && (a.y - b.y).abs() < 1.0 && (a.w - b.w).abs() < 1.0 && (a.h - b.h).abs() < 1.0
}

struct Win {
    pid: i64,
    layer: i64,
    rect: Rect,
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGWindowListCopyWindowInfo(option: u32, relative_to: u32) -> *mut c_void;
}

const ON_SCREEN_ONLY: u32 = 1 << 0;
const EXCLUDE_DESKTOP: u32 = 1 << 4;

// The windows on screen now, front to back, in top-left points. Owner, layer and bounds need no
// Screen Recording permission (window titles would).
fn window_list() -> Vec<Win> {
    let raw = unsafe { CGWindowListCopyWindowInfo(ON_SCREEN_ONLY | EXCLUDE_DESKTOP, 0) };
    let Some(list) = (unsafe { Retained::<NSArray<NSDictionary>>::from_raw(raw.cast()) }) else {
        return Vec::new();
    };
    list.iter()
        .filter_map(|d| {
            let b = get(&d, "kCGWindowBounds")?.downcast::<NSDictionary>().ok()?;
            let rect = Rect { x: num(&b, "X")?, y: num(&b, "Y")?, w: num(&b, "Width")?, h: num(&b, "Height")? };
            // an invisible window the size of the display is not a fullscreen app
            if num(&d, "kCGWindowAlpha").unwrap_or(1.0) <= 0.0 {
                return None;
            }
            Some(Win { pid: num(&d, "kCGWindowOwnerPID")? as i64, layer: num(&d, "kCGWindowLayer")? as i64, rect })
        })
        .collect()
}

fn get(d: &NSDictionary, key: &str) -> Option<Retained<AnyObject>> {
    d.objectForKey(NSString::from_str(key).as_ref())
}

fn num(d: &NSDictionary, key: &str) -> Option<f64> {
    get(d, key)?.downcast::<NSNumber>().ok().map(|n| n.doubleValue())
}

// Every window Fasla opens, and where it goes. desktop/mock/mock.js plays this part in a browser
// and the UI is tested against it, so keep the two in step.
//
// Windows, by label:
//   brain       hidden, runs core/
// Where each one goes is ui/js/placement.js, which the brain runs: place() sends it what it needs
// and the brain answers with put. desktop/mock/ plays this side and asks the same way.
//
//   pill        always on top, above the taskbar corner (or where it was dragged)
//   popover     the menu, on the pill; hides when it loses focus
//   card        the panel on the pill: a break is due, eyes, hello; or only Noodle looking out (clicks go through)
//   alert-<i>   the panel on every monitor: you ignored it, the last call, the ten seconds before the break
//   glow-<i>    the room at the last call (dim, warm at the edges), whole monitor, clicks go through
//   take-<i>    the break itself, whole monitor
//   settings, stats   ordinary windows
//
// macOS: no pill (the menu bar item in tray.rs is Noodle's home), everything hangs from the menu
// bar, and geometry and window sizes are in points. Levels and Spaces are set in platform/mac.
//
// Never hold the lock while calling a window method: window calls from a command thread wait for
// the main thread, and the main thread may be waiting for the lock in on_window_event.
use crate::{files, platform};
use serde::Deserialize;
use serde_json::json;
use std::{
    collections::HashMap,
    sync::{Mutex, MutexGuard},
    time::{Duration, Instant},
};
use tauri::{
    AppHandle, Emitter, Manager, Monitor, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window, WindowEvent,
};
#[cfg(not(target_os = "macos"))]
use tauri::{PhysicalPosition, PhysicalSize};
#[cfg(target_os = "macos")]
use tauri::{LogicalPosition, LogicalSize};

// What bridge.js calls `os`. A build that says nothing is the Windows one.
#[cfg(target_os = "macos")]
const OS: Option<&str> = Some("mac");
#[cfg(not(target_os = "macos"))]
const OS: Option<&str> = None;

// Every webview must get the same arguments, or WebView2 refuses to create the later ones.
// They stop Chromium slowing timers in hidden and covered windows, which the brain is.
#[cfg(windows)]
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
    --disable-background-timer-throttling --disable-renderer-backgrounding \
    --disable-backgrounding-occluded-windows";

#[derive(Deserialize, Default, Clone, PartialEq)]
pub struct Want {
    card: Option<String>,  // "toast" (clicks go through), or the panel's kind in core/panels.js
    alert: Option<String>, // "late", "final" or "warning"
    #[serde(default)]
    glow: bool,
    #[serde(default)]
    gray: bool,
    #[serde(default)]
    takeover: bool,
}

#[derive(Default)]
struct Inner {
    want: Want,
    sizes: HashMap<String, (f64, f64)>, // the size each page last asked for, in CSS px
    pill_at: Option<(i32, i32)>,        // where the user dragged the pill to, if anywhere
    pill_placed: Option<(i32, i32)>,    // where we last put it ourselves
    popover_hidden: Option<Instant>,
    after: HashMap<String, After>,      // what to do once the brain has placed a window
}

enum After {
    Reveal,
    Focus,
}

#[derive(Default)]
pub struct Shell(Mutex<Inner>);

fn inner(app: &AppHandle) -> MutexGuard<'_, Inner> {
    app.state::<Shell>().inner().0.lock().unwrap_or_else(|e| e.into_inner())
}

// ---- making windows

fn role_of(label: &str) -> (&str, Option<usize>) {
    match label.split_once('-') {
        Some((role, i)) => (role, i.parse().ok()),
        None => (label, None),
    }
}

fn build(app: &AppHandle, label: &str, role: &str, kind: Option<&str>) -> tauri::Result<WebviewWindow> {
    // bridge.js reads this before anything else runs
    let mut noodle = json!({"w": role, "label": label, "kind": kind});
    if let Some(os) = OS {
        noodle["os"] = json!(os);
    }
    let boot = format!("window.__NOODLE__ = {noodle};");
    let b = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .initialization_script(&boot)
        .visible(false);
    #[cfg(windows)]
    let b = b.additional_browser_args(BROWSER_ARGS);
    // WebKit slows a hidden page's timers (macOS 14+ lets us say no); and a click on a card of an
    // app in the background should press the button, not only bring the app forward
    #[cfg(target_os = "macos")]
    let b = match role {
        "brain" => b.background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled),
        "popover" | "card" | "alert" | "take" => b.accept_first_mouse(true),
        _ => b,
    };
    let b = match role {
        "settings" | "stats" => b
            .title(if role == "stats" { "Fasla · all history" } else { "Fasla settings" })
            .inner_size(760.0, 780.0)
            .min_inner_size(520.0, 480.0)
            .center(),
        _ => b
            .title("Fasla")
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .resizable(false)
            .skip_taskbar(true)
            .always_on_top(true)
            .focused(false)
            .inner_size(10.0, 10.0),
    };
    let b = if matches!(role, "brain" | "glow") { b.focusable(false) } else { b };
    #[cfg(target_os = "macos")]
    {
        let w = b.build()?;
        platform::prepare(&w);
        Ok(w)
    }
    #[cfg(not(target_os = "macos"))]
    b.build()
}

// The brain, the pill and the (hidden) popover live for the whole run. macOS has no pill.
pub fn start(app: &AppHandle) -> tauri::Result<()> {
    if let Some(at) = files::read(app, "place").get("pill").and_then(|p| serde_json::from_value::<(i32, i32)>(p.clone()).ok()) {
        inner(app).pill_at = Some(at);
    }
    build(app, "brain", "brain", None)?;
    #[cfg(not(target_os = "macos"))]
    build(app, "pill", "pill", None)?;
    build(app, "popover", "popover", None)?;
    Ok(())
}

// ---- where things go: ui/js/placement.js decides, in the brain. Here we measure and move.

#[cfg(not(target_os = "macos"))]
fn rect_json(x: i32, y: i32, w: u32, h: u32) -> serde_json::Value {
    json!({"x": x, "y": y, "w": w, "h": h})
}

fn monitors(app: &AppHandle) -> Vec<Monitor> {
    app.available_monitors().unwrap_or_default()
}

#[cfg(not(target_os = "macos"))]
fn primary(app: &AppHandle, mons: &[Monitor]) -> usize {
    let p = app.primary_monitor().ok().flatten();
    p.and_then(|p| mons.iter().position(|m| m.position() == p.position())).unwrap_or(0)
}

// The display that gets the break's message and Esc: the primary monitor on Windows, the
// active display on macOS (as placement.js takeKind says).
#[cfg(not(target_os = "macos"))]
fn main_display(app: &AppHandle, mons: &[Monitor]) -> usize {
    primary(app, mons)
}

#[cfg(target_os = "macos")]
fn main_display(app: &AppHandle, mons: &[Monitor]) -> usize {
    geometry(app, mons)["active"].as_u64().unwrap_or(0) as usize
}

// What placement.js needs on macOS, in points: the displays, the menu bar item, what the card and
// the alert show. platform/mac/desk.rs measures.
#[cfg(target_os = "macos")]
fn geometry(app: &AppHandle, _mons: &[Monitor]) -> serde_json::Value {
    let want = inner(app).want.clone();
    let item = app.tray_by_id(crate::tray::ID).and_then(|t| platform::item_frame(&t));
    let mut g = platform::desk(item);
    g["card"] = json!(want.card);
    g["alert"] = json!(want.alert);
    g
}

// What placement.js needs, in physical pixels: the monitors, where the pill is, what the card and the alert show.
#[cfg(not(target_os = "macos"))]
fn geometry(app: &AppHandle, mons: &[Monitor]) -> serde_json::Value {
    let (want, pill_at) = {
        let s = inner(app);
        (s.want.clone(), s.pill_at)
    };
    let pill = app.get_webview_window("pill").and_then(|w| {
        let (p, s) = (w.outer_position().ok()?, w.outer_size().ok()?);
        Some(rect_json(p.x, p.y, s.width, s.height))
    });
    let main = primary(app, mons);
    let mons: Vec<_> = mons
        .iter()
        .map(|m| {
            let (p, s, a) = (m.position(), m.size(), m.work_area());
            let mut r = rect_json(p.x, p.y, s.width, s.height);
            r["work"] = rect_json(a.position.x, a.position.y, a.size.width, a.size.height);
            r["scale"] = json!(m.scale_factor());
            r
        })
        .collect();
    json!({"os": "windows", "monitors": mons, "primary": main, "pill": pill, "pillAt": pill_at, "card": want.card, "alert": want.alert})
}

// Ask the brain where a window goes, from the size its page asked for. It answers with put.
fn place(app: &AppHandle, label: &str) {
    if app.get_webview_window(label).is_none() {
        return;
    }
    let mons = monitors(app);
    if mons.is_empty() {
        return;
    }
    let size = inner(app).sizes.get(label).copied();
    let (role, _) = role_of(label);
    if size.is_none() && !matches!(role, "glow" | "take") {
        return;
    }
    let _ = app.emit("place", json!({"label": label, "size": size, "g": geometry(app, &mons)}));
}

#[derive(Deserialize)]
pub struct Rect {
    x: i32,
    y: i32,
    w: i32,
    h: i32,
}

// The brain's answer: move the window there (or leave it, for null), then show it if it was waiting.
#[tauri::command]
pub async fn put(app: AppHandle, label: String, rect: Option<Rect>) {
    let Some(win) = app.get_webview_window(&label) else { return };
    if let Some(r) = rect {
        if label == "pill" {
            inner(&app).pill_placed = Some((r.x, r.y));
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = win.set_size(PhysicalSize::new(r.w.max(1) as u32, r.h.max(1) as u32));
            let _ = win.set_position(PhysicalPosition::new(r.x, r.y));
        }
        // macOS: points, as measured
        #[cfg(target_os = "macos")]
        {
            let _ = win.set_size(LogicalSize::new(r.w.max(1) as f64, r.h.max(1) as f64));
            let _ = win.set_position(LogicalPosition::new(r.x as f64, r.y as f64));
        }
    }
    let then = inner(&app).after.remove(&label);
    // macOS: level and Spaces again before it shows, in case the window was not ready when made
    #[cfg(target_os = "macos")]
    if then.is_some() {
        platform::prepare(&win);
    }
    match then {
        Some(After::Reveal) => reveal(&win),
        Some(After::Focus) => {
            let _ = win.show();
            let _ = win.set_focus();
        }
        None => {}
    }
    if label == "pill" {
        // whatever hangs off the pill moves with it
        place(&app, "card");
        place(&app, "popover");
    }
}

// The brain has just started listening: ask again for every window that may have been missed.
#[tauri::command]
pub async fn place_all(app: AppHandle) {
    for (label, _) in app.webview_windows() {
        place(&app, &label);
    }
}

// Show without taking focus from what the user is doing, and come to the top of the topmost band.
fn reveal(win: &WebviewWindow) {
    if !win.is_visible().unwrap_or(false) {
        platform::show_no_activate(win);
    }
}

// ---- commands

// The page measured itself; size and place its window, then show it (the popover waits for a click).
#[tauri::command]
pub async fn fit(app: AppHandle, window: WebviewWindow, w: f64, h: f64) {
    let label = window.label().to_string();
    let (role, _) = role_of(&label);
    if !matches!(role, "pill" | "popover" | "card" | "alert") {
        return;
    }
    {
        let mut s = inner(&app);
        s.sizes.insert(label.clone(), (w.ceil(), h.ceil()));
        if role != "popover" {
            s.after.insert(label.clone(), After::Reveal);
        }
    }
    place(&app, &label);
}

// What the brain wants on screen. Same rules as commands.surfaces in mock.js.
#[tauri::command]
pub async fn surfaces(app: AppHandle, want: Want) {
    let was = std::mem::replace(&mut inner(&app).want, want.clone());
    let mons = monitors(&app);
    let n = mons.len().max(1);
    let main = main_display(&app, &mons);

    // the glow first, so cards made after it sit above it
    for i in 0..n {
        let label = format!("glow-{i}");
        if want.glow && app.get_webview_window(&label).is_none() {
            if let Ok(w) = build(&app, &label, "glow", None) {
                let _ = w.set_ignore_cursor_events(true);
                inner(&app).after.insert(label.clone(), After::Reveal);
                place(&app, &label);
            }
        }
    }
    for i in 0..n {
        let label = format!("alert-{i}");
        if want.alert.is_some() {
            match app.get_webview_window(&label) {
                // from the bar to the middle: same window, new spot (the page refits too)
                Some(_) if was.alert != want.alert => place(&app, &label),
                Some(_) => {}
                None => drop(build(&app, &label, "alert", None)),
            }
        }
    }
    match want.card.as_deref() {
        Some(kind) => {
            let w = match app.get_webview_window("card") {
                Some(w) => Some(w),
                None => build(&app, "card", "card", None).ok(),
            };
            if let Some(w) = w {
                let _ = w.set_ignore_cursor_events(kind == "toast");
            }
        }
        None => close(&app, "card"),
    }
    for i in 0..n {
        let label = format!("take-{i}");
        if want.takeover && app.get_webview_window(&label).is_none() {
            let kind = if n == 1 { "both" } else if i == main { "main" } else { "stretch" };
            if build(&app, &label, "take", Some(kind)).is_ok() {
                inner(&app).after.insert(label.clone(), if i == main { After::Focus } else { After::Reveal });
                place(&app, &label);
            }
        }
    }

    // take down what is no longer wanted, on any monitor (one may have been unplugged)
    for (label, _) in app.webview_windows() {
        let (role, _) = role_of(&label);
        let keep = match role {
            "glow" => want.glow,
            "alert" => want.alert.is_some(),
            "take" => want.takeover,
            _ => true,
        };
        if !keep {
            close(&app, &label);
        }
    }

    if want.glow && !was.glow {
        for (label, w) in app.webview_windows() {
            if matches!(role_of(&label).0, "pill" | "card" | "alert") && w.is_visible().unwrap_or(false) {
                platform::raise(&w);
            }
        }
    }
    if want.gray != was.gray {
        // the magnifier is kept on one thread, the main one
        let on = want.gray;
        let _ = app.run_on_main_thread(move || platform::set_grayscale(on));
    }
}

fn close(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.destroy();
        #[cfg(target_os = "macos")]
        let_go(app);
    }
    let mut s = inner(app);
    s.sizes.remove(label);
    s.after.remove(label);
}

// macOS: Fasla may have become the active app (the popover, the break, a click on a card). Once
// none of the windows that want the keyboard is left, the app before us gets focus back.
#[cfg(target_os = "macos")]
fn let_go(app: &AppHandle) {
    // a break on its way (the popover's "take a break now") takes focus itself
    let starting = inner(app).want.takeover;
    let keeps = starting
        || app.webview_windows().into_iter().any(|(label, w)| {
            matches!(role_of(&label).0, "settings" | "stats" | "popover" | "take") && w.is_visible().unwrap_or(false)
        });
    if !keeps {
        platform::let_go();
    }
}

#[tauri::command]
pub async fn toggle_popover(app: AppHandle) {
    toggle(&app);
}

// From the pill, the tray icon, or a second launch of the app.
pub fn toggle(app: &AppHandle) {
    let Some(w) = app.get_webview_window("popover") else { return };
    if w.is_visible().unwrap_or(false) {
        hide(app);
        return;
    }
    // the click that took focus away from the popover should not open it again
    let recent = inner(app).popover_hidden.is_some_and(|t| t.elapsed() < Duration::from_millis(300));
    if recent {
        return;
    }
    inner(app).after.insert("popover".into(), After::Focus);
    place(app, "popover");
}

fn hide(app: &AppHandle) {
    let Some(w) = app.get_webview_window("popover") else { return };
    if w.is_visible().unwrap_or(false) {
        let _ = w.hide();
        inner(app).popover_hidden = Some(Instant::now());
        #[cfg(target_os = "macos")]
        let_go(app);
    }
}

#[tauri::command]
pub async fn hide_popover(app: AppHandle) {
    hide(&app);
}

#[tauri::command]
pub async fn open_window(app: AppHandle, name: String) {
    open(&app, &name).await;
}

pub async fn open(app: &AppHandle, name: &str) {
    if !matches!(name, "settings" | "stats") {
        return;
    }
    let w = match app.get_webview_window(name) {
        Some(w) => {
            let _ = w.unminimize();
            w
        }
        None => match build(app, name, name, None) {
            Ok(w) => w,
            Err(e) => return eprintln!("Fasla: could not open {name}: {e}"),
        },
    };
    // macOS: a new one goes in the middle of the active display (placement.js), then shows
    #[cfg(target_os = "macos")]
    if !w.is_visible().unwrap_or(false) {
        {
            let mut s = inner(app);
            s.sizes.insert(name.to_string(), (760.0, 780.0));
            s.after.insert(name.to_string(), After::Focus);
        }
        place(app, name);
        return;
    }
    let _ = w.show();
    let _ = w.set_focus();
}

// The mouse went down on the pill and moved: let Windows move the window from here.
#[tauri::command]
pub async fn drag_pill(app: AppHandle, window: WebviewWindow) {
    hide(&app);
    let _ = window.start_dragging();
}

// ---- window events, on the main thread

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let app = window.app_handle();
    let label = window.label();
    match event {
        // Alt+F4 does not dismiss a break or a card; settings and stats close as usual
        WindowEvent::CloseRequested { api, .. } if !matches!(label, "settings" | "stats") => api.prevent_close(),
        WindowEvent::Focused(false) if label == "popover" => hide(app),
        WindowEvent::Moved(p) if label == "pill" => pill_moved(app, p.x, p.y),
        #[cfg(target_os = "macos")]
        WindowEvent::Destroyed if matches!(label, "settings" | "stats") => let_go(app),
        _ => {}
    }
}

// A move we did not make is the user dragging the pill: remember it, and keep the card with it.
fn pill_moved(app: &AppHandle, x: i32, y: i32) {
    let by_user = {
        let mut s = inner(app);
        let ours = s.pill_placed.is_some_and(|(px, py)| (px - x).abs() <= 2 && (py - y).abs() <= 2);
        if !ours {
            s.pill_at = Some((x, y));
            s.pill_placed = Some((x, y));
        }
        !ours
    };
    if by_user {
        let _ = files::write(app, "place", &json!({"pill": [x, y]}));
        place(app, "card");
    }
}

// Window levels, Spaces, showing without taking focus, sounds. AppKit calls, on the main thread.
// The rules are in desktop/ui/js/placement.js (Levels and Spaces) and desktop/mock/mac.js.
use dispatch2::{run_on_main, DispatchQueue};
use objc2::MainThreadMarker;
use objc2_app_kit::{NSApplication, NSSound, NSWindow, NSWindowCollectionBehavior};
use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};
use tauri::WebviewWindow;

const STATUS: isize = 25; // NSStatusWindowLevel, just above the menu bar (24)
const POP_UP_MENU: isize = 101; // NSPopUpMenuWindowLevel
const SCREEN_SAVER: isize = 1000; // NSScreenSaverWindowLevel, above the Dock and the menu bar

// Run f with the window's NSWindow on the main thread, and wait for it.
fn with_ns_window(win: &WebviewWindow, f: impl FnOnce(&NSWindow, MainThreadMarker) + Send + 'static) {
    let win = win.clone();
    run_on_main(move |mtm| {
        let Ok(ptr) = win.ns_window() else { return };
        if ptr.is_null() {
            return;
        }
        // Tauri's NSWindow (a TaoWindow), alive as long as `win` is
        f(unsafe { &*(ptr as *const NSWindow) }, mtm);
    });
}

// Right after a window is made, before it shows: its level, and every Space it may appear in.
// Every Noodle window but settings and stats joins all Spaces and may sit beside another app's
// fullscreen window, so cards and the break reach a display that is in a fullscreen Space.
pub fn prepare(win: &WebviewWindow) {
    let role = win.label().split('-').next().unwrap_or_default();
    let level = match role {
        "glow" => STATUS,
        "popover" | "card" | "alert" => POP_UP_MENU,
        "take" => SCREEN_SAVER,
        _ => return,
    };
    with_ns_window(win, move |w, _| {
        w.setLevel(level);
        w.setCollectionBehavior(
            NSWindowCollectionBehavior::CanJoinAllSpaces
                | NSWindowCollectionBehavior::FullScreenAuxiliary
                | NSWindowCollectionBehavior::Stationary
                | NSWindowCollectionBehavior::IgnoresCycle,
        );
        w.setHidesOnDeactivate(false);
    });
}

// Show without making Noodle the active app: the user keeps typing where they were.
pub fn show_no_activate(win: &WebviewWindow) {
    with_ns_window(win, |w, _| w.orderFrontRegardless());
}

// To the top of its level, still without taking focus.
pub fn raise(win: &WebviewWindow) {
    with_ns_window(win, |w, _| {
        if w.isVisible() {
            w.orderFrontRegardless();
        }
    });
}

// macOS cannot grey other apps; the glow page draws a dark wash instead, and the brain never asks.
pub fn set_grayscale(_on: bool) {}

// The brain's names, as system sounds: "complete" when a break is done, "dialog-warning" when the
// ladder gets loud.
pub fn beep(name: &str) {
    let sound = if name == "complete" { "Glass" } else { "Funk" };
    DispatchQueue::main().exec_async(move || {
        if let Some(s) = NSSound::soundNamed(&NSString::from_str(sound)) {
            s.play();
        }
    });
}

// Noodle became the active app for the popover, the break, or a click on a card or the nag. When
// that window goes and no settings or stats window is open, hand focus back to the app before us.
pub fn let_go() {
    DispatchQueue::main().exec_async(|| {
        let Some(mtm) = MainThreadMarker::new() else { return };
        let app = NSApplication::sharedApplication(mtm);
        if app.isActive() {
            app.deactivate();
        }
    });
}

// The brain must keep counting while every window is hidden: no App Nap. Idle sleep is still allowed.
pub fn keep_awake() {
    let token = NSProcessInfo::processInfo().beginActivityWithOptions_reason(
        NSActivityOptions::UserInitiatedAllowingIdleSystemSleep,
        &NSString::from_str("Noodle counts the minutes to your next break"),
    );
    std::mem::forget(token);
}

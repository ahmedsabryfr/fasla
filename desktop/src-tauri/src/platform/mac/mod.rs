// The macOS sensors, and the AppKit calls Tauri does not cover. None of them asks for a permission:
// each reads something the system shows any app. See desktop/README.md for what each one misses.
mod desk;
mod focus;
mod media;
mod power;
mod session;
mod share;
mod window;

pub use desk::{desk, item_clicked, item_frame, set_item};
pub use session::watch_session;
pub use window::{beep, keep_awake, let_go, prepare, raise, set_grayscale, show_no_activate};

use super::Sensed;

// Nothing to set up: the sensor thread makes only C calls.
pub fn init_thread() {}

pub fn sense() -> Sensed {
    let mut reasons = Vec::new();
    if media::mic_in_use() {
        reasons.push("mic");
    }
    if media::camera_in_use() {
        reasons.push("camera");
    }
    if share::sharing() {
        reasons.push("share");
    }
    if power::video() {
        reasons.push("video");
    }
    if focus::on() {
        reasons.push("dnd");
    }
    Sensed { reasons, idle_ms: idle_ms() }
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventSourceSecondsSinceLastEventType(state: i32, event_type: u32) -> f64;
}

const HID_SYSTEM_STATE: i32 = 1; // kCGEventSourceStateHIDSystemState: real keyboard, mouse, trackpad
const ANY_INPUT: u32 = !0; // kCGAnyInputEventType

// Time since the last key or mouse input. Needs no Input Monitoring permission.
fn idle_ms() -> u64 {
    let secs = unsafe { CGEventSourceSecondsSinceLastEventType(HID_SYSTEM_STATE, ANY_INPUT) };
    if secs.is_finite() && secs > 0.0 {
        (secs * 1000.0) as u64
    } else {
        0
    }
}

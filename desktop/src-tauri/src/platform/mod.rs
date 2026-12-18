// Everything that talks to the OS directly. Windows and macOS have the real thing; other systems
// get stubs so the crate still builds there (Linux keeps the GNOME extension).
#[cfg(windows)]
mod win;
#[cfg(windows)]
pub use win::*;

#[cfg(target_os = "macos")]
mod mac;
#[cfg(target_os = "macos")]
pub use mac::*;

#[cfg(not(any(windows, target_os = "macos")))]
mod other;
#[cfg(not(any(windows, target_os = "macos")))]
pub use other::*;

// What the sensors see right now. Reasons use the core's names: mic, camera, share, video, dnd.
pub struct Sensed {
    pub reasons: Vec<&'static str>,
    pub idle_ms: u64,
}

// The brain asks for a sound only when the sounds setting is on.
#[tauri::command]
pub async fn sound(name: String) {
    beep(&name);
}

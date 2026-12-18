// Updates from GitHub Releases, through Tauri's updater plugin. The endpoint, the public key and the
// Windows install mode are in tauri.conf.json (plugins.updater). When to look and when to ask is
// core/updates.js, run by the brain; this side only does the three things a web page must not:
// fetch the manifest, download the installer and check its signature, and install it.
//
// The UI never gets more than {version, notes}, and sends back nothing but "check" and "install".
// The request is one fixed URL: nothing about the user or this install goes with it.
use serde_json::{json, Value};
use std::{thread, time::Duration};
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::UpdaterExt;

// The brain saves the timer when it hears `quit` (as with the tray's Quit). Give it a moment.
fn save_first(app: &AppHandle) {
    let _ = app.emit("quit", json!({}));
    thread::sleep(Duration::from_millis(600));
}

// Is there a newer version? {version, notes} or null. Any failure (offline, GitHub down, a broken
// manifest) is an error the brain keeps to itself.
#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Option<Value>, String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?;
    Ok(update.map(|u| json!({"version": u.version, "notes": u.body})))
}

// The user clicked "Update now". Looks again (so what is installed is what GitHub offers now),
// downloads, verifies the signature (the plugin refuses anything else) and installs.
//   Windows: the plugin starts the NSIS installer (passive, with /R so the installer starts the new
//            version) and exits this process itself. This function does not return there.
//   macOS:   the plugin swaps the .app in place; we then restart into it.
// An error leaves the old version running; the brain shows one plain card.
#[tauri::command]
pub async fn update_install(app: AppHandle) -> Result<(), String> {
    let hook = app.clone();
    let updater = app
        .updater_builder()
        // Windows only: runs just before the installer starts and the process exits
        .on_before_exit(move || {
            save_first(&hook);
            hook.cleanup_before_exit();
        })
        .build()
        .map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Err("there is no newer version".into());
    };

    let progress = app.clone();
    let mut done: u64 = 0;
    update
        .download_and_install(
            move |chunk, total| {
                done += chunk as u64;
                let _ = progress.emit("update-progress", json!({"done": done, "total": total}));
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;

    // Windows never gets here. macOS: the new app is in place.
    save_first(&app);
    app.restart()
}

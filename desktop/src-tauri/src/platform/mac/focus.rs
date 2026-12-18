// Is a Focus on (Do Not Disturb, Work, Sleep, ...)? The public way (INFocusStatusCenter) asks the
// user for permission and needs an entitlement, so this reads the file Control Centre writes when
// a Focus is turned on by hand: ~/Library/DoNotDisturb/DB/Assertions.json. Best effort:
//   - a Focus turned on by a schedule, an app or a place is not in this file, so it reads as off;
//   - the file is not a documented format and may move in a later macOS;
//   - if macOS refuses the read (it never asks), the answer is off.
// The file is read again only when it changes.
use serde_json::Value;
use std::{fs, path::PathBuf, sync::Mutex, time::SystemTime};

static LAST: Mutex<Option<(SystemTime, bool)>> = Mutex::new(None);

pub fn on() -> bool {
    let Some(home) = std::env::var_os("HOME") else { return false };
    let path = PathBuf::from(home).join("Library/DoNotDisturb/DB/Assertions.json");
    let Ok(changed) = fs::metadata(&path).and_then(|m| m.modified()) else { return false };
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((t, was)) = *last {
        if t == changed {
            return was;
        }
    }
    let now = fs::read(&path)
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .is_some_and(|j| any_assertion(&j));
    *last = Some((changed, now));
    now
}

// {"data": [{"storeAssertionRecords": [...]}]}: a record is a Focus that someone turned on.
fn any_assertion(j: &Value) -> bool {
    j["data"].as_array().is_some_and(|data| {
        data.iter()
            .any(|d| d["storeAssertionRecords"].as_array().is_some_and(|r| !r.is_empty()))
    })
}

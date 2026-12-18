// Is something playing a video or presenting? Players, browsers playing a video, Keynote and video
// calls all keep the display awake with a power assertion. Any process but ours holding one counts.
// So do tools that keep the Mac awake on purpose (caffeinate -d, Amphetamine): they say "do not
// disturb the screen" as well.
use objc2::rc::Retained;
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSString};
use std::{ffi::c_void, ptr::null_mut};

#[link(name = "IOKit", kind = "framework")]
extern "C" {
    fn IOPMCopyAssertionsByProcess(by_pid: *mut *mut c_void) -> i32;
}

// kIOPMAssertionTypePreventUserIdleDisplaySleep, and its old name
const KEEP_SCREEN_ON: &[&str] = &["PreventUserIdleDisplaySleep", "NoDisplaySleepAssertion"];

pub fn video() -> bool {
    let mut raw: *mut c_void = null_mut();
    if unsafe { IOPMCopyAssertionsByProcess(&mut raw) } != 0 {
        return false;
    }
    // CFDictionary {pid: [assertion]} is the same object as an NSDictionary; we own this copy
    let Some(by_pid) = (unsafe { Retained::<NSDictionary<NSNumber, NSArray<NSDictionary>>>::from_raw(raw.cast()) }) else {
        return false;
    };
    let me = std::process::id() as i32;
    let (pids, lists) = by_pid.to_vecs();
    pids.iter().zip(lists.iter()).any(|(pid, list)| pid.intValue() != me && list.iter().any(|a| keeps_screen_on(&a)))
}

fn keeps_screen_on(a: &NSDictionary) -> bool {
    let get = |k: &str| a.objectForKey(NSString::from_str(k).as_ref());
    let kind = get("AssertType").and_then(|v| v.downcast::<NSString>().ok()).map(|s| s.to_string());
    // AssertLevel is 255 while held, 0 once released
    let on = get("AssertLevel").and_then(|v| v.downcast::<NSNumber>().ok()).is_none_or(|n| n.intValue() != 0);
    on && kind.is_some_and(|k| KEEP_SCREEN_ON.contains(&k.as_str()))
}

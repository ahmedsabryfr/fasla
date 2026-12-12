// Screen lock and unlock. The lock screen posts com.apple.screenIsLocked and screenIsUnlocked to
// every app; sleep, wake and a switch to another user come from NSWorkspace. Waking up does not
// mean unlocked: if the lock screen is up, we wait for screenIsUnlocked.
use block2::RcBlock;
use objc2::rc::Retained;
use objc2_app_kit::{
    NSWorkspace, NSWorkspaceDidWakeNotification, NSWorkspaceSessionDidBecomeActiveNotification,
    NSWorkspaceSessionDidResignActiveNotification, NSWorkspaceWillSleepNotification,
};
use objc2_foundation::{
    NSDictionary, NSDistributedNotificationCenter, NSNotification, NSNotificationCenter, NSNumber,
    NSOperationQueue, NSString,
};
use std::{ffi::c_void, ptr::NonNull, sync::OnceLock};

static ON_LOCK: OnceLock<Box<dyn Fn(bool) + Send + Sync>> = OnceLock::new();

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGSessionCopyCurrentDictionary() -> *mut c_void;
}

// on_lock(true) when the session locks, on_lock(false) when it unlocks.
pub fn watch_session(on_lock: impl Fn(bool) + Send + Sync + 'static) {
    if ON_LOCK.set(Box::new(on_lock)).is_err() {
        return;
    }
    dispatch2::run_on_main(|_mtm| {
        let queue = NSOperationQueue::mainQueue();
        let lock_screen = NSDistributedNotificationCenter::defaultCenter();
        observe(&lock_screen, &NSString::from_str("com.apple.screenIsLocked"), &queue, || tell(true));
        observe(&lock_screen, &NSString::from_str("com.apple.screenIsUnlocked"), &queue, || tell(false));
        let ws = NSWorkspace::sharedWorkspace().notificationCenter();
        unsafe {
            observe(&ws, NSWorkspaceWillSleepNotification, &queue, || tell(true));
            observe(&ws, NSWorkspaceDidWakeNotification, &queue, back);
            observe(&ws, NSWorkspaceSessionDidResignActiveNotification, &queue, || tell(true));
            observe(&ws, NSWorkspaceSessionDidBecomeActiveNotification, &queue, back);
        }
    });
}

fn tell(locked: bool) {
    if let Some(f) = ON_LOCK.get() {
        f(locked);
    }
}

// Awake again, or this user is back: unlocked only if no lock screen is up.
fn back() {
    if !screen_locked() {
        tell(false);
    }
}

// Observers live for the whole run, so their tokens are never removed.
fn observe(center: &NSNotificationCenter, name: &NSString, queue: &NSOperationQueue, f: fn()) {
    let block = RcBlock::new(move |_: NonNull<NSNotification>| f());
    let token = unsafe { center.addObserverForName_object_queue_usingBlock(Some(name), None, Some(queue), &block) };
    std::mem::forget(token);
}

fn screen_locked() -> bool {
    let raw = unsafe { CGSessionCopyCurrentDictionary() };
    let Some(d) = (unsafe { Retained::<NSDictionary<NSString>>::from_raw(raw.cast()) }) else { return false };
    d.objectForKey(&NSString::from_str("CGSSessionScreenIsLocked"))
        .and_then(|v| v.downcast::<NSNumber>().ok())
        .is_some_and(|n| n.boolValue())
}

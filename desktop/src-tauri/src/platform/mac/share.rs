// Is the screen being shared? macOS has no API that says so without the Screen Recording
// permission (and even with it, only window titles to guess from). Best effort, as the settings
// say: Apple's own Screen Sharing and Remote Management start screensharingd for a session, so
// that process running means someone is looking at this Mac. Zoom, Meet, Teams and the like are
// not seen. Checked every few seconds, since it walks the process list.
use std::{
    ffi::c_void,
    sync::Mutex,
    time::{Duration, Instant},
};

const DAEMONS: &[&str] = &["screensharingd"];
const EVERY: Duration = Duration::from_secs(5);

static LAST: Mutex<Option<(Instant, bool)>> = Mutex::new(None);

pub fn sharing() -> bool {
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((t, was)) = *last {
        if t.elapsed() < EVERY {
            return was;
        }
    }
    let now = running(DAEMONS);
    *last = Some((Instant::now(), now));
    now
}

fn running(names: &[&str]) -> bool {
    unsafe {
        let n = libc::proc_listallpids(std::ptr::null_mut(), 0);
        if n <= 0 {
            return false;
        }
        let mut pids = vec![0 as libc::pid_t; n as usize + 32];
        let bytes = (pids.len() * std::mem::size_of::<libc::pid_t>()) as libc::c_int;
        let n = libc::proc_listallpids(pids.as_mut_ptr() as *mut c_void, bytes);
        pids.truncate(n.max(0) as usize);
        pids.iter().any(|&pid| {
            let mut buf = [0u8; 64];
            let len = libc::proc_name(pid, buf.as_mut_ptr() as *mut c_void, buf.len() as u32);
            len > 0 && names.iter().any(|name| &buf[..len as usize] == name.as_bytes())
        })
    }
}

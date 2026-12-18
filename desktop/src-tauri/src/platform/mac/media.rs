// Is the microphone or a camera in use? Plain C calls into CoreAudio and CoreMediaIO, the same
// properties the menu bar's orange and green dots come from. No permission is needed to read them.
use std::{ffi::c_void, ptr::null};

type ObjectId = u32;

#[repr(C)]
struct Address {
    selector: u32,
    scope: u32,
    element: u32,
}

const fn code(s: &[u8; 4]) -> u32 {
    u32::from_be_bytes(*s)
}

const SYSTEM: ObjectId = 1; // kAudioObjectSystemObject, kCMIOObjectSystemObject
const MAIN: u32 = 0; // kAudioObjectPropertyElementMain
const GLOBAL: u32 = code(b"glob");
const INPUT: u32 = code(b"inpt");
const DEVICES: u32 = code(b"dev#"); // kAudioHardwarePropertyDevices, kCMIOHardwarePropertyDevices
const STREAMS: u32 = code(b"stm#"); // kAudioDevicePropertyStreams
const RUNNING_SOMEWHERE: u32 = code(b"gone"); // kAudioDevicePropertyDeviceIsRunningSomewhere, and CMIO's
const PROCESSES: u32 = code(b"prs#"); // kAudioHardwarePropertyProcessObjectList, macOS 14+
const PROCESS_PID: u32 = code(b"ppid"); // kAudioProcessPropertyPID
const RUNNING_INPUT: u32 = code(b"piri"); // kAudioProcessPropertyIsRunningInput

#[link(name = "CoreAudio", kind = "framework")]
extern "C" {
    fn AudioObjectHasProperty(id: ObjectId, address: *const Address) -> u8;
    fn AudioObjectGetPropertyDataSize(
        id: ObjectId,
        address: *const Address,
        qualifier_size: u32,
        qualifier: *const c_void,
        size: *mut u32,
    ) -> i32;
    fn AudioObjectGetPropertyData(
        id: ObjectId,
        address: *const Address,
        qualifier_size: u32,
        qualifier: *const c_void,
        size: *mut u32,
        data: *mut c_void,
    ) -> i32;
}

#[link(name = "CoreMediaIO", kind = "framework")]
extern "C" {
    fn CMIOObjectGetPropertyDataSize(
        id: ObjectId,
        address: *const Address,
        qualifier_size: u32,
        qualifier: *const c_void,
        size: *mut u32,
    ) -> i32;
    fn CMIOObjectGetPropertyData(
        id: ObjectId,
        address: *const Address,
        qualifier_size: u32,
        qualifier: *const c_void,
        size: u32,
        used: *mut u32,
        data: *mut c_void,
    ) -> i32;
}

fn at(selector: u32, scope: u32) -> Address {
    Address { selector, scope, element: MAIN }
}

// A list of object ids (devices, streams, processes); empty when the property is missing.
fn audio_list(id: ObjectId, selector: u32, scope: u32) -> Vec<u32> {
    let a = at(selector, scope);
    let mut size = 0u32;
    unsafe {
        if AudioObjectGetPropertyDataSize(id, &a, 0, null(), &mut size) != 0 || size < 4 {
            return Vec::new();
        }
        let mut out = vec![0u32; size as usize / 4];
        if AudioObjectGetPropertyData(id, &a, 0, null(), &mut size, out.as_mut_ptr().cast()) != 0 {
            return Vec::new();
        }
        out.truncate(size as usize / 4);
        out
    }
}

fn audio_u32(id: ObjectId, selector: u32) -> Option<u32> {
    let a = at(selector, GLOBAL);
    let mut v = 0u32;
    let mut size = 4u32;
    let ok = unsafe { AudioObjectGetPropertyData(id, &a, 0, null(), &mut size, (&mut v as *mut u32).cast()) } == 0;
    ok.then_some(v)
}

// macOS 14 and later list every process doing audio, and say which ones are recording: exact.
// Before that, a device-wide flag: an input device running for anyone. A headset (AirPods) is one
// device for both ways, so music playing on it reads as the mic too.
pub fn mic_in_use() -> bool {
    let procs = at(PROCESSES, GLOBAL);
    if unsafe { AudioObjectHasProperty(SYSTEM, &procs) } != 0 {
        let me = std::process::id();
        return audio_list(SYSTEM, PROCESSES, GLOBAL)
            .into_iter()
            .any(|p| audio_u32(p, RUNNING_INPUT) == Some(1) && audio_u32(p, PROCESS_PID) != Some(me));
    }
    audio_list(SYSTEM, DEVICES, GLOBAL)
        .into_iter()
        .any(|d| !audio_list(d, STREAMS, INPUT).is_empty() && audio_u32(d, RUNNING_SOMEWHERE) == Some(1))
}

fn cmio_devices() -> Vec<u32> {
    let a = at(DEVICES, GLOBAL);
    let mut size = 0u32;
    unsafe {
        if CMIOObjectGetPropertyDataSize(SYSTEM, &a, 0, null(), &mut size) != 0 || size < 4 {
            return Vec::new();
        }
        let mut out = vec![0u32; size as usize / 4];
        let mut used = 0u32;
        if CMIOObjectGetPropertyData(SYSTEM, &a, 0, null(), size, &mut used, out.as_mut_ptr().cast()) != 0 {
            return Vec::new();
        }
        out.truncate(used as usize / 4);
        out
    }
}

// Any camera (built in, USB, Continuity, or virtual) that some process has running.
pub fn camera_in_use() -> bool {
    let a = at(RUNNING_SOMEWHERE, GLOBAL);
    cmio_devices().into_iter().any(|d| {
        let mut v = 0u32;
        let mut used = 0u32;
        let ok = unsafe { CMIOObjectGetPropertyData(d, &a, 0, null(), 4, &mut used, (&mut v as *mut u32).cast()) } == 0;
        ok && v != 0
    })
}

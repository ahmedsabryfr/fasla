# Fasla

A break reminder with a character. Fasla puts Noodle in your top bar, and his posture copies your spine: the longer you sit, the more he slumps. He asks you to stand up, and he gets dramatic when you don't.

![Fasla's menu in the top bar, with Noodle](docs/popover.png)

## What he does

- **Counts your sitting time.** By default you work for 50 minutes, then take a 5 minute break. A thin line next to his face fills up; the minutes show in the last ten.
- **Comes out of the bar.** He looks out two minutes before a break, then drops down with a small panel. Ignore it and he stays there, hanging. Then he comes back bigger, on every screen, then the room goes dim, then the break takes the whole screen.
- **Goes as far as you let him.** Gentle never covers your screen, Balanced does after 15 minutes, Strict takes no excuses.
- **Looks after your eyes.** Every 20 minutes he asks you to look away for 20 seconds. If you want, he asks for a glass of water too.
- **Stays out of the way.** He holds the break while you are on a call, sharing your screen, watching a video or in Do Not Disturb.
- **Knows the prayer times.** Choose your city and he tells you ten minutes before, then shows a calm card that stays until you answer. It comes in calls and Do Not Disturb too; while you share your screen he only waves. The times are worked out on your computer, with the method your country uses. Not for you? Say so once.
- **Has a sister.** Pick Noona instead of Noodle at the first hello, or later in the settings.
- **Counts time away.** If you lock the screen for 5 minutes or more, that was your break.
- **Keeps a history.** Breaks taken, breaks skipped, longest sit, water, and your streak.

| The last call | The break |
| --- | --- |
| ![The room goes dim and Noodle stands in the middle of the screen](docs/06-pressure.png) | ![The full-screen break](docs/07-takeover.png) |

## Where it runs

| Platform | Folder | State |
| --- | --- | --- |
| GNOME Shell 46 to 51 on Linux | `extension/` | Works. Tested on 46 (Ubuntu 24.04), 47 (Fedora 41), 48 (Debian 13), 49 (Fedora 43), 50 and 51 (Fedora 45). |
| Windows 10 and 11 | `desktop/` | Beta. Built by CI, but not yet run on a real Windows machine. |
| macOS 12 and newer | `desktop/` | Beta. Built by CI, but not yet run on a real Mac. |
| KDE | none yet | [Help wanted](CONTRIBUTING.md). The timer is already written, see `core/`. |

## Install on GNOME

You need GNOME Shell 46 or newer, up to 51. Ubuntu 24.04 has 46. Check with `gnome-shell --version`.

```sh
git clone https://github.com/ahmedsabryfr/fasla.git
cd fasla
./install.sh
```

Then log out and log back in. GNOME on Wayland only finds a new extension at login. After that, turn him on:

```sh
gnome-extensions enable fasla@break-reminder
```

Noodle appears in the top bar and says hello a few seconds later.

The extension checks once a day whether a new version is out and tells you. It does not update itself: run the installer again.

**No git?** Each [release](https://github.com/ahmedsabryfr/fasla/releases) has `fasla-gnome.tar.gz`. Unpack it and run the `install.sh` inside. The steps after that are the same.

**To update,** run `git pull && ./install.sh`, then log out and back in.

**To remove,** run `./install.sh --uninstall`.

**Had it when it was called Noodle?** Versions up to 0.1.2 installed as `noodle@break-reminder`. Run the new `install.sh` once. It turns the old extension off, removes it, and copies your settings and history across. Then log out and back in.

[INSTALL.md](INSTALL.md) is the longer guide. It covers a second machine, moving your settings and history across, and what to do when something does not work.

## Install on Windows or macOS (beta)

The Windows and Mac apps are a beta. They are built and checked by CI, but nobody has run them on real hardware yet, so expect bugs. [desktop/README.md](desktop/README.md) lists what is most likely to break. From this version on they update themselves: when a new version is out, Noodle asks before installing it.

**Windows 10 and 11.** Each [release](https://github.com/ahmedsabryfr/fasla/releases) has a `Fasla_..._x64-setup.exe`. The installer is not signed, so SmartScreen warns you. To go on, click "More info", then "Run anyway".

**macOS 12 and newer.** Each release has a `Fasla_..._universal.dmg` for Apple silicon and Intel. Open it and drag Fasla to Applications. The app is not notarised by Apple, so macOS refuses to open it the first time. To go on, open System Settings, then Privacy & Security, and click "Open Anyway" next to Fasla. On macOS 14 and older you can instead Control-click the app and choose Open. If macOS says the app is damaged, run `xattr -dr com.apple.quarantine /Applications/Fasla.app` once.

## How the code is laid out

| Folder | What is in it |
| --- | --- |
| `core/` | The timer, the stats and every line Noodle says. Plain JavaScript with no platform code. [core/README.md](core/README.md) explains how to build an app on it. |
| `extension/` | The GNOME Shell extension. |
| `desktop/` | The Windows and macOS app, built with Tauri 2. |
| `tests/` | Tests for the core, and a script that walks the extension through every state in a headless GNOME Shell. |
| `design/` | The screen designs as HTML. |
| `tools/` | Scripts that draw Noodle's poses and build the release packages. |
| `video/`, `video-collage/` | The launch videos, rendered from code. |

## Tests

The core tests need only gjs.

```sh
for t in engine stats app look settings moves surfaces updates cast characters palette placement poses; do gjs -m tests/$t.test.js; done
```

The same tests run on every push. See [CONTRIBUTING.md](CONTRIBUTING.md) for the headless acceptance run.

## Releases

The version number lives in the repository. Set it, commit, then tag that commit:

```sh
tools/set-version.sh 0.2.0
git commit -am "Version 0.2.0"
git tag v0.2.0
git push origin main v0.2.0
```

The tag starts `.github/workflows/release.yml`. It stops at once if the tag and the files disagree. Otherwise it opens a draft release with the GNOME package, adds the signed Windows installer and the signed Mac app, then adds `latest.json` and publishes the release. Both apps read `latest.json` to learn that a new version is out. If a build fails, the release stays a draft and nobody is told about an update: fix the problem and run the failed jobs again, or delete the draft and the tag.

To say what changed, add `docs/releases/v0.2.0.md` before you tag ([how](docs/releases/README.md)). The update panel shows those lines.

Signing needs two repository secrets, `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Keep the key safe: without it, installed apps can no longer be updated.

## Licence

Fasla is under the MIT licence. See [LICENSE](LICENSE).

## Credits

The fonts are Fredoka, Nunito and Baloo Bhaijaan 2, all under the SIL Open Font License.

Prayer times are calculated with [adhan-js](https://github.com/batoulapps/adhan-js) (MIT). The city list comes from [GeoNames](https://www.geonames.org/) (CC BY 4.0).

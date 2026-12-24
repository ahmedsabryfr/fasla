# Contributing

Fasla is split so that a new platform is a new folder, not a rewrite. The timer, the stats and the words all live in `core/`. A platform only senses, stores and draws.

## Ways to help

- **Build Fasla for another desktop.** KDE has nothing yet. Start with [core/README.md](core/README.md), section "Adding a platform".
- **Run the Windows or Mac build and report what breaks.** Neither has run on real hardware yet. [desktop/README.md](desktop/README.md) lists the parts most likely to need work.
- **Fix a bug or polish the GNOME extension.**

## Rules that keep the platforms the same

1. Do not change how the timer behaves from inside a platform. Change `core/` and its tests, so every platform gets the change.
2. Every line Noodle says lives in `core/copy.js`.
3. `core/` has no dependencies and no platform imports. It must run unchanged in gjs, Node and a browser.

## Running the tests

The core tests need only gjs:

```sh
for t in engine stats app look settings moves surfaces; do gjs -m tests/$t.test.js; done
```

The acceptance run needs GNOME Shell and Node. It starts a headless shell, walks Noodle through every state, and saves a screenshot of each one. It does not touch your real session.

```sh
tests/acceptance.sh /tmp/fasla-accept
```

Fasla supports GNOME Shell 46 to 51, so a change has to work on the other versions too. This runs the same walk on another version inside Docker:

```sh
tests/gnome/run.sh 46 /tmp/fasla-46
```

The first argument is the version: 46 (Ubuntu 24.04), 47 (Fedora 41), 48 (Debian 13), 49 (Fedora 43) or 51 (Fedora 45). Each has its own folder in `tests/gnome/`. The first run builds an image of 1.3 to 2 GB, and later runs reuse it. Remove it with `docker rmi noodle-gnome46`. GNOME 50 is the one on the host, so use `tests/acceptance.sh` for it.

The Windows app has its own checks that run in a browser on any OS. See "Mock mode" in [desktop/README.md](desktop/README.md).

## Trying your change in a real session

```sh
./install.sh
```

Then log out and back in. GNOME on Wayland cannot reload an extension's code while you are logged in.

## Pull requests

- Keep each pull request to one change.
- Add or update a test when you change `core/`.
- The Tests workflow has to pass.

## Releases

A maintainer pushes a tag like `v0.2.0`. The Release workflow runs the tests, builds `fasla-gnome.tar.gz`, the Windows installer and the Mac app, and publishes them with `latest.json`.

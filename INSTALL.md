# Installing Fasla on another machine

This is the full guide for the GNOME version. The short version is in the [README](README.md).

## Before you start

- **GNOME Shell 46 to 51.** Run `gnome-shell --version`. Ubuntu 24.04 has 46. On any other version `install.sh` warns you, and GNOME will probably refuse to load the extension.
- **git, or curl and tar.** The repo is public, so you do not need a GitHub account.

## Step 1: get the code

Pick one.

**With git.** Use this if you want updates with one command later.

```sh
git clone https://github.com/ahmedsabryfr/fasla.git ~/fasla
cd ~/fasla
```

**From a release.** Use this if you only want to install it.

```sh
cd ~
curl -L https://github.com/ahmedsabryfr/fasla/releases/latest/download/fasla-gnome.tar.gz | tar -xz
cd fasla-gnome
```

## Step 2: install

```sh
./install.sh
```

This copies two fonts to `~/.local/share/fonts/fasla` and the extension to `~/.local/share/gnome-shell/extensions/fasla@break-reminder`. It needs no root password.

## Step 3: log out and back in

GNOME on Wayland only finds a new extension at login. There is no way around this.

## Step 4: turn him on

```sh
gnome-extensions enable fasla@break-reminder
```

Noodle appears in the top bar. A few seconds later he introduces himself.

## Bring your settings and history (optional)

Do this if you want the new machine to match the old one.

**Settings.** On the old machine:

```sh
dconf dump /org/gnome/shell/extensions/fasla/ > fasla-settings.ini
```

Copy the file across, then on the new machine:

```sh
dconf load /org/gnome/shell/extensions/fasla/ < fasla-settings.ini
```

**History and streak.** Copy the folder `~/.local/share/fasla` from the old machine to the same place on the new one. Do it while Fasla is off on the new machine (`gnome-extensions disable fasla@break-reminder`), then turn it back on.

The two machines do not sync after this. Each one keeps its own history.

## Updating

With git:

```sh
cd ~/fasla
git pull
./install.sh
```

From a release: download and unpack the new `fasla-gnome.tar.gz`, then run its `install.sh`.

Either way, log out and back in so GNOME loads the new code. Your settings and history are kept.

You do not have to watch for new versions: once a day the extension looks for one and tells you when it is out.

## Coming from Noodle (v0.1.0 to v0.1.2)

Up to v0.1.2 the app was called Noodle and installed as `noodle@break-reminder`. Now the app is Fasla and Noodle is only the character, so the extension has a new name, `fasla@break-reminder`. Get the new version (step 1) and run its `install.sh` once. It:

- turns `noodle@break-reminder` off and deletes it, with its fonts and its picture cache, so you never have two of them in the top bar;
- copies your history, streak and timer from `~/.local/share/noodle-break` to `~/.local/share/fasla`, if that folder does not exist yet;
- copies your settings from `/org/gnome/shell/extensions/noodle-break/` to `/org/gnome/shell/extensions/fasla/`, if Fasla has no settings yet. This needs the `dconf` command; without it Fasla starts with the default settings.

The old history folder and the old settings stay where they were, so nothing is lost if something goes wrong. Once Fasla works, you can delete them:

```sh
rm -rf ~/.local/share/noodle-break
dconf reset -f /org/gnome/shell/extensions/noodle-break/
```

Then log out and back in. If Noodle was on, Fasla starts on its own. If not, turn it on with `gnome-extensions enable fasla@break-reminder`.

## Removing

```sh
./install.sh --uninstall
```

This leaves your history in `~/.local/share/fasla`. Delete that folder too if you want it gone.

## If something does not work

| What you see | What to do |
| --- | --- |
| `gnome-extensions enable` says the extension does not exist | You have not logged out and back in since installing. |
| Noodle is not in the top bar after enabling | Run `gnome-extensions info fasla@break-reminder`. If the state is `OUT OF DATE`, your GNOME Shell is older than 46 or newer than 51. On a newer GNOME, update Fasla: a later release may support it. If it is `ERROR`, see the next row. |
| The state is `ERROR` | Run `journalctl --user -b -g fasla` and open an issue with the output. |
| The text looks plain or the wrong size | The fonts did not load. Run `fc-list \| grep -i fredoka`. If it prints nothing, run `./install.sh` again and log out and back in. |
| Settings do not open | Run `gnome-extensions prefs fasla@break-reminder` in a terminal and read the error. |

## Windows and macOS (beta)

The Windows and Mac apps are a beta. CI builds and checks them, but they have not been run on real hardware yet, so expect bugs. [desktop/README.md](desktop/README.md) lists what to watch for. From v0.1.3 on, both update themselves: when a new version is out, Noodle asks, and the app installs it and starts again.

**Windows 10 and 11.** Download `Fasla_..._x64-setup.exe` from the [releases page](https://github.com/ahmedsabryfr/fasla/releases) and run it. It installs for your user only. The installer is not signed, so SmartScreen warns you: click "More info", then "Run anyway".

**macOS 12 and newer.** Download `Fasla_..._universal.dmg` from the same page, open it and drag Fasla to Applications. It runs on Apple silicon and Intel. The app is not notarised by Apple, so macOS blocks it the first time you open it: go to System Settings, then Privacy & Security, and click "Open Anyway" next to Fasla. On macOS 14 and older, Control-click the app and choose Open instead. If macOS says the app is damaged, run `xattr -dr com.apple.quarantine /Applications/Fasla.app` once.

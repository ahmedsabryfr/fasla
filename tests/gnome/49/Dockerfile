# Fedora 43 ships GNOME Shell 49.
FROM fedora:43
RUN rm -f /etc/yum.repos.d/fedora-cisco-openh264.repo \
    && dnf install -y --setopt=install_weak_deps=False \
      gnome-shell gnome-extensions-app gjs nodejs dbus-daemon dbus-tools glib2 gtk4 libadwaita \
      fontconfig mesa-dri-drivers mesa-libEGL procps-ng python3-dbusmock python3-gobject librsvg2 gnome-settings-daemon \
    && dnf clean all
RUN useradd -m tester
USER tester
ENV XDG_RUNTIME_DIR=/tmp/run
WORKDIR /home/tester

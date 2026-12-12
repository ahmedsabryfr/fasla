# Fedora 41 ships GNOME Shell 47. It is past end of life, so its packages come from the archive.
FROM fedora:41
RUN rm -f /etc/yum.repos.d/fedora-cisco-openh264.repo \
    && sed -i -e 's/^metalink=/#metalink=/' \
      -e 's|^#baseurl=http://download.example/pub/fedora/linux|baseurl=https://archives.fedoraproject.org/pub/archive/fedora/linux|' \
      /etc/yum.repos.d/fedora*.repo \
    && dnf install -y --setopt=install_weak_deps=False \
      gnome-shell gnome-extensions-app gjs nodejs dbus-daemon dbus-tools glib2 gtk4 libadwaita \
      fontconfig mesa-dri-drivers mesa-libEGL procps-ng python3-dbusmock python3-gobject librsvg2 gnome-settings-daemon \
    && dnf clean all
RUN useradd -m tester
USER tester
ENV XDG_RUNTIME_DIR=/tmp/run
WORKDIR /home/tester

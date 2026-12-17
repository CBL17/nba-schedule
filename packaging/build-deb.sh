#!/bin/sh
# Build nba-schedule_<version>_all.deb for the GNOME Shell extension.
# Usage: packaging/build-deb.sh   (output goes to dist/)
set -e
cd "$(dirname "$0")/.."
./sync.sh

UUID="nba-schedule@cbl17.github.io"
VERSION="$(sed -n 's/.*"version": *\([0-9][0-9]*\).*/\1/p' "gnome/$UUID/metadata.json")"
PKG="nba-schedule_${VERSION}_all"
ROOT="$(mktemp -d)"
chmod 755 "$ROOT"
trap 'rm -rf "$ROOT"' EXIT

DEST="$ROOT/usr/share/gnome-shell/extensions/$UUID"
mkdir -p "$DEST" "$ROOT/DEBIAN" "$ROOT/usr/share/doc/nba-schedule"
cp -r "gnome/$UUID"/*.js "gnome/$UUID"/*.json "gnome/$UUID"/*.css "gnome/$UUID"/icons "$DEST/"
cp README.md "$ROOT/usr/share/doc/nba-schedule/"
mkdir -p "$ROOT/usr/lib/nba-schedule" "$ROOT/etc/xdg/autostart"
cp packaging/enable-once.sh "$ROOT/usr/lib/nba-schedule/enable-once"
cp packaging/nba-schedule-enable.desktop "$ROOT/etc/xdg/autostart/"
echo "/etc/xdg/autostart/nba-schedule-enable.desktop" > "$ROOT/DEBIAN/conffiles"

cat > "$ROOT/DEBIAN/control" <<CTRL
Package: nba-schedule
Version: $VERSION
Section: gnome
Priority: optional
Architecture: all
Depends: gnome-shell (>= 45), gir1.2-soup-3.0
Maintainer: CBL17 <89761200+CBL17@users.noreply.github.com>
Homepage: https://github.com/CBL17/nba-schedule
Description: Pacers schedule in the GNOME top bar
 GNOME Shell extension showing upcoming Indiana Pacers games in local
 time, with recent scores. Data comes from ESPN's public site API.
CTRL

cat > "$ROOT/DEBIAN/postinst" <<'POST'
#!/bin/sh
set -e
if [ "$1" = "configure" ]; then
    echo "nba-schedule: log out and back in to see it in the top bar."
fi
POST
chmod 755 "$ROOT/DEBIAN/postinst"
find "$ROOT/usr" "$ROOT/etc" -type d -exec chmod 755 {} +
find "$ROOT/usr" "$ROOT/etc" -type f -exec chmod 644 {} +
chmod 755 "$ROOT/usr/lib/nba-schedule/enable-once"

mkdir -p dist
dpkg-deb --root-owner-group --build "$ROOT" "dist/$PKG.deb"
echo "Built dist/$PKG.deb"

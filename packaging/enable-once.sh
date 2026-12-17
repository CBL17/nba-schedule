#!/bin/sh
# Runs at login (via /etc/xdg/autostart). Turns the extension on the first time
# each user logs in after installing the package, and then never again, so if
# you switch it off in the Extensions app it stays off.
UUID="nba-schedule@cbl17.github.io"
MARKER="${XDG_STATE_HOME:-$HOME/.local/state}/nba-schedule/enabled-once"

[ -e "$MARKER" ] && exit 0

# GNOME Shell may still be starting up; give it a little time.
i=0
while [ $i -lt 15 ]; do
    if gnome-extensions enable "$UUID" 2>/dev/null; then
        mkdir -p "$(dirname "$MARKER")"
        touch "$MARKER"
        exit 0
    fi
    i=$((i + 1))
    sleep 2
done
exit 1

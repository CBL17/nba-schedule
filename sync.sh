#!/bin/sh
# Copy the shared ESPN code into both extensions (each must be self-contained to install).
set -e
cd "$(dirname "$0")"
cp shared/espn.js chrome/espn.js
cp shared/espn.js "gnome/nba-schedule@cbl17.github.io/espn.js"

# nba-schedule

A quick look at the Indiana Pacers schedule, as either a **Chrome extension** or a **GNOME Shell top-bar extension**.

The list opens on the next game. Scroll **down** for later games and **up** for earlier games with final scores. Each game shows:

- `vs OPP` for home games, `@ OPP` for away games
- the date and tip-off time in your computer's local time zone
- for finished games, W/L and the score

Data comes from ESPN's public site API (`site.api.espn.com`). It's free and needs no key, but it's unofficial, so ESPN could change it without notice. All the parsing lives in [`shared/espn.js`](shared/espn.js), so a fix there covers both extensions.

## Chrome extension

1. Clone this repo (or download it as a ZIP and unzip it).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `chrome/` folder.
4. Pin the basketball icon from the puzzle-piece menu, then click it to see the schedule.

Clicking the icon opens the popup.

## GNOME Shell extension (GNOME 45 to 50)

Build the package from a clone of this repo (it only needs `dpkg-deb`, which Ubuntu already has), then install it with apt:

```sh
packaging/build-deb.sh
sudo apt install ./dist/nba-schedule_3_all.deb
```

Log out and back in (on Wayland, GNOME Shell only picks up new extensions at login). The extension turns itself on at that first login. If you later switch it off in the Extensions app, it stays off.

To remove it later: `sudo apt remove nba-schedule`.

A Pacers logo appears in the top bar. Click it for the scrollable list.

Check your GNOME version with `gnome-shell --version`. If something goes wrong, the logs are in `journalctl -f -o cat /usr/bin/gnome-shell`.

### Preview without logging out

On Wayland you can't reload GNOME Shell in place, but you can run a second, nested GNOME session in a window to see changes right away. On GNOME 49 and later that needs the `mutter-devkit` helper, which Ubuntu ships in `mutter-dev-bin`:

```sh
sudo apt install mutter-dev-bin
dbus-run-session gnome-shell --devkit --wayland
```

The nested session loads the extensions installed on the system, including this one. If it doesn't appear in the window's top bar, open a terminal inside the nested session and run `gnome-extensions enable nba-schedule@cbl17.github.io`. Close the window to end the session.

After rebuilding and reinstalling the .deb, start a new nested session to pick up the changes.

## How often it contacts ESPN

ESPN doesn't publish rate limits, so both extensions are deliberately gentle:

- Nothing is fetched at login, at startup, or on a timer. ESPN is only contacted when you **open** the list and the saved copy is stale.
- The saved copy is good for **a day**. The one exception is a single extra refresh about 3 hours after each tip-off, so the final score shows up that night instead of the next day. There are no live scores.
- Each refresh is a single request. A second request for the playoff schedule only happens once the regular season is over.
- Team logos are downloaded once and kept. The GNOME extension saves its data in `~/.cache/nba-schedule/`, and Chrome keeps it in extension storage and its image cache.

## Development

To ship a new .deb, bump `version` in `gnome/nba-schedule@cbl17.github.io/metadata.json` and run `packaging/build-deb.sh`.

`shared/espn.js` is the single source for the ESPN code. After editing it, run `./sync.sh` to copy it into both extensions, since each extension folder has to be self-contained to install.

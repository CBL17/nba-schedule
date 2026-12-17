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

The schedule is cached for 15 minutes, so the popup opens instantly and still works offline.

## GNOME Shell extension (GNOME 45 to 49)

Download `nba-schedule_1_all.deb` from the [latest release](https://github.com/CBL17/nba-schedule/releases/latest) (or build it yourself with `packaging/build-deb.sh`, which writes it to `dist/`), then:

```sh
sudo apt install ./nba-schedule_1_all.deb
```

Log out and back in (on Wayland, GNOME Shell only picks up new extensions at login), then enable it:

```sh
gnome-extensions enable nba-schedule@cbl17.github.io
```

To remove it later: `sudo apt remove nba-schedule`.

A label appears in the top bar with the next game, for example `vs POR 7:00 PM` on game day or `@ LAC Sun` otherwise. During a game it shows the live score. Click it for the scrollable list. It refreshes every 15 minutes.

Check your GNOME version with `gnome-shell --version`. If something goes wrong, the logs are in `journalctl -f -o cat /usr/bin/gnome-shell`.

## Development

To ship a new .deb, bump `version` in `gnome/nba-schedule@cbl17.github.io/metadata.json` and run `packaging/build-deb.sh`.

`shared/espn.js` is the single source for the ESPN code. After editing it, run `./sync.sh` to copy it into both extensions, since each extension folder has to be self-contained to install.

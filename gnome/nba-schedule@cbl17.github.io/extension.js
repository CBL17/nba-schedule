// GNOME Shell top-bar menu with the Pacers schedule (GNOME 45+).

import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Soup from 'gi://Soup?version=3.0';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {fetchSchedule, nextGameIndex, isStale} from './espn.js';

function vbox(params = {}) {
    // GNOME 48 replaced `vertical` with `orientation`; support both.
    try {
        return new St.BoxLayout({...params, orientation: Clutter.Orientation.VERTICAL});
    } catch {
        return new St.BoxLayout({...params, vertical: true});
    }
}

function localTime(iso) {
    return GLib.DateTime.new_from_unix_local(Math.floor(Date.parse(iso) / 1000));
}

function label(text, style) {
    return new St.Label({text, style_class: style, y_align: Clutter.ActorAlign.CENTER});
}

const ScheduleIndicator = GObject.registerClass(
class ScheduleIndicator extends PanelMenu.Button {
    _init(ext) {
        super._init(0.5, 'NBA Schedule');
        this._ext = ext;
        this._games = null;
        this._fetchedAt = 0;
        this._cancellable = new Gio.Cancellable();
        this._session = new Soup.Session({user_agent: 'nba-schedule-gnome-extension', timeout: 20});

        this._cacheDir = GLib.build_filenamev([GLib.get_user_cache_dir(), 'nba-schedule']);
        this._cacheFile = Gio.File.new_for_path(GLib.build_filenamev([this._cacheDir, 'schedule.json']));
        this._logoDir = GLib.build_filenamev([this._cacheDir, 'logos']);
        this._downloads = new Map();
        this.add_child(new St.Icon({
            gicon: Gio.FileIcon.new(ext.dir.get_child('icons').get_child('ind.png')),
            style_class: 'system-status-icon',
        }));

        const section = new PopupMenu.PopupMenuSection();
        this._scroll = new St.ScrollView({
            style_class: 'nba-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
        });
        this._list = vbox();
        if (this._scroll.set_child)
            this._scroll.set_child(this._list);
        else
            this._scroll.add_actor(this._list);
        section.actor.add_child(this._scroll);
        this.menu.addMenuItem(section);

        this._nextRow = null;
        this.menu.connect('open-state-changed', (_menu, open) => {
            if (!open)
                return;
            // ESPN is only contacted here, when you open the menu and the cache is stale.
            if (isStale(this._games, this._fetchedAt))
                this._refresh();
            this._scrollToNext();
        });

        this._showMessage('Loading…');
        this._loadCache();
    }

    _loadCache() {
        try {
            const [, contents] = this._cacheFile.load_contents(null);
            const {fetchedAt, games} = JSON.parse(new TextDecoder().decode(contents));
            if (Array.isArray(games)) {
                this._games = games;
                this._fetchedAt = fetchedAt;
                this._render();
            }
        } catch {
            // No cache yet; the first menu open will fetch.
        }
    }

    _saveCache() {
        try {
            GLib.mkdir_with_parents(this._cacheDir, 0o755);
            const data = JSON.stringify({fetchedAt: this._fetchedAt, games: this._games});
            this._cacheFile.replace_contents(new TextEncoder().encode(data), null, false,
                Gio.FileCreateFlags.REPLACE_DESTINATION, null);
        } catch (e) {
            console.warn(`nba-schedule: couldn't save cache: ${e.message}`);
        }
    }

    _getJson(url) {
        return new Promise((resolve, reject) => {
            const msg = Soup.Message.new('GET', url);
            this._session.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, this._cancellable, (session, res) => {
                try {
                    const bytes = session.send_and_read_finish(res);
                    if (msg.get_status() !== Soup.Status.OK)
                        throw new Error(`HTTP ${msg.get_status()}`);
                    resolve(JSON.parse(new TextDecoder().decode(bytes.get_data())));
                } catch (e) {
                    reject(e);
                }
            });
        });
    }

    async _refresh() {
        if (this._refreshing)
            return;
        this._refreshing = true;
        try {
            const games = await fetchSchedule(url => this._getJson(url));
            this._games = games;
            this._fetchedAt = Date.now();
            this._saveCache();
            this._render();
        } catch (e) {
            if (this._cancellable.is_cancelled())
                return;
            console.warn(`nba-schedule: ${e.message}`);
            if (!this._games)
                this._showMessage(`Couldn't load schedule (${e.message})`);
        } finally {
            this._refreshing = false;
        }
    }

    _showMessage(text) {
        this._list.destroy_all_children();
        this._list.add_child(label(text, 'nba-msg'));
    }

    _render() {
        const games = this._games;
        this._list.destroy_all_children();
        this._nextRow = null;
        if (!games.length) {
            this._showMessage('No games found.');
            return;
        }
        const next = nextGameIndex(games);
        games.forEach((g, i) => {
            const row = this._row(g, i === next);
            this._list.add_child(row);
            if (i === next)
                this._nextRow = row;
        });
        if (this.menu.isOpen)
            this._scrollToNext();
    }

    _row(g, isNext) {
        const live = g.state === 'in';
        let cls = 'nba-row';
        if (g.completed)
            cls += ' nba-past';
        if (isNext)
            cls += ' nba-next';
        const row = new St.BoxLayout({style_class: cls, x_expand: true});
        const dt = localTime(g.date);

        const when = vbox({style_class: 'nba-when'});
        when.add_child(label(dt.format('%a %b %-d'), null));
        if (!g.completed)
            when.add_child(label(g.timeTbd ? 'TBD' : dt.format('%-l:%M %p'), 'nba-time'));
        row.add_child(when);

        const opp = new St.BoxLayout({style_class: 'nba-opp'});
        opp.add_child(label(g.home ? 'vs' : '@', 'nba-ha'));
        opp.add_child(this._logoIcon(g));
        opp.add_child(label(g.opponent, null));
        row.add_child(opp);

        const res = new St.BoxLayout({style_class: 'nba-res', x_expand: true, x_align: Clutter.ActorAlign.END});
        if (g.completed && g.usScore != null) {
            if (g.win != null)
                res.add_child(label(g.win ? 'W ' : 'L ', g.win ? 'nba-W' : 'nba-L'));
            res.add_child(label(`${g.usScore}-${g.themScore}`, null));
        } else if (live) {
            res.add_child(label(`${g.usScore ?? 0}-${g.themScore ?? 0}`, 'nba-live'));
        } else if (g.state === 'post') {
            res.add_child(label(g.detail, null)); // e.g. Postponed
        }
        row.add_child(res);
        return row;
    }

    _logoIcon(g) {
        const icon = new St.Icon({icon_size: 18, style_class: 'nba-logo', y_align: Clutter.ActorAlign.CENTER});
        if (!g.opponentLogo)
            return icon;
        const file = Gio.File.new_for_path(
            GLib.build_filenamev([this._logoDir, `${g.opponent.toLowerCase()}.png`]));
        if (file.query_exists(null)) {
            icon.gicon = Gio.FileIcon.new(file);
            return icon;
        }
        let alive = true;
        icon.connect('destroy', () => {
            alive = false;
        });
        this._downloadLogo(g.opponentLogo, file).then(() => {
            if (alive)
                icon.gicon = Gio.FileIcon.new(file);
        }).catch(e => console.warn(`nba-schedule: logo ${g.opponent}: ${e.message}`));
        return icon;
    }

    _downloadLogo(url, file) {
        const key = file.get_path();
        if (!this._downloads.has(key)) {
            const p = new Promise((resolve, reject) => {
                const msg = Soup.Message.new('GET', url);
                this._session.send_and_read_async(msg, GLib.PRIORITY_LOW, this._cancellable, (session, res) => {
                    try {
                        const bytes = session.send_and_read_finish(res);
                        if (msg.get_status() !== Soup.Status.OK)
                            throw new Error(`HTTP ${msg.get_status()}`);
                        GLib.mkdir_with_parents(this._logoDir, 0o755);
                        file.replace_contents(bytes.get_data(), null, false,
                            Gio.FileCreateFlags.REPLACE_DESTINATION, null);
                        resolve();
                    } catch (e) {
                        this._downloads.delete(key);
                        reject(e);
                    }
                });
            });
            this._downloads.set(key, p);
        }
        return this._downloads.get(key);
    }

    _scrollToNext() {
        // Wait for layout so the row has its final position.
        if (this._idle)
            return;
        this._idle = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._idle = 0;
            if (this._nextRow && this._nextRow.get_parent()) {
                const adj = this._scroll.vadjustment ?? this._scroll.vscroll.adjustment;
                adj.value = this._nextRow.y;
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        this._cancellable.cancel();
        if (this._idle) {
            GLib.source_remove(this._idle);
            this._idle = 0;
        }
        this._session.abort();
        super.destroy();
    }
});

export default class NbaScheduleExtension extends Extension {
    enable() {
        this._indicator = new ScheduleIndicator(this);
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}

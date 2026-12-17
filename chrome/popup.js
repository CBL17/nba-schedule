import { fetchSchedule, nextGameIndex, isStale } from './espn.js';

const list = document.getElementById('list');
const statusEl = document.getElementById('status');
const CACHE_KEY = 'schedule';

const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function render(games) {
  list.replaceChildren();
  if (!games.length) { list.append(el('div', 'msg', 'No games found.')); return; }
  const next = nextGameIndex(games);
  let nextEl = null;
  games.forEach((g, i) => {
    const d = new Date(g.date);
    const live = g.state === 'in';
    const row = el('div', 'game' + (g.completed ? ' past' : '') + (live ? ' live' : '') + (i === next ? ' next' : ''));

    const when = el('div', 'when', dayFmt.format(d));
    if (!g.completed) when.append(el('small', null, g.timeTbd ? 'TBD' : timeFmt.format(d)));
    row.append(when);

    const opp = el('div', 'opp');
    opp.append(el('span', 'ha', g.home ? 'vs' : '@'));
    if (g.opponentLogo) {
      const img = el('img', 'logo');
      img.src = g.opponentLogo;
      img.alt = '';
      img.loading = 'lazy';
      opp.append(img);
    }
    opp.append(g.opponent);
    opp.title = g.opponentName;
    row.append(opp);

    const res = el('div', 'res');
    if (g.completed && g.usScore != null) {
      if (g.win != null) res.append(el('span', g.win ? 'W' : 'L', g.win ? 'W ' : 'L '));
      res.append(`${g.usScore}-${g.themScore}`);
    } else if (live) {
      res.textContent = `${g.usScore ?? 0}-${g.themScore ?? 0}`;
      res.title = g.detail;
    } else if (g.state === 'post') {
      res.textContent = g.detail; // e.g. Postponed
    }
    row.append(res);

    list.append(row);
    if (i === next) nextEl = row;
  });
  // Open on the next game; scroll up for earlier results, down for later games.
  if (nextEl) list.scrollTop = nextEl.offsetTop - list.offsetTop;
  autoTop = list.scrollTop;
}

let autoTop = null;

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function load() {
  const cached = (await chrome.storage.local.get(CACHE_KEY))[CACHE_KEY];
  if (cached) render(cached.games);
  if (cached && !isStale(cached.games, cached.at)) return;
  statusEl.textContent = 'updating…';
  try {
    const games = await fetchSchedule(getJson);
    await chrome.storage.local.set({ [CACHE_KEY]: { at: Date.now(), games } });
    // If the user already scrolled away from the next game, keep their position.
    const userTop = list.scrollTop;
    const moved = autoTop != null && userTop !== autoTop;
    render(games);
    if (moved) list.scrollTop = userTop;
    statusEl.textContent = '';
  } catch (e) {
    statusEl.textContent = cached ? 'offline' : '';
    if (!cached) list.replaceChildren(el('div', 'msg', `Couldn't load schedule (${e.message}).`));
  }
}

list.focus();
load();

// Fetches and normalizes a team's schedule from ESPN's public (unofficial) site API.
// Shared by the Chrome and GNOME extensions. Edit shared/espn.js, then run ./sync.sh.
// No browser- or GNOME-specific APIs here: the caller passes in getJson(url).

export const TEAM = 'ind'; // Indiana Pacers

const BASE = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${TEAM}/schedule`;
// seasontype 2 = regular season, 3 = postseason
const SEASON_TYPES = [2, 3];

function scoreOf(competitor) {
  const s = competitor.score;
  if (s == null) return null;
  if (typeof s === 'object') return s.displayValue ?? (s.value != null ? String(s.value) : null);
  return String(s);
}

export function parseEvents(json) {
  const out = [];
  for (const ev of json?.events ?? []) {
    const comp = ev.competitions?.[0];
    if (!comp) continue;
    const us = comp.competitors?.find(c => c.team?.abbreviation?.toLowerCase() === TEAM
      || String(c.team?.id) === String(json?.team?.id));
    const them = comp.competitors?.find(c => c !== us);
    if (!us || !them) continue;
    const status = comp.status?.type ?? ev.status?.type ?? {};
    const usScore = scoreOf(us);
    const themScore = scoreOf(them);
    out.push({
      id: ev.id,
      date: ev.date,                       // ISO 8601, UTC
      timeTbd: Boolean(comp.timeValid === false),
      home: us.homeAway === 'home',
      opponent: them.team?.abbreviation ?? '?',
      opponentName: them.team?.shortDisplayName ?? them.team?.displayName ?? '',
      state: status.state ?? 'pre',        // 'pre' | 'in' | 'post'
      completed: Boolean(status.completed),
      detail: status.shortDetail ?? '',
      usScore,
      themScore,
      win: us.winner === true ? true : (them.winner === true ? false : null),
    });
  }
  return out;
}

export async function fetchSchedule(getJson) {
  const results = await Promise.allSettled(
    SEASON_TYPES.map(t => getJson(`${BASE}?seasontype=${t}`))
  );
  const seen = new Map();
  let anyOk = false;
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    anyOk = true;
    for (const g of parseEvents(r.value)) seen.set(g.id, g);
  }
  if (!anyOk) throw results[0].reason;
  return [...seen.values()].sort((a, b) => new Date(a.date) - new Date(b.date));
}

// Index of the first game that is live or not yet finished.
export function nextGameIndex(games) {
  const i = games.findIndex(g => !g.completed);
  return i === -1 ? games.length - 1 : i;
}

// Fetches and normalizes a team's schedule from ESPN's public (unofficial) site API.
// Shared by the Chrome and GNOME extensions. Edit shared/espn.js, then run ./sync.sh.
// No browser- or GNOME-specific APIs here: the caller passes in getJson(url).

export const TEAM = 'ind'; // Indiana Pacers
export const TEAM_LOGO = `https://a.espncdn.com/i/teamlogos/nba/500/${TEAM}.png`;

const BASE = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${TEAM}/schedule`;
const REGULAR_SEASON = 2;
const POSTSEASON = 3;

// How long a cached schedule is good for. ESPN's limits aren't published, so stay gentle:
// the schedule itself rarely changes, and scores only matter while a game is on.
export const NORMAL_MAX_AGE_MS = 6 * 60 * 60 * 1000;   // 6 hours
export const LIVE_MAX_AGE_MS = 5 * 60 * 1000;          // 5 minutes, only during a game
const GAME_WINDOW_MS = 4 * 60 * 60 * 1000;             // a game is "on" for up to 4h after tip-off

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
      opponentLogo: them.team?.logos?.[0]?.href ?? them.team?.logo ?? null,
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

const byDate = (a, b) => new Date(a.date) - new Date(b.date);

// One request normally; a second for the playoffs only once the regular season is over.
export async function fetchSchedule(getJson) {
  const games = parseEvents(await getJson(`${BASE}?seasontype=${REGULAR_SEASON}`));
  if (games.length && games.every(g => g.completed)) {
    try {
      const seen = new Set(games.map(g => g.id));
      for (const g of parseEvents(await getJson(`${BASE}?seasontype=${POSTSEASON}`)))
        if (!seen.has(g.id)) games.push(g);
    } catch {
      // No playoff schedule (yet); the regular season is still worth showing.
    }
  }
  return games.sort(byDate);
}

// True when a game has tipped off (per the cached data) but isn't final yet.
function gameIsOn(games, now) {
  return games.some(g => {
    const start = new Date(g.date).getTime();
    return !g.completed && start <= now && now - start < GAME_WINDOW_MS;
  });
}

// Should we hit ESPN again? Only when the cache is old, or a game is on and the score is stale.
export function isStale(games, fetchedAt, now = Date.now()) {
  if (!games || !fetchedAt) return true;
  const age = now - fetchedAt;
  if (age > NORMAL_MAX_AGE_MS) return true;
  return gameIsOn(games, now) && age > LIVE_MAX_AGE_MS;
}

// Index of the first game that is live or not yet finished.
export function nextGameIndex(games) {
  const i = games.findIndex(g => !g.completed);
  return i === -1 ? games.length - 1 : i;
}

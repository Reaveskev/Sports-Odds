// ESPN marks unranked teams with curatedRank 99
const UNRANKED = 99;

function normalizeTeam(competitor = {}) {
  const team = competitor.team || {};
  const rank = competitor.curatedRank?.current;

  return {
    id: team.id || "",
    name: team.displayName || team.name || "",
    abbrev: team.abbreviation || "",
    logo: team.logo || "",
    // Variant drawn for dark backgrounds (falls back to the regular logo)
    logoDark: team.logoDark || team.logo || "",
    record: competitor.records?.[0]?.summary || "",
    score: competitor.score ?? "",
    winner: competitor.winner === true,
    rank: rank && rank !== UNRANKED ? rank : null,
  };
}

function pickGameLink(links = []) {
  const byRel = (rel) => links.find((link) => link.rel?.includes(rel))?.href;
  return (
    byRel("summary") || byRel("live") || byRel("boxscore") || links[0]?.href || ""
  );
}

// Out-of-market streaming packages aren't useful as "where to watch"
const STREAMING_PACKAGES = /league pass|mlb\.tv|nhl power play|nba tv app/i;

// National TV first, then the home team's channel, then the away team's
function pickBroadcast(competition = {}) {
  const broadcasts = competition.broadcasts || [];
  for (const market of ["national", "home", "away"]) {
    const names = broadcasts
      .filter((b) => b.market === market)
      .flatMap((b) => b.names || [])
      .filter((name) => !STREAMING_PACKAGES.test(name));
    if (names.length) return names.join(", ");
  }
  return "";
}

function normalizeSituation(situation) {
  if (!situation) return null;

  // Football: between plays ESPN drops the down & distance text but still
  // reports who has the ball
  if (
    typeof situation.outs !== "number" &&
    (situation.downDistanceText ||
      situation.shortDownDistanceText ||
      "down" in situation ||
      "possession" in situation)
  ) {
    return {
      type: "football",
      text: situation.downDistanceText || situation.shortDownDistanceText || "",
      possession: situation.possession || "",
      redZone: situation.isRedZone === true,
    };
  }

  if (typeof situation.outs === "number") {
    return {
      type: "baseball",
      outs: situation.outs,
      balls: situation.balls ?? null,
      strikes: situation.strikes ?? null,
      onFirst: situation.onFirst === true,
      onSecond: situation.onSecond === true,
      onThird: situation.onThird === true,
    };
  }

  return null;
}

// One shape for every ESPN scoreboard event. team_one is the AWAY team and
// team_two the HOME team, matching how US scoreboards list games ("AWAY @ HOME").
export function normalizeEspnGame(event = {}, league = "") {
  const competition = event.competitions?.[0] || {};
  const competitors = competition.competitors || [];

  const home =
    competitors.find((team) => team.homeAway === "home") ||
    competitors[0] ||
    {};
  const away =
    competitors.find((team) => team.homeAway === "away") ||
    competitors[1] ||
    {};

  const status = event.status || competition.status || {};
  const type = status.type || {};
  const odds = competition.odds?.[0];

  return {
    id: league ? `${league}-${event.id}` : event.id,
    league,
    date: event.date || "",
    timeValid: competition.timeValid !== false,
    link: pickGameLink(event.links),
    team_one: normalizeTeam(away),
    team_two: normalizeTeam(home),
    game_progress: {
      detail: type.detail || "",
      shortDetail: type.shortDetail || "",
      description: type.description || "",
      completed: type.completed === true,
      period: status.period || 0,
      clock: status.displayClock || "",
      status: type.state || "",
    },
    broadcast: pickBroadcast(competition),
    odds: odds?.details
      ? { details: odds.details, overUnder: odds.overUnder ?? null }
      : null,
    situation: normalizeSituation(competition.situation),
    shortName: event.shortName || "",
  };
}

const isPhoto = (img) => img?.url && img.type !== "stitcher";

// ESPN game recaps list a small two-team logo graphic ("stitcher") first, which looks
// blurry when stretched. Prefer a real photo, then the largest 16:9 matchup graphic.
// A recap often reuses its highlight video's still: when a photo is in `sharedUrls`
// (used by another article too) and a matchup graphic exists, use the graphic so the
// same picture doesn't appear twice.
export function pickArticleImage(images = [], sharedUrls = new Set()) {
  const usable = (images || []).filter((img) => img?.url);
  if (usable.length === 0) return "";

  const photos = usable.filter(isPhoto);
  const uniquePhoto = photos.find((img) => !sharedUrls.has(img.url));
  if (uniquePhoto) return uniquePhoto.url;

  const wideGraphic = usable
    .filter((img) => img.url.includes("16x9"))
    .sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  if (wideGraphic) return wideGraphic.url;

  return (photos[0] || usable[0]).url;
}

// Photo URLs that appear in more than one article
export function findSharedPhotoUrls(articles = []) {
  const counts = new Map();
  articles.forEach((article) => {
    new Set((article.images || []).filter(isPhoto).map((img) => img.url)).forEach(
      (url) => counts.set(url, (counts.get(url) || 0) + 1),
    );
  });
  return new Set([...counts].filter(([, n]) => n > 1).map(([url]) => url));
}

export function normalizeEspnNews(articles = []) {
  const sharedUrls = findSharedPhotoUrls(articles);

  return articles.map((news) => ({
    headline: news.headline || "",
    description: news.description || "",
    image: pickArticleImage(news.images, sharedUrls),
    links: news.links?.web?.href || "#",
  }));
}

export function combineNewsSources(espnArticles = [], customArticles = []) {
  return [...normalizeEspnNews(espnArticles), ...customArticles];
}

// Unbiased (Fisher-Yates) random pick of `count` items, without changing `items`
export function getRandomItems(items, count) {
  if (!items || items.length === 0) return [];

  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}

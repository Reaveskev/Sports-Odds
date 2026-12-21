import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { normalizeEspnGame } from "@/src/helpers/sportsPageHelpers";

// How often to re-fetch while games are live (ms)
const LIVE_REFRESH_MS = 30 * 1000;

const pad = (n) => String(n).padStart(2, "0");

// "20261220" for a local Date
export function toDateKey(date) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

// Local Date (midnight) for "20261220"
function fromDateKey(key) {
  return new Date(
    Number(key.slice(0, 4)),
    Number(key.slice(4, 6)) - 1,
    Number(key.slice(6, 8)),
  );
}

function addDays(key, days) {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

function dayPeriod(key) {
  return { key, params: { dates: key }, kind: "day" };
}

// Prev/next navigation from ESPN's own calendar. Daily leagues list every game
// day ("2026-12-20T08:00Z"); football lists season types with their weeks.
function readCalendar(data) {
  const league = data?.leagues?.[0] || {};
  const calendar = league.calendar || [];
  if (calendar.length === 0) return { periods: [], currentKey: null };

  if (typeof calendar[0] === "string") {
    const listed = calendar.map((day) => day.slice(0, 10).replaceAll("-", ""));
    const currentKey = (data.day?.date || "").replaceAll("-", "") || null;

    if (league.calendarIsWhitelist !== false) {
      return { periods: listed.map(dayPeriod), currentKey };
    }

    // Not a whitelist (MLB): the calendar lists days WITHOUT games, so walk
    // the season day by day and skip those
    const offDays = new Set(listed);
    const start = (league.calendarStartDate || calendar[0])
      .slice(0, 10)
      .replaceAll("-", "");
    const end = (league.calendarEndDate || "").slice(0, 10).replaceAll("-", "");
    const periods = [];
    for (let key = start; end && key <= end; key = addDays(key, 1)) {
      if (!offDays.has(key) || key === currentKey) periods.push(dayPeriod(key));
    }
    return { periods, currentKey };
  }

  const periods = calendar.flatMap((seasonType) =>
    (seasonType.entries || []).map((entry) => ({
      key: `${seasonType.value}-${entry.value}`,
      params: { seasontype: seasonType.value, week: entry.value },
      kind: "week",
      label: entry.label,
      detail: entry.detail || "",
    })),
  );
  const seasonType = league.season?.type?.type ?? data.season?.type;
  const currentKey =
    data.week?.number != null ? `${seasonType}-${data.week.number}` : null;
  return { periods, currentKey };
}

function isLiveOrStarting(games) {
  const now = Date.now();
  return games.some(
    (game) =>
      game.game_progress.status === "in" ||
      (game.game_progress.status === "pre" &&
        game.timeValid &&
        game.date &&
        new Date(game.date).getTime() <= now),
  );
}

export function describePeriod(period) {
  if (!period) return { label: "", detail: "" };
  if (period.kind === "week") {
    return { label: period.label, detail: period.detail };
  }
  const date = fromDateKey(period.key);
  const isToday = period.key === toDateKey(new Date());
  const formatted = date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return { label: isToday ? "Today" : formatted, detail: isToday ? formatted : "" };
}

/**
 * Scoreboard data with game-day/week navigation and live refresh.
 *
 * endpoints:  [{ league, url }]. League pages pass one endpoint (league "").
 * navigation: "calendar" steps through the league's own game days or weeks
 *             (single endpoint); "days" steps one calendar day at a time
 *             across several leagues (home page).
 */
export default function useScoreboard({ endpoints, navigation = "calendar" }) {
  const [period, setPeriod] = useState(() =>
    navigation === "days" ? dayPeriod(toDateKey(new Date())) : null,
  );
  const [state, setState] = useState({
    games: [],
    periods: [],
    currentKey: null,
    defaultKey: null,
    loaded: false,
    failed: false,
    lastUpdated: null,
    // Which day/week the games in state belong to
    gamesKey: null,
  });
  const [switching, setSwitching] = useState(false);
  const requestId = useRef(0);

  // Endpoints are recreated on every render by callers; key them by value
  const endpointsKey = JSON.stringify(endpoints);

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      const id = ++requestId.current;
      if (!quiet) setSwitching(true);

      const list = JSON.parse(endpointsKey);
      const params = period?.params;
      const results = await Promise.allSettled(
        list.map(({ url }) => axios.get(url, { params })),
      );
      if (id !== requestId.current) return; // a newer request has started

      results.forEach((result) => {
        if (result.status === "rejected") {
          console.error("Failed to load scoreboard:", result.reason);
        }
      });

      const games = results.flatMap((result, index) =>
        result.status === "fulfilled"
          ? (result.value.data?.events || []).map((event) =>
              normalizeEspnGame(event, list[index].league),
            )
          : [],
      );

      const firstOk = results.find((result) => result.status === "fulfilled");
      const calendar =
        navigation === "calendar" && firstOk
          ? readCalendar(firstOk.value.data)
          : { periods: [], currentKey: null };

      setState((previous) => ({
        games,
        periods: calendar.periods.length ? calendar.periods : previous.periods,
        // The period we asked for wins; otherwise what ESPN says is current
        currentKey: period?.key || calendar.currentKey || previous.currentKey,
        // ESPN's own "current" day/week, remembered for the back button label
        defaultKey: period ? previous.defaultKey : calendar.currentKey,
        loaded: true,
        failed: results.every((result) => result.status === "rejected"),
        lastUpdated: new Date(),
        gamesKey: period?.key || "current",
      }));
      setSwitching(false);
    },
    [endpointsKey, period, navigation],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Re-fetch every 30s while a game is live (or due to start), only while the
  // tab is visible; catch up straight away when the tab becomes visible again.
  const live = isLiveOrStarting(state.games);
  useEffect(() => {
    if (!live) return undefined;

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load({ quiet: true });
    }, LIVE_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") load({ quiet: true });
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [live, load]);

  // Navigation
  let current;
  let prev;
  let next;
  if (navigation === "days") {
    current = period;
    prev = dayPeriod(addDays(period.key, -1));
    next = dayPeriod(addDays(period.key, 1));
  } else {
    const index = state.periods.findIndex((p) => p.key === state.currentKey);
    current = index >= 0 ? state.periods[index] : null;
    prev = index > 0 ? state.periods[index - 1] : null;
    next =
      index >= 0 && index < state.periods.length - 1
        ? state.periods[index + 1]
        : null;
  }

  const isDefault =
    navigation === "days"
      ? period.key === toDateKey(new Date())
      : period === null;

  const nav = {
    ...describePeriod(current),
    hasPrev: Boolean(prev),
    hasNext: Boolean(next),
    goPrev: () => prev && setPeriod(prev),
    goNext: () => next && setPeriod(next),
    isDefault,
    goDefault: () =>
      setPeriod(navigation === "days" ? dayPeriod(toDateKey(new Date())) : null),
    // Out of season ESPN's "current" day is the next game day, not today
    defaultLabel:
      current?.kind === "week"
        ? "This week"
        : navigation === "days" || state.defaultKey === toDateKey(new Date())
          ? "Today"
          : "Latest",
  };

  return {
    games: state.games,
    loaded: state.loaded,
    failed: state.failed,
    switching,
    live,
    lastUpdated: state.lastUpdated,
    // The day/week of the games returned (not the one being switched to)
    periodKey: state.gamesKey,
    nav,
  };
}

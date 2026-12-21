import { useEffect, useState } from "react";
import axios from "axios";
import { combineNewsSources } from "@/src/helpers/sportsPageHelpers";
import { splitGamesByStatus } from "@/src/helpers/standingHelpers";
import useScoreboard from "@/src/helpers/useScoreboard";

const dataOf = (result) =>
  result.status === "fulfilled" ? result.value.data : undefined;

export default function useSportsPageData({
  scoreboardUrl,
  espnNewsUrl,
  customNewsUrl,
  standingsUrl,
}) {
  const [extrasLoading, setExtrasLoading] = useState(true);
  const [news, setNews] = useState([]);
  const [standings, setStandings] = useState([]);

  // Scores: game-day/week navigation and live refresh live in useScoreboard
  const scoreboard = useScoreboard({
    endpoints: [{ league: "", url: scoreboardUrl }],
    navigation: "calendar",
  });

  // News and standings load once
  useEffect(() => {
    async function loadExtras() {
      // allSettled: one failing source (e.g. the news scraper) must not blank the page
      const results = await Promise.allSettled([
        axios.get(espnNewsUrl),
        axios.get(customNewsUrl),
        axios.get(standingsUrl),
      ]);

      results.forEach((result) => {
        if (result.status === "rejected") {
          console.error("Failed to load sports page data:", result.reason);
        }
      });

      const [espnNewsRes, customNewsRes, standingsRes] = results;

      const customNews = dataOf(customNewsRes);
      setNews(
        combineNewsSources(
          dataOf(espnNewsRes)?.articles || [],
          Array.isArray(customNews) ? customNews : [],
        ),
      );
      setStandings(dataOf(standingsRes) || []);
    }

    loadExtras()
      .catch((error) =>
        console.error("Failed to process sports page data:", error),
      )
      .finally(() => setExtrasLoading(false));
  }, [espnNewsUrl, customNewsUrl, standingsUrl]);

  const { inprogress, upcoming, completed } = splitGamesByStatus(
    scoreboard.games,
  );

  // Offseason only when ESPN's own current period loaded fine and has no games
  // (a day the visitor picked can simply have no games)
  const offseason =
    scoreboard.loaded &&
    !scoreboard.failed &&
    scoreboard.nav.isDefault &&
    scoreboard.games.length === 0;

  return {
    loading: extrasLoading || !scoreboard.loaded,
    upcoming,
    inprogress,
    completed,
    news,
    standings,
    offseason,
    scoreboardProps: {
      nav: scoreboard.nav,
      live: scoreboard.live,
      lastUpdated: scoreboard.lastUpdated,
      switching: scoreboard.switching,
    },
  };
}

import { useState, useEffect, useRef } from "react";
import axios from "axios";
import Header from "@/src/Header";
import WhistleLoader from "@/src/Loading";
import Scoreboard from "@/src/Scoreboard";
import styles from "@/styles/Home.module.css";
import {
  getFeaturedGames,
  splitGamesByStatus,
} from "@/src/helpers/standingHelpers";
import {
  getRandomItems,
  pickArticleImage,
} from "@/src/helpers/sportsPageHelpers";
import useScoreboard from "@/src/helpers/useScoreboard";

const SCOREBOARD_ENDPOINTS = [
  {
    league: "NFL",
    url: "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard",
  },
  {
    league: "NBA",
    url: "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard",
  },
  {
    league: "MLB",
    url: "https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard",
  },
  {
    league: "NHL",
    url: "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard",
  },
];

const HomePage = () => {
  const [newsLoading, setNewsLoading] = useState(true);
  const [sideCards, setSideCards] = useState([]);
  // Featured games are picked once per day shown (by id), so live refreshes
  // update their scores without reshuffling them
  const [featuredIds, setFeaturedIds] = useState([]);
  const pickedFor = useRef(null);

  // One day at a time across all four leagues, refreshed while games are live
  const scoreboard = useScoreboard({
    endpoints: SCOREBOARD_ENDPOINTS,
    navigation: "days",
  });

  const topGames = getFeaturedGames(scoreboard.games, 12);
  const { inprogress, upcoming, completed } = splitGamesByStatus(topGames);

  useEffect(() => {
    if (!scoreboard.loaded || scoreboard.switching) return;
    if (pickedFor.current === scoreboard.periodKey) return;
    pickedFor.current = scoreboard.periodKey;
    setFeaturedIds(getRandomItems(topGames, 3).map((game) => game.id));
  }, [scoreboard.loaded, scoreboard.switching, scoreboard.periodKey, topGames]);

  const featuredGames = featuredIds
    .map((id) => topGames.find((game) => game.id === id))
    .filter(Boolean);

  useEffect(() => {
    async function loadNews() {
      const response = await axios.get(
        "https://now.core.api.espn.com/v1/sports/news",
      );
      const mappedFeaturedNews = (response.data?.headlines || []).map(
        (item) => ({
          headline: item.headline,
          description: item.description,
          image: pickArticleImage(item.images),
          links: item.links?.web?.href || "#",
        }),
      );
      setSideCards(
        getRandomItems(
          mappedFeaturedNews.filter((item) => item.image && item.image !== ""),
          2,
        ),
      );
    }

    loadNews()
      .catch((error) => console.error(error))
      .finally(() => setNewsLoading(false));
  }, []);

  const loading = newsLoading || !scoreboard.loaded;
  const [sideCardOne, sideCardTwo] = sideCards;

  return (
    <div>
      <Header />

      {loading ? (
        <div style={{ height: "100vh" }}>
          <WhistleLoader />
        </div>
      ) : (
        <>
          <Scoreboard
            inprogress={inprogress}
            upcoming={upcoming}
            completed={completed}
            nav={scoreboard.nav}
            live={scoreboard.live}
            lastUpdated={scoreboard.lastUpdated}
            switching={scoreboard.switching}
            showLeague
          />

          <div className={styles.homeContainer}>
            <h1 className={styles.sectionTitle}>Welcome to Sports Odds</h1>

            <div className={styles.featuredGrid}>
              <div className={styles.featuredMain}>
                {featuredGames.length > 0 ? (
                  featuredGames.map((game) => (
                    <div key={game.id} className={styles.featuredGameCard}>
                      {/* Top row */}
                      <div className={styles.featuredTop}>
                        <span className={styles.featuredLeague}>
                          {game.league}
                        </span>
                        <span className={styles.featuredStatus}>
                          {game.game_progress.status === "post"
                            ? "FINAL"
                            : game.game_progress.description}
                        </span>
                      </div>

                      {/* Teams */}
                      <div className={styles.featuredTeams}>
                        <div className={styles.featuredTeam}>
                          <img
                            src={game.team_one.logoDark || game.team_one.logo}
                            alt={`${game.team_one.name} logo`}
                            className={styles.featuredLogo}
                          />
                          <span>{game.team_one.name}</span>
                          <span className={styles.featuredScore}>
                            {game.team_one.score || ""}
                          </span>
                        </div>

                        <div className={styles.featuredTeam}>
                          <img
                            src={game.team_two.logoDark || game.team_two.logo}
                            alt={`${game.team_two.name} logo`}
                            className={styles.featuredLogo}
                          />
                          <span>{game.team_two.name}</span>
                          <span className={styles.featuredScore}>
                            {game.team_two.score || ""}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p>No featured games</p>
                )}
              </div>

              <div className={styles.featuredSide}>
                {/* Card 1 */}
                <div className={styles.sideCard}>
                  {sideCardOne ? (
                    <a href={sideCardOne.links} className={styles.sideLink}>
                      {sideCardOne.image && (
                        <img
                          src={sideCardOne.image}
                          alt=""
                          className={styles.sideImage}
                        />
                      )}

                      <div className={styles.sideContent}>
                        <h3 className={styles.sideTitle}>
                          {sideCardOne.headline}
                        </h3>
                        <p className={styles.sideDescription}>
                          {sideCardOne.description}
                        </p>
                      </div>
                    </a>
                  ) : (
                    <p>Top News</p>
                  )}
                </div>

                {/* Card 2 */}
                <div className={styles.sideCard}>
                  {sideCardTwo ? (
                    <a href={sideCardTwo.links} className={styles.sideLink}>
                      {sideCardTwo.image && (
                        <img
                          src={sideCardTwo.image}
                          alt=""
                          className={styles.sideImage}
                        />
                      )}

                      <div className={styles.sideContent}>
                        <h3 className={styles.sideTitle}>
                          {sideCardTwo.headline}
                        </h3>
                        <p className={styles.sideDescription}>
                          {sideCardTwo.description}
                        </p>
                      </div>
                    </a>
                  ) : (
                    <p>Trending</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default HomePage;

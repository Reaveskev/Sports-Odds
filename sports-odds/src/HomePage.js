import { useState, useEffect, useRef } from "react";
import axios from "axios";
import Header from "@/src/Header";
import WhistleLoader from "@/src/Loading";
import Scoreboard, { formatStart } from "@/src/Scoreboard";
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

function FeaturedStatus({ game }) {
  const { status, shortDetail } = game.game_progress;
  if (status === "in") {
    return (
      <span className={styles.featuredLive}>
        <span className={styles.featuredLiveDot} aria-hidden="true" />
        {shortDetail}
      </span>
    );
  }
  if (status === "pre") {
    return <span className={styles.featuredStatus}>{formatStart(game)}</span>;
  }
  return (
    <span className={styles.featuredStatus}>{shortDetail || "Final"}</span>
  );
}

function FeaturedTeam({ team, game }) {
  const { status } = game.game_progress;
  const final = status === "post";
  const resultClass = final
    ? team.winner
      ? styles.featuredWinner
      : styles.featuredLoser
    : "";

  return (
    <div className={`${styles.featuredTeam} ${resultClass}`}>
      <img
        src={team.logoDark || team.logo}
        alt={`${team.name} logo`}
        className={styles.featuredLogo}
      />
      <div className={styles.featuredTeamText}>
        <span className={styles.featuredTeamName}>
          {team.rank ? (
            <span className={styles.featuredRank}>{team.rank} </span>
          ) : null}
          {team.name}
        </span>
        {team.record && (
          <span className={styles.featuredRecord}>{team.record}</span>
        )}
      </div>
      {status !== "pre" && (
        <span
          className={`${styles.featuredScore} ${final && team.winner ? styles.winningScore : ""}`}
        >
          {team.score}
        </span>
      )}
    </div>
  );
}

function FeaturedGameCard({ game }) {
  const { status } = game.game_progress;
  const footer = [];
  if (status !== "post" && game.broadcast) footer.push(game.broadcast);
  if (status === "pre" && game.odds) {
    footer.push(
      game.odds.details +
        (game.odds.overUnder != null ? ` · O/U ${game.odds.overUnder}` : ""),
    );
  }
  if (
    status === "in" &&
    game.situation?.type === "football" &&
    game.situation.text
  ) {
    footer.push(game.situation.text);
  }

  const content = (
    <>
      <div className={styles.featuredTop}>
        <span className={styles.featuredLeague}>{game.league}</span>
        <FeaturedStatus game={game} />
      </div>

      <div className={styles.featuredTeams}>
        <FeaturedTeam team={game.team_one} game={game} />
        <FeaturedTeam team={game.team_two} game={game} />
      </div>

      {footer.length > 0 && (
        <div className={styles.featuredFooter}>{footer.join(" · ")}</div>
      )}
    </>
  );

  if (!game.link)
    return <div className={styles.featuredGameCard}>{content}</div>;

  return (
    <a
      className={styles.featuredGameCard}
      href={game.link}
      target="_blank"
      rel="noopener noreferrer"
      title={`${game.shortName} on ESPN`}
    >
      {content}
    </a>
  );
}

function SideStory({ story, onImageError }) {
  return (
    <div className={styles.sideCard}>
      <a
        href={story.links}
        className={styles.sideLink}
        target="_blank"
        rel="noopener noreferrer"
      >
        <img
          src={story.image}
          alt=""
          className={styles.sideImage}
          onError={onImageError}
        />
        <div className={styles.sideContent}>
          <h3 className={styles.sideTitle}>{story.headline}</h3>
          {story.description && (
            <p className={styles.sideDescription}>{story.description}</p>
          )}
        </div>
      </a>
    </div>
  );
}

const HomePage = () => {
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsPool, setNewsPool] = useState([]);
  const [brokenImages, setBrokenImages] = useState([]);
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
    if (!scoreboard.loaded || !scoreboard.periodKey) return;
    if (pickedFor.current === scoreboard.periodKey) return;
    pickedFor.current = scoreboard.periodKey;
    setFeaturedIds(getRandomItems(topGames, 3).map((game) => game.id));
  }, [scoreboard.loaded, scoreboard.periodKey, topGames]);

  const featuredGames = featuredIds
    .map((id) => topGames.find((game) => game.id === id))
    .filter(Boolean);

  // ESPN's CDN sometimes serves a cached copy of this feed without its CORS
  // header, which makes the browser block it. A per-minute query string keeps
  // to copies requested by browsers (which carry the header) while still
  // letting visitors in the same minute share one cached response.
  useEffect(() => {
    async function loadNews() {
      const response = await axios.get(
        "https://now.core.api.espn.com/v1/sports/news",
        { params: { m: Math.floor(Date.now() / 60000) } },
      );
      const stories = (response.data?.headlines || [])
        .map((item) => ({
          headline: item.headline,
          description: item.description,
          image: pickArticleImage(item.images),
          links: item.links?.web?.href || "#",
        }))
        .filter((item) => item.image);
      // Keep every story with a picture, in random order: if one picture
      // fails to load, the next story takes its place
      setNewsPool(getRandomItems(stories, stories.length));
    }

    loadNews()
      .catch((error) => console.error(error))
      .finally(() => setNewsLoading(false));
  }, []);

  const sideCards = newsPool
    .filter((item) => !brokenImages.includes(item.image))
    .slice(0, 2);
  const dropStory = (image) =>
    setBrokenImages((current) =>
      current.includes(image) ? current : [...current, image],
    );

  const loading = newsLoading || !scoreboard.loaded;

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
                    <FeaturedGameCard key={game.id} game={game} />
                  ))
                ) : (
                  <p>No featured games</p>
                )}
              </div>

              <div className={styles.featuredSide}>
                {sideCards.length > 0 ? (
                  sideCards.map((story) => (
                    <SideStory
                      key={story.links}
                      story={story}
                      onImageError={() => dropStory(story.image)}
                    />
                  ))
                ) : (
                  <div className={styles.sideCard}>
                    <p className={styles.sideEmpty}>
                      Top stories are unavailable right now.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default HomePage;

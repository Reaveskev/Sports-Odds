import Head from "next/head";
import { useState } from "react";
import styles from "@/styles/NBA.module.css";
import Header from "@/src/Header";
import WhistleLoader from "@/src/Loading";
import Scoreboard from "@/src/Scoreboard";
import Standings from "@/src/Standings";
import NewsCard from "@/src/helpers/NewsCard";
import useSportsPageData from "@/src/helpers/useSportsPageData";
import { normalizeEspnNbaStandingsByDivision } from "@/src/helpers/standingHelpers";

function NBA() {
  const [seeNews, setSeeNews] = useState(true);
  const [seeStandings, setSeeStandings] = useState(false);

  const {
    loading,
    upcoming,
    inprogress,
    completed,
    news,
    standings,
    offseason,
    scoreboardProps,
  } = useSportsPageData({
    scoreboardUrl:
      "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard",
    espnNewsUrl:
      "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/news",
    standingsUrl:
      "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings",
    customNewsUrl: "/api/Sport_News/nba",
  });

  const updatedStandings = normalizeEspnNbaStandingsByDivision(standings);

  return (
    <div>
      <Head>
        <title>{"NBA | Sports Odds"}</title>
      </Head>
      <Header />

      {loading ? (
        <div style={{ height: "100vh" }}>
          <WhistleLoader />
        </div>
      ) : (
        <>
          {!offseason ? (
            <Scoreboard
              {...scoreboardProps}
              inprogress={inprogress}
              upcoming={upcoming}
              completed={completed}
            />
          ) : (
            <div className={styles.offseason}>
              <p>It is currently the offseason.</p>
            </div>
          )}

          <div className={styles.mainContent}>
            {!offseason && (
              <div className={styles.leftColumn}>
                <Standings standings={updatedStandings} />
              </div>
            )}

            <div className={styles.rightColumn}>
              <h1 className={styles.sectionTitle}>NBA News</h1>
              <div className={styles.news}>
                {news.map((item, index) => (
                  <NewsCard key={`${item.links}-${index}`} news={item} />
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default NBA;

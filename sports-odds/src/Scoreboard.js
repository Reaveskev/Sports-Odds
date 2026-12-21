import React, { useCallback, useEffect, useRef, useState } from "react";
import styles from "@/styles/Scoreboard.module.css";

function isSameLocalDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// Start time in the visitor's own time zone: "7:30 PM" today, "Tue, Dec 22 · 7:30 PM" otherwise
export function formatStart(game) {
  if (!game.date) return game.game_progress.shortDetail;
  const start = new Date(game.date);
  const day = start.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  if (!game.timeValid) return `${day} · TBD`;
  const time = start.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return isSameLocalDay(start, new Date()) ? time : `${day} · ${time}`;
}

function StatusLine({ game }) {
  const { status, shortDetail } = game.game_progress;

  if (status === "in") {
    return (
      <div className={styles.statusRow}>
        <span className={styles.liveStatus}>
          <span className={styles.liveDot} aria-hidden="true" />
          {shortDetail}
        </span>
        {game.broadcast && (
          <span className={styles.broadcast}>{game.broadcast}</span>
        )}
      </div>
    );
  }

  if (status === "pre") {
    return (
      <div className={styles.statusRow}>
        <span>{formatStart(game)}</span>
        {game.broadcast && (
          <span className={styles.broadcast}>{game.broadcast}</span>
        )}
      </div>
    );
  }

  return (
    <div className={styles.statusRow}>
      <span className={styles.finalStatus}>{shortDetail || "Final"}</span>
    </div>
  );
}

function TeamRow({ team, game }) {
  const { status } = game.game_progress;
  const isFinal = status === "post";
  const showScore = status !== "pre";
  const hasBall =
    status === "in" &&
    game.situation?.type === "football" &&
    game.situation.possession &&
    game.situation.possession === team.id;

  const rowClass = [
    styles.teamContainer,
    isFinal && team.winner ? styles.winner : "",
    isFinal && !team.winner ? styles.loser : "",
  ].join(" ");

  return (
    <div className={rowClass}>
      <div className={styles.logoDiv}>
        <img
          alt=""
          className={styles.logo}
          src={team.logoDark || team.logo}
          loading="lazy"
        />
      </div>
      {team.rank && <span className={styles.rank}>{team.rank}</span>}
      <div className={styles.teamName}>{team.abbrev}</div>
      {hasBall && (
        <span
          className={styles.possession}
          title="Has the ball"
          aria-label="has the ball"
        />
      )}
      {team.record && <div className={styles.record}>({team.record})</div>}
      {showScore && <span className={styles.score}>{team.score}</span>}
    </div>
  );
}

function Bases({ situation }) {
  const base = (on) => `${styles.base} ${on ? styles.baseOn : ""}`;
  return (
    <span className={styles.bases} aria-label="runners on base">
      <span className={`${base(situation.onSecond)} ${styles.second}`} />
      <span className={`${base(situation.onThird)} ${styles.third}`} />
      <span className={`${base(situation.onFirst)} ${styles.first}`} />
    </span>
  );
}

function DetailLine({ game }) {
  const { status } = game.game_progress;
  const situation = game.situation;

  if (status === "in" && situation?.type === "football" && situation.text) {
    return (
      <div
        className={`${styles.detailRow} ${situation.redZone ? styles.redZone : ""}`}
      >
        {situation.text}
      </div>
    );
  }

  if (status === "in" && situation?.type === "baseball") {
    return (
      <div className={styles.detailRow}>
        <Bases situation={situation} />
        <span>
          {situation.outs} {situation.outs === 1 ? "out" : "outs"}
          {situation.balls != null && situation.strikes != null
            ? ` · ${situation.balls}-${situation.strikes}`
            : ""}
        </span>
      </div>
    );
  }

  if (status === "pre" && game.odds) {
    return (
      <div className={styles.detailRow} title="Betting line, via ESPN">
        {game.odds.details}
        {game.odds.overUnder != null ? ` · O/U ${game.odds.overUnder}` : ""}
      </div>
    );
  }

  return null;
}

function GameCard({ game, showLeague }) {
  const content = (
    <>
      {showLeague && game.league && (
        <div className={styles.league}>{game.league}</div>
      )}
      <StatusLine game={game} />
      <TeamRow team={game.team_one} game={game} />
      <TeamRow team={game.team_two} game={game} />
      <DetailLine game={game} />
    </>
  );

  if (!game.link) return <div className={styles.games}>{content}</div>;

  return (
    <a
      className={styles.games}
      href={game.link}
      target="_blank"
      rel="noopener noreferrer"
      title={`${game.shortName} on ESPN`}
    >
      {content}
    </a>
  );
}

function PeriodNav({ nav, live, lastUpdated, switching }) {
  if (!nav) return null;
  return (
    <div className={styles.navBar}>
      <div className={styles.periodNav}>
        <button
          type="button"
          className={styles.navButton}
          onClick={nav.goPrev}
          disabled={!nav.hasPrev || switching}
          aria-label="Previous"
        >
          ‹
        </button>
        <div className={styles.periodLabel}>
          <span>{nav.label}</span>
          {nav.detail && <span className={styles.periodDetail}>{nav.detail}</span>}
        </div>
        <button
          type="button"
          className={styles.navButton}
          onClick={nav.goNext}
          disabled={!nav.hasNext || switching}
          aria-label="Next"
        >
          ›
        </button>
        {!nav.isDefault && (
          <button
            type="button"
            className={styles.todayButton}
            onClick={nav.goDefault}
            disabled={switching}
          >
            {nav.defaultLabel}
          </button>
        )}
      </div>
      {live && lastUpdated && (
        <div className={styles.liveNote}>
          <span className={styles.liveDot} aria-hidden="true" />
          Live · updated{" "}
          {lastUpdated.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
            second: "2-digit",
          })}
        </div>
      )}
    </div>
  );
}

const Scoreboard = ({
  inprogress,
  upcoming,
  completed,
  nav,
  live = false,
  lastUpdated = null,
  switching = false,
  showLeague = false,
}) => {
  const rowRef = useRef(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });

  const updateArrows = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    setCanScroll({
      left: row.scrollLeft > 4,
      right: row.scrollLeft + row.clientWidth < row.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    updateArrows();
    window.addEventListener("resize", updateArrows);
    return () => window.removeEventListener("resize", updateArrows);
  }, [updateArrows, inprogress, upcoming, completed]);

  const scrollBy = (direction) => {
    const row = rowRef.current;
    if (row) row.scrollBy({ left: direction * row.clientWidth * 0.8 });
  };

  const renderGames = (games, title) => {
    if (!games || games.length === 0) return null;
    return (
      <>
        <div className={styles.inlineSectionHeader}>{title}</div>
        {games.map((game) => (
          <GameCard key={game.id} game={game} showLeague={showLeague} />
        ))}
      </>
    );
  };

  const hasGames =
    (inprogress?.length || 0) + (upcoming?.length || 0) + (completed?.length || 0) >
    0;

  return (
    <div className={styles.scoreboard}>
      <PeriodNav
        nav={nav}
        live={live}
        lastUpdated={lastUpdated}
        switching={switching}
      />
      <div className={styles.rowWrapper}>
        {canScroll.left && (
          <button
            type="button"
            className={`${styles.scrollButton} ${styles.scrollLeft}`}
            onClick={() => scrollBy(-1)}
            aria-label="Scroll games left"
          >
            ‹
          </button>
        )}
        <div
          className={`${styles.scoreboardRow} ${switching ? styles.switching : ""}`}
          ref={rowRef}
          onScroll={updateArrows}
        >
          {hasGames ? (
            <>
              {renderGames(inprogress, "Live")}
              {renderGames(upcoming, "Upcoming")}
              {renderGames(completed, "Final")}
            </>
          ) : (
            <div className={styles.empty}>
              {switching ? "Loading games…" : "No games scheduled"}
            </div>
          )}
        </div>
        {canScroll.right && (
          <button
            type="button"
            className={`${styles.scrollButton} ${styles.scrollRight}`}
            onClick={() => scrollBy(1)}
            aria-label="Scroll games right"
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
};

export default Scoreboard;

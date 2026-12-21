<h1 align="center">
  <br>
  <a href="https://sports-odds.herokuapp.com/"><img src="./sports-odds/public/Sports%20Odds-1.png" alt="SportsOdds" width="300"></a>
  <br>
   <a href="https://sports-odds.herokuapp.com/"><img src="./sports-odds/public/Sports_odds_preview.png" alt="preview" width="400" height="300"></a>

</h1>

<p align="center">
  <a href="#summary">Summary</a> •
  <a href="#key-features">Key Features</a> •
  <a href="#how-it-works">How it works</a> •
  <a href="#technologies">Technologies used</a> •
  <a href="#running-locally">Running locally</a> •
  <a href="#deploying">Deploying</a> •
  <a href="#disclaimer">Disclaimer</a>
</p>

## Summary

Sports Odds is a full-stack web application for following live scores, standings and news across the NFL, NBA, WNBA, MLB, NHL and NCAA (college football, men's and women's college basketball). It pulls game and standings data from ESPN's public APIs and adds sports news scraped from Sporting News by a small Flask API. The aim is a clean, ESPN-style sports experience with a responsive layout.

## Key Features

- **Live Scoreboard**
  - Live, upcoming and completed games for each league, grouped into Live, Upcoming and Final
  - Live scores refresh every 30 seconds while games are in progress
  - Browse other game days (or weeks, for football) and jump back to today
  - Away team on top, start times in your own time zone, winners highlighted on final scores
  - Betting line (spread and over/under, via ESPN) and TV channel for upcoming games
  - Game situation for live football (possession, down and distance) and baseball (outs, count, base runners)
  - AP rankings for college teams
  - Each game links to its ESPN game page; scroll arrows on desktop, swipe on mobile

- **Featured Games (home page)**
  - Three games picked from the day's NFL, NBA, MLB and NHL slates, with team logos, full names, status and scores that update live
  - Two top stories from ESPN alongside them

- **Sports News**
  - Each league page combines ESPN news with the latest Sporting News articles
  - If one source is down, the rest of the page still loads

- **Standings**
  - Conference and division standings for every league, sorted by wins, then losses

- **Conference Filtering**
  - College football and college basketball pages can filter standings and games by conference

## How it works

- **Frontend:** a Next.js app (`sports-odds/`) exported as static HTML to `sports-odds/out`. The browser calls ESPN's APIs directly for scores, standings and news.
- **Backend:** a Flask app (`app.py`), run by gunicorn, that:
  - serves the static site from `sports-odds/out`, so `/NBA` opens the NBA page
  - provides `/api/Sport_News/<sport>`, which scrapes the Sporting News page for that sport with `requests` and Beautiful Soup and returns up to 10 articles as JSON. Results are cached for 10 minutes. Valid sports: `nfl`, `nba`, `wnba`, `mlb`, `nhl`, `ncaa-football`, `ncaa-basketball`, `womens-college-basketball`, `soccer`.

There is no database and no user accounts.

## Technologies

![javascript](https://img.shields.io/badge/JavaScript-323330?style=for-the-badge&logo=javascript&logoColor=F7DF1E)
![react](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![next](https://img.shields.io/badge/Next-000000?style=for-the-badge&logo=nextdotjs&logoColor=FFFFFF)
![axios](https://img.shields.io/badge/Axios-5A29E4?style=for-the-badge&logo=axios&logoColor=white)
![python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![flask](https://img.shields.io/badge/Flask-000000?style=for-the-badge&logo=flask&logoColor=white)
![beautifulsoup](https://img.shields.io/badge/Beautiful_Soup-3776AB?style=for-the-badge&logo=python&logoColor=white)
![heroku](https://img.shields.io/badge/Heroku-430098?style=for-the-badge&logo=heroku&logoColor=white)
![npm](https://img.shields.io/badge/NPM-CB3837?style=for-the-badge&logo=npm&logoColor=white)
![pip](https://img.shields.io/badge/Pip-ffaa00?style=for-the-badge&logo=pip&logoColor=white)

## Running locally

Requirements: Python 3.14 (see `.python-version`) and Node.js.

**Backend and the built site** (from the repo root):

```bash
python -m venv .venv
.venv/Scripts/activate        # Windows; on macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
flask run --debug             # http://127.0.0.1:5000
```

This serves the site from the committed `sports-odds/out` build together with the news API.

**Frontend development** (in a second terminal, with `flask run` still running):

```bash
cd sports-odds
npm install
npm run dev                   # http://localhost:3000
```

In development, Next.js forwards `/api/*` requests to Flask on port 5000 (see `next.config.js`).

## Deploying

The app runs on Heroku (stack `heroku-24`) with only the Python buildpack. The `Procfile` starts `gunicorn app:app`, and `.python-version` sets the Python version.

Heroku does **not** build the frontend. After changing anything in `sports-odds/`, rebuild and commit the export before deploying:

```bash
cd sports-odds
npm run build                 # writes sports-odds/out
cd ..
git add sports-odds/out
git commit -m "Rebuild frontend"
git push heroku main
```

## Disclaimer

This project is an independent application created for educational and demonstration purposes. It provides sports data from publicly available sources and is not affiliated with any professional sports leagues or organizations.

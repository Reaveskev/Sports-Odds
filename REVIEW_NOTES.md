# Review notes

Written during the Heroku-24 cleanup (2026-12-20). Items marked **(done)** were fixed later the same day; each has a **Done:** line saying how. Still open: B5, F8, S1, S2, the frontend half of S3, and S4. Line numbers refer to the files as they were when the item was written.

Priority key: **High** = users see broken or wrong things, or a real risk. **Medium** = reliability or maintainability. **Low** = polish.

---

## Backend logic (`app.py`)

### B1. No timeout or status check on the scrape request (done)
- **Done:** `requests.get` now has a 5 s connect / 10 s read timeout and calls `raise_for_status()`. A failure returns the cached copy if there is one, otherwise `502 {"error": "News source unavailable"}`, and logs a warning.
- **Where:** `app.py:34` (`requests.get(url)` in `scrape_News`)
- **What:** The request has no `timeout`, and the response status is never checked. A slow or failing Sporting News page either hangs the gunicorn worker or gets parsed as if it were a normal page.
- **Why it matters:** A hung request ties up one of the dyno's few sync workers until Heroku's 30-second router timeout (H12). Several of these at once make the whole site unresponsive, static pages included. An error page (403/429/500) quietly turns into `[]`.
- **Suggested fix:** `requests.get(url, timeout=(3, 10))`, then `raise_for_status()`. On failure, return a JSON error such as 502 with an empty list.

### B2. Selector drift returns `[]` silently (done)
- **Done:** Zero cards now logs a warning with the sport and URL (`app.logger`), and the empty result isn't cached.
- **Where:** `app.py:39` and `app.py:46` (`data-testid` selectors)
- **What:** The scraper depends on Sporting News's `card--article-thumbnail` and `text--article-headline` test IDs. If they change, the route returns `200 []` with no signal. The only trace is a `print` of the card count.
- **Why it matters:** The news section disappears with nothing in the logs that stands out.
- **Suggested fix:** Use `logging` instead of `print`. Log a `warning` that includes the sport and URL when zero cards are found.

### B3. No `User-Agent` header (done)
- **Done:** The scrape request sends a browser `User-Agent` and `Accept-Language`.
- **Where:** `app.py:34`
- **What:** Requests go out with the default `python-requests/x.y` user agent.
- **Why it matters:** That user agent is the easiest one for a site to block or rate-limit. A block shows up as B1/B2 (an empty list).
- **Suggested fix:** Send an explicit `User-Agent` (and `Accept-Language`) header. Treat this as a site you depend on but don't control.

### B4. Every page view scrapes Sporting News live (done)
- **Done:** Results are cached in memory per sport for 10 minutes (per gunicorn worker). A failed refresh falls back to the cached copy.
- **Where:** `scrape_News`, plus every league page in the frontend
- **What:** There is no caching. Each visit to a league page triggers a fresh outbound scrape.
- **Why it matters:** Each request takes about 0.5–2 s, ties up a worker, and makes blocking by Sporting News more likely.
- **Suggested fix:** Use a small in-process cache (for example a dict with a 5–10 minute TTL per sport), or `Cache-Control` headers on the JSON response.

### B5. Response shape: `"links"` for a single link, `"description"` always empty (Low)
- **Where:** `app.py:59-64`
- **What:** The key `links` holds one URL string, and `description` is always `""`.
- **Why it matters:** The name is misleading, and the frontend renders an empty `<p>` for every Sporting News card (see U5). Renaming means changing the frontend too, because `NewsCard.js` and the ESPN normalizer (`sportsPageHelpers.js:63`) both use `links`.
- **Suggested fix:** Either rename to `link` across backend and frontend in one change, or keep `links` and document it. Fill `description` from the card's summary text if there is one, or drop the field.

### B6. Unknown and extensionless paths return the home page with 200 (done)
- **Done:** `catch_all` serves `NBA.html` for `/NBA` and `/NBA/`. Unknown paths get `404.html` with a 404 status.
- **Where:** `catch_all`, `app.py:16-21`; `next.config.js` (export without `trailingSlash`)
- **What:** The export writes `NBA.html`, `NFL.html` and so on. A direct request to `/NBA` (a refresh, a bookmark or a shared link) doesn't match a file, so Flask returns `index.html`. Verified with the Flask test client: `/NBA` returns the HTML whose Next page is `/`, and `/does-not-exist` also returns `index.html` with 200.
- **Why it matters:** In-app navigation works, but a refresh or shared link to a league page most likely shows the home page instead. Missing pages are soft-404s, and `404.html` is never used.
- **Suggested fix:** In `catch_all`, if `path + ".html"` exists, serve it. Otherwise serve `404.html` with status 404. Alternatively, set `trailingSlash: true` in the Next config so the export writes `NBA/index.html`, and serve directory indexes.

### B7. `catch_all` checks existence by string concatenation (done)
- **Done:** The existence check now uses `werkzeug.security.safe_join` + `os.path.isfile`.
- **Where:** `app.py:18`
- **What:** `os.path.exists(app.static_folder + '/' + path)` runs on the raw path before `send_from_directory`. `send_from_directory` does block path traversal, so this is not exploitable, but the check can be true for paths that are then refused.
- **Why it matters:** Mostly maintainability: two different notions of "file exists".
- **Suggested fix:** Use `werkzeug.security.safe_join` for the check, or catch `NotFound` from `send_from_directory`.

### B8. CORS config is broad, and the credentials flag is misspelled (done)
- **Done:** `CORS(...)` and `Flask-Cors` are removed. The frontend calls the API on the same origin (F3).
- **Where:** `app.py:12` (`CORS(app, support_credentials=True)`)
- **What:** Flask-Cors's keyword is `supports_credentials`, so `support_credentials` is ignored. The result is "any origin, all routes, no credentials". The frontend is now served from the same origin, but it calls the API through the absolute `https://sports-odds.herokuapp.com/...` URL (see F3), which is only same-origin when the site is visited on that exact host.
- **Why it matters:** CORS is probably unnecessary, and the current setting doesn't do what it appears to.
- **Suggested fix:** After F3 (relative API URLs), remove `CORS(...)` and the `Flask-Cors` dependency. Or restrict it to `/api/*` and known origins.

### B9. Python 3.11 is pinned, and its end-of-life is October 2027 (done)
- **Done:** The app is on Flask 3.1.3 / Werkzeug 3.1.9 / Jinja2 3.1.6, with current requests, urllib3, certifi and Beautiful Soup. `.python-version` is now `3.14`. gunicorn stays at 23.0.0, because the latest major (27) couldn't be run on the Windows dev machine.
- **Where:** `.python-version`, `requirements.txt`
- **What:** The app is pinned to 3.11 because **Werkzeug 2.2.2 crashes on Python 3.12+** (`AttributeError: module 'ast' has no attribute 'Str'` when Flask starts). I reproduced this on 3.14.
- **Why it matters:** Heroku drops a Python version after it reaches end-of-life, so this needs to move before October 2027.
- **Suggested fix:** Upgrade to Flask 3.1 / Werkzeug 3.1 / Jinja2 ≥ 3.1.6 / MarkupSafe 3 / itsdangerous 2.2 / click ≥ 8.1.8 (+ blinker), then change `.python-version` to `3.13` or `3.14`. I smoke-tested this exact set on Python 3.14: all routes and the NBA scrape worked unchanged, with no deprecation warnings. This also fixes most of S3.

### B10. `print` used for logging (done)
- **Done:** The `print` is gone; `app.logger` warnings are used instead.
- **Where:** `app.py:40`
- **What:** A diagnostic `print` on every request.
- **Suggested fix:** Use `app.logger`, folded into B2.

---

## Frontend logic (`sports-odds/`)

### F1. MLB page shows NBA news (done)
- Fixed on 2026-12-20: `pages/MLB.js:31` now calls `/api/Sport_News/mlb`. `out/` was rebuilt; only the MLB page bundle changed.

### F2. One failed source blanks the whole league page (done)
- **Done:** `useSportsPageData` and the home page use `Promise.allSettled`, so each section renders from whatever loaded. "Offseason" only shows when the scoreboard actually loaded and was empty. Tested by stopping Flask: the NHL page still showed scores, standings and ESPN news.
- **Where:** `src/helpers/useSportsPageData.js:25-31`; `pages/HomePage.js:42-45` has the same pattern
- **What:** All four requests (scoreboard, ESPN news, Sporting News scrape, standings) run in one `Promise.all`. If any one rejects (scraper 500, ESPN hiccup), the `catch` runs and nothing at all is set: no scores, no standings, no news.
- **Why it matters:** The scraper is the most fragile source (B1–B3), and it currently takes the healthy ESPN data down with it.
- **Suggested fix:** Use `Promise.allSettled` and set each section from whichever requests succeeded.

### F3. API URLs are hardcoded to the Heroku hostname (done)
- **Done:** All pages call `/api/Sport_News/<sport>` (relative). For `npm run dev`, `next.config.js` rewrites `/api/*` to `http://127.0.0.1:5000`, so run `flask run` alongside.
- **Where:** `customNewsUrl` in `pages/NBA.js`, `NFL.js`, `NHL.js`, `MLB.js`, `WNBA.js`, `CFB.js`, `MCBB.js`, `WCBB.js`
- **What:** Each page calls `https://sports-odds.herokuapp.com/api/Sport_News/...`.
- **Why it matters:** Local dev (`flask run`) hits production. A custom domain or renamed app breaks news or turns it into a cross-origin call. It's also why CORS is still needed (B8).
- **Suggested fix:** Use relative URLs (`/api/Sport_News/nba`). Same origin in every environment, and the commented `127.0.0.1` lines can go.

### F4. Featured games and side news re-randomize on every render (done)
- **Done:** Featured games and side cards are picked once, when the data loads (stored in state). Both use one unbiased (Fisher–Yates) `getRandomItems` helper in `sportsPageHelpers.js`.
- **Where:** `pages/HomePage.js:79-91`
- **What:** `getRandomGames` and `getRandomItems` run in the component body, so any re-render picks new random games and articles. Two near-identical shuffle helpers also exist (`getRandomItems` locally, `getRandomGames` in `sportsPageHelpers.js`).
- **Why it matters:** Content can jump around. In dev, React Strict Mode renders twice, so it always reshuffles. Shuffling with `sort(() => 0.5 - Math.random())` is also biased.
- **Suggested fix:** Pick once when the data loads (store it in state, or `useMemo` on the data), and share one shuffle helper.

### F5. Leftover `console.log` calls (done)
- **Done:** Both `console.log` calls are removed.
- **Where:** `pages/HomePage.js:93`, `pages/MLB.js:35`
- **Suggested fix:** Remove them.

### F6. Old global state from the betting app (done)
- Removed on 2026-12-20: `src/GlobalContext.js` (unused user, bet and transaction state) and its `AppWrapper` in `pages/_app.js`. `out/` was rebuilt; only the `_app` chunk changed.

### F7. Unused npm dependencies (done)
- Removed on 2026-12-20: `dropbox`, `fileloader`, `he`, `react-icons`, `csv-loader` and `file-loader` from `sports-odds/package.json`; the root `package.json` / `package-lock.json`; and the commented `webpack`/`images` blocks in `next.config.js`. The root `node_modules/` folder is untracked and git-ignored, so it can be deleted locally.

### F8. Next.js 13.2.4 with `next export` (Medium)
- **Where:** `sports-odds/package.json` (`"build": "next build && next export"`), `next.config.js` (`exportPathMap`)
- **What:** The `next export` command was removed in Next 14. Static export is now `output: "export"` alone, which is already set. `exportPathMap` is legacy.
- **Why it matters:** Any Next upgrade (including security fixes, see S3) breaks the build script as written.
- **Suggested fix:** When upgrading, change `build` to just `next build`. Remove `exportPathMap`, which matches the default page discovery anyway.

### F9. `pages/HomePage.js` is also a public route (done)
- **Done:** Moved to `src/HomePage.js`, so `/HomePage` is no longer a route.
- **Where:** `pages/HomePage.js`
- **What:** Everything in `pages/` becomes a route, so `HomePage` is also reachable as `/HomePage.html`, rendering a second copy of the home page.
- **Suggested fix:** Move it to `src/` (as a component), and keep `pages/index.js` as the only home route.

### F10. React keys and the old `odds` field (done)
- **Done:** News cards are keyed on link + index, and featured games on `game.id`. The unused `odds` field is gone from both normalizers.
- **Where:** `pages/*.js` news lists (`key={item.headline}`), `HomePage.js:118` (`key={index}`); `odds` in `sportsPageHelpers.js:34` and `standingHelpers.js:419`
- **What:** Headlines can repeat across ESPN and Sporting News, which causes duplicate-key warnings. `odds` is computed but never displayed.
- **Suggested fix:** Key on the link URL or game `id`. Remove `odds` from the normalizers, or decide to show it.

---

## Styling / UI

### U1. Home page renders the header twice (done)
- **Done:** `index.js` no longer renders `<Header />`; `HomePage` renders it, like the league pages.
- **Where:** `pages/index.js:26` renders `<Header />`, and `pages/HomePage.js:97` renders it again
- **What:** The header was rendered twice on the home page (confirmed in the built `out/index.html`). Its navbar is pinned to the top of the window, so the two copies overlapped exactly and looked like one. The duplicate wasn't visible, but keyboard and screen-reader users got every nav link twice.
- **Suggested fix:** Keep the header in one place (only the league pages render it themselves, so remove it from `index.js`, or vice versa).

### U2. Branding still says "Sports Odds" / "Sport Odds" (done)
- **Done:** The name stays "Sports Odds". The tab-title typo ("Sport Odds") is fixed, and the meta description now reads "Live scores, standings and news for the NFL, NBA, WNBA, MLB, NHL and college sports". The README has since been rewritten to match the current app (no MySQL or Selenium; setup and deploy steps added).
- **Where:** `pages/index.js:9` (`<title>Sport Odds</title>`, missing the "s"), `index.js:10` (meta "Sports news and odds"), `HomePage.js:112` ("Welcome to Sports Odds"), logo images `Sports Odds-1.png` / `Sports_Odds.png` (alt text "Sports Odds logo" in `Header.js`)
- **Why it matters:** The site is news-only now, and the title has a typo.
- **Suggested fix:** Decide on the name, then update the title, meta description, heading, logo and alt text together. The README is similar: its Technologies section still lists MySQL and Selenium. (Its preview image link was fixed in `5e2a45b`.)

### U3. Head and fonts only set on the home page (done)
- **Done:** Fonts, favicon and the CSP meta are in `_document.js`; viewport and description are in `_app.js`, so every page gets them. Each league page has its own title (for example "NBA | Sports Odds").
- **Where:** `pages/index.js:8-24`
- **What:** The `<title>`, favicon `<link>` and Google Fonts `<link>` are only in `index.js`'s `<Head>`. The league pages get Next's default viewport tag but no title and no font stylesheet. Checked in the built `out/NBA.html`.
- **Why it matters:** On a direct load of a league page, the tab has no title and the Roboto Slab / Source Sans Pro fonts don't load, so it falls back to system fonts. It looks right only after arriving from the home page.
- **Suggested fix:** Move the shared `<Head>` content (fonts, favicon) into `_app.js`, and give each league page its own `<title>`.

### U4. Missing alt text on logos (done)
- **Done:** Featured-game team logos have `alt="<team> logo"`.
- **Where:** `HomePage.js:134-148` (team logos have no `alt`), side-card images (`alt=""` is fine for decorative images)
- **Suggested fix:** Use `alt={team.name + " logo"}`.

### U5. Empty description paragraph on Sporting News cards (done)
- **Done:** The description `<p>` only renders when there's text.
- **Where:** `src/helpers/NewsCard.js:15`
- **What:** `description` is always empty for scraped items (B5), but the `<p>` still renders and takes up margin.
- **Suggested fix:** Render the `<p>` only when `news.description` is non-empty.

### U6. News images are full-size and not lazy-loaded (done)
- **Done:** News images use `loading="lazy"`.
- **Where:** `NewsCard.js:7-12`
- **Suggested fix:** Add `loading="lazy"`.

---

### U7. Scoreboard improvements (done)
- **Where:** `src/Scoreboard.js`, `src/helpers/useScoreboard.js`, `src/helpers/sportsPageHelpers.js` (`normalizeEspnGame`), `styles/Scoreboard.module.css`, all league pages and `src/HomePage.js`.
- **What was done:** live scores refresh every 30 seconds while a game is in progress (only while the tab is visible); away team shown on top; start times in the visitor's time zone; winner bold and loser dimmed on finals, with a "Final" / "Final/OT" label; each card links to ESPN's game page; betting line (spread and O/U) and TV channel on upcoming games; live football possession, down and distance and red zone; live baseball outs, count and base runners; AP rankings for college teams; scroll arrows with card snapping; previous/next day (or week for NFL/CFB) with a jump back to today; dark-background team logos.
- **Not done:** hockey power-play info (ESPN's scoreboard doesn't send it); the standings table still uses the standard team logos, so dark logos there remain hard to see.
- **Known limits:** ESPN only sends betting lines for games that haven't started, and between plays it omits football down and distance (the possession dot stays).

## Security

### S1. A real-looking password is committed in git history (High)
- **Where:** `app.py`, the commented-out "local DB config" block (`MYSQL_PASSWORD`). Added in `b41e8da` (2023-04-01) and present in 22 commits up to and including `d83c69c` (current HEAD; this cleanup removes it from the working tree). The value is not reproduced here.
- **Why it matters:** The GitHub repo (`origin`) has the full history. If that password was used anywhere else (local MySQL root, other accounts), treat it as exposed.
- **Suggested fix:** Change that password wherever it's used. Rewriting history (`git filter-repo`) is optional and needs a force-push. Changing the password is the part that matters.

### S2. An API key was committed in git history (Medium)
- **Where:** `sports-odds/pages/api/hello.js`, a comment labelled "secret APIKey" added in `94a8655` (2023-03-23) and removed in `1dc3bf6` (2023-03-27). It's not in the current tree or in any `out/` build. The value is not reproduced here.
- **Why it matters:** It's still readable in history on GitHub.
- **Suggested fix:** Revoke or regenerate the key with whichever sports-data provider issued it.

Also found: a dev-only `SECRET_KEY` placeholder value in the same old `app.py` block (low risk; it was never the production key). No `.env`, SQL dump or key files were ever committed, and no Dropbox tokens show up anywhere in history (the old Dropbox code read the token from env vars).

### S3. Outdated dependencies with known advisories (Medium; Python half done)
- **Done (Python):** fixed by the B9 upgrade (only gunicorn remains on 23.0.0). Still open: `next` 13.2.4 and `axios` ^1.3.4 in `sports-odds/package.json`.
- **Where:** `requirements.txt`: Werkzeug 2.2.2, Jinja2 3.1.2, Flask-Cors 3.0.10, requests 2.28.1, urllib3 1.26.12, certifi 2022.9.24. `sports-odds/package.json`: next 13.2.4, axios ^1.3.4.
- **What:** All of these have published security fixes in later versions. Real exposure is limited, because the app takes no user input beyond a whitelisted sport name, renders no templates, has the Werkzeug debugger off, and Next is statically exported. But an old `certifi` CA bundle can also cause TLS failures to sites with newer certificates.
- **Suggested fix:** Do the B9 upgrade (Flask 3.1 stack) and bump requests/urllib3/certifi in the same pass. Upgrade Next along with F8.

### S4. Scraped URLs go straight into `href` (Low)
- **Where:** `NewsCard.js:5`, `HomePage.js:166/192`
- **What:** Links from Sporting News and ESPN go into `<a href>` unvalidated. React 18 still renders `javascript:` URLs (it only warns).
- **Why it matters:** The risk is low because the sources are reputable, but it's a scrape of a third-party page.
- **Suggested fix:** In `scrape_News`, keep only `http(s)` links. Optionally add `rel="noopener noreferrer"` if links open in new tabs.

### S5. `app.debug = True` was on in production (fixed in this cleanup)
- **Where:** formerly `app.py`
- **What:** Under gunicorn, the interactive debugger wasn't reachable, but debug mode still changed error handling (exceptions propagate to the server) and isn't meant for production. It has been removed. Use `flask run --debug` locally.

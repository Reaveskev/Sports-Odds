#!/usr/bin/python3

import os
import time

import requests
from bs4 import BeautifulSoup
from flask import Flask, jsonify, send_from_directory
from werkzeug.security import safe_join

app = Flask(__name__, static_folder='./sports-odds/out')

SPORTS = ["mlb", "nhl", "ncaa-basketball", "nba", "nfl", "ncaa-football", "wnba", "soccer", "womens-college-basketball"]

# Sporting News is a third-party site: identify as a normal browser and never
# wait long enough to tie up a gunicorn worker (Heroku's router gives up at 30s).
SCRAPE_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}
SCRAPE_TIMEOUT = (5, 10)  # (connect, read) seconds

# Per-process cache of scraped news: {sport: (fetched_at, news_list)}
NEWS_CACHE_SECONDS = 10 * 60
_news_cache = {}


@app.route("/", defaults={'path': ''})
@app.route('/<path:path>')
def catch_all(path):
    static = app.static_folder
    if path:
        # The static export writes NBA.html, NFL.html, ...: serve /NBA as NBA.html
        for candidate in (path, path.rstrip('/') + '.html'):
            full_path = safe_join(static, candidate)
            if full_path and os.path.isfile(full_path):
                return send_from_directory(static, candidate)
        return send_from_directory(static, '404.html'), 404
    return send_from_directory(static, 'index.html')


def fetch_sporting_news(sport):
    url = 'https://www.sportingnews.com/us/{}/news'.format(sport)

    page_to_scrape = requests.get(url, headers=SCRAPE_HEADERS, timeout=SCRAPE_TIMEOUT)
    page_to_scrape.raise_for_status()

    soup = BeautifulSoup(page_to_scrape.text, "html.parser")

    article_cards = soup.find_all("div", {"data-testid": "card--article-thumbnail"})
    if not article_cards:
        app.logger.warning("No article cards found for %s at %s; Sporting News markup may have changed", sport, url)

    news_list = []

    for card in article_cards[:10]:
        link_tag = card.find("a", href=True)
        headline_tag = card.find("h3", {"data-testid": "text--article-headline"})
        img_tag = card.find("img")

        if not link_tag or not headline_tag:
            continue

        headline = headline_tag.get_text(strip=True)
        link = link_tag["href"]
        image = img_tag["src"] if img_tag and img_tag.get("src") else ""

        if link.startswith("/"):
            link = "https://www.sportingnews.com" + link

        news_item = {
            "headline": headline,
            "links": link,
            "image": image,
            "description": ""
        }

        news_list.append(news_item)

    return news_list


@app.route('/api/Sport_News/<sport>')
def scrape_News(sport):
    if sport not in SPORTS:
        return jsonify({'error': 'Input a valid sports league'}), 400

    cached = _news_cache.get(sport)
    if cached and time.time() - cached[0] < NEWS_CACHE_SECONDS:
        return jsonify(cached[1])

    try:
        news_list = fetch_sporting_news(sport)
    except requests.RequestException as error:
        app.logger.warning("Sporting News request failed for %s: %s", sport, error)
        if cached:
            # Better slightly old news than none
            return jsonify(cached[1])
        return jsonify({'error': 'News source unavailable'}), 502

    # Don't cache an empty result: it usually means a blip or changed markup
    if news_list:
        _news_cache[sport] = (time.time(), news_list)

    return jsonify(news_list)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))

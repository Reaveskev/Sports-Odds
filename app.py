#!/usr/bin/python3

from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS
from bs4 import BeautifulSoup
import requests
import os

app = Flask(__name__, static_folder='./sports-odds/out')


cors = CORS(app, support_credentials=True)


@app.route("/", defaults={'path': ''})  
@app.route('/<path:path>')
def catch_all(path):
    if path != "" and os.path.exists(app.static_folder + '/' + path):
        return send_from_directory(app.static_folder, path)
    else:
        return send_from_directory(app.static_folder, 'index.html')


@app.route('/api/Sport_News/<sport>')
def scrape_News(sport):
    sports = ["mlb", "nhl", "ncaa-basketball", "nba", "nfl", "ncaa-football", "wnba", "soccer", "womens-college-basketball"]
    if sport not in sports:
        return jsonify({'error': 'Input a valid sports league'}), 400
        
    
    url = 'https://www.sportingnews.com/us/{}/news'.format(sport)

    
    page_to_scrape = requests.get(url)

    soup = BeautifulSoup(page_to_scrape.text, "html.parser")
 

    article_cards = soup.find_all("div", {"data-testid": "card--article-thumbnail"})
    print("Found article cards:", len(article_cards))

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

    return jsonify(news_list)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
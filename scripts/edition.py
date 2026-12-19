"""Build the static reader's edition from news and comic RSS feeds."""
import json
from html.parser import HTMLParser
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

feeds = {
    "Top Stories": "news", "World": "news/world", "Business": "news/business",
    "Technology": "news/technology", "Science": "news/science_and_environment",
    "Health": "news/health", "Sports": "sport", "Politics": "news/politics",
    "Culture": "news/entertainment_and_arts",
}

def fetch(pair):
    section, path = pair
    stories = []
    try:
        with urlopen(f"https://feeds.bbci.co.uk/{path}/rss.xml", timeout=15) as response:
            root = ET.fromstring(response.read(2_000_000))
        for item in root.findall("channel/item"):
            url = (item.findtext("link") or "").strip()
            title = (item.findtext("title") or "").strip()
            if not title or not url.startswith(("https://www.bbc.co.uk/", "https://www.bbc.com/")):
                continue
            try:
                date = parsedate_to_datetime(item.findtext("pubDate") or "").isoformat()
            except (ValueError, TypeError):
                continue
            thumb = item.find("{http://search.yahoo.com/mrss/}thumbnail")
            image = thumb.get("url", "") if thumb is not None else ""
            if not image.startswith("https://ichef.bbci.co.uk/"):
                image = ""
            stories.append(dict(title=title, url=url, date=date, image=image,
                                source="BBC Sport" if "/sport/" in url else "BBC News",
                                summary=(item.findtext("description") or "").strip()))
    except (OSError, ET.ParseError) as error:
        print(section, error)
    print(section, len(stories))
    return stories[:40]

comics = {
    "xkcd": ("https://xkcd.com/rss.xml", "xkcd.com", "imgs.xkcd.com"),
    "SMBC": ("https://www.smbc-comics.com/rss.php", "www.smbc-comics.com", "www.smbc-comics.com"),
    "Buttersafe": ("https://www.buttersafe.com/feed/", "www.buttersafe.com", "www.buttersafe.com"),
}

class Strip(HTMLParser):
    image = ""
    caption = ""

    def handle_starttag(self, tag, attrs):
        if tag == "img" and not self.image:
            attributes = dict(attrs)
            self.image = (attributes.get("src") or "").replace("http://", "https://", 1)
            self.caption = attributes.get("title") or ""

def fetch_comics(source):
    feed, host, images = comics[source]
    strips = []
    try:
        with urlopen(Request(feed, headers={"User-Agent": "Simply Syndicated RSS Reader (+https://hemant3370.github.io/news/)"}), timeout=15) as response:
            root = ET.fromstring(response.read(2_000_000))
        for item in root.findall("channel/item")[:10]:
            url = (item.findtext("link") or "").strip().replace("http://", "https://", 1)
            title = (item.findtext("title") or "").removeprefix("Saturday Morning Breakfast Cereal - ")
            strip = Strip()
            strip.feed(item.findtext("description") or "")
            if not title or not url.startswith(f"https://{host}/") or not strip.image.startswith(f"https://{images}/comics/"):
                continue
            try:
                date = parsedate_to_datetime(item.findtext("pubDate") or "")
            except (ValueError, TypeError):
                continue
            if date.tzinfo is None:
                date = date.replace(tzinfo=timezone.utc)
            strips.append(dict(title=title, url=url, source=source, image=strip.image,
                               date=date.astimezone(timezone.utc).isoformat(),
                               summary=strip.caption if strip.caption != title else ""))
    except (OSError, ET.ParseError) as error:
        print(source, error)
    print(source, len(strips))
    return strips

with ThreadPoolExecutor(max_workers=6) as pool:
    strips = pool.map(fetch_comics, comics)
    sections = dict(zip(feeds, pool.map(fetch, feeds.items())))
if not sections["Top Stories"] or sum(map(bool, sections.values())) < 6:
    raise SystemExit("Insufficient feeds. Keeping the last published edition.")
sections["Comics"] = sorted((a for feed in strips for a in feed), key=lambda a: a["date"], reverse=True)
edition = dict(updated=datetime.now(timezone.utc).isoformat(),
               sections={k: v for k, v in sections.items() if v})
Path("website/edition.json").write_text(json.dumps(edition, ensure_ascii=False))

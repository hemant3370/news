"""Build the static reader's edition from BBC RSS feeds."""
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.request import urlopen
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

with ThreadPoolExecutor(max_workers=5) as pool:
    sections = dict(zip(feeds, pool.map(fetch, feeds.items())))
if not sections["Top Stories"] or sum(map(bool, sections.values())) < 6:
    raise SystemExit("Insufficient feeds. Keeping the last published edition.")
edition = dict(updated=datetime.now(timezone.utc).isoformat(),
               sections={k: v for k, v in sections.items() if v})
Path("website/edition.json").write_text(json.dumps(edition, ensure_ascii=False))

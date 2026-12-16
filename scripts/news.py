"""Récupère les nouvelles du jour (Radio-Canada, RSS) et écrit news.json pour le Hub Uni."""
import json, re, urllib.request, xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

FEEDS = [
    ("Grands titres", "https://ici.radio-canada.ca/rss/4159"),
    ("Québec", "https://ici.radio-canada.ca/info/rss/regions/quebec/en-continu"),
]

def clean(t):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t or "")).strip()

out, seen = [], set()
for cat, url in FEEDS:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "hub-uni-news/1.0"})
        root = ET.fromstring(urllib.request.urlopen(req, timeout=20).read())
    except Exception as e:  # un flux en panne ne bloque pas l'autre
        print("erreur", url, e)
        continue
    for it in root.iter("item"):
        title, link = clean(it.findtext("title")), (it.findtext("link") or "").strip()
        if not title or link in seen:
            continue
        seen.add(link)
        try:
            ts = int(parsedate_to_datetime(it.findtext("pubDate")).timestamp() * 1000)
        except Exception:
            ts = 0
        img = ""
        for el in it:
            if el.tag.endswith("content") or el.tag.endswith("thumbnail") or el.tag == "enclosure":
                img = el.get("url") or img
        out.append({"cat": cat, "title": title, "link": link, "desc": clean(it.findtext("description"))[:220], "ts": ts, "img": img})

out.sort(key=lambda x: -x["ts"])
if out:
    with open("news.json", "w", encoding="utf-8") as f:
        json.dump({"items": out[:40]}, f, ensure_ascii=False, indent=1)
print(len(out), "nouvelles")

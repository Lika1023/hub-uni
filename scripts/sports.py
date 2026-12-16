"""Sport pour le Hub Uni : nouvelles (hockey, F1, football), Canadiens (LNH), F1, NFL. Écrit sports.json."""
import json, re, urllib.request, urllib.parse, xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

UA = {"User-Agent": "Mozilla/5.0 (hub-uni-sports)"}
log = []

def get(url, kind="json"):
    try:
        raw = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25).read()
        return json.loads(raw) if kind == "json" else raw
    except Exception as e:
        log.append(f"{url} : {e}")
        return None

def clean(t):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t or "")).strip()

def rss(urls, n=12):
    out, seen = [], set()
    for url in urls:
        raw = get(url, "xml")
        if not raw:
            continue
        try:
            root = ET.fromstring(raw)
        except Exception as e:
            log.append(f"{url} xml : {e}"); continue
        for it in root.iter("item"):
            title, link = clean(it.findtext("title")), (it.findtext("link") or "").strip()
            if not title or link in seen:
                continue
            seen.add(link)
            src = clean(it.findtext("source")) or urllib.parse.urlparse(url).netloc.replace("www.", "")
            title = re.sub(r"\s+-\s+" + re.escape(src) + r"$", "", title) if src else title
            try:
                ts = int(parsedate_to_datetime(it.findtext("pubDate")).timestamp() * 1000)
            except Exception:
                ts = 0
            img = ""
            for el in it:
                if el.tag.endswith("content") or el.tag.endswith("thumbnail") or el.tag == "enclosure":
                    img = el.get("url") or img
            out.append({"title": title, "link": link, "ts": ts, "src": src, "img": img})
        if len(out) >= n:
            break
    out.sort(key=lambda x: -x["ts"])
    return out[:n]

def gnews(q):
    return "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:3d", "hl": "fr-CA", "gl": "CA", "ceid": "CA:fr"})

news = {
    "hockey": rss(["https://www.rds.ca/arc/outboundfeeds/rss/category/hockey/canadiens/?outputType=xml", gnews("Canadiens de Montréal")]),
    "f1": rss(["https://www.rds.ca/arc/outboundfeeds/rss/category/course-automobile/formule-1/?outputType=xml", gnews("Formule 1")]),
    "football": rss(["https://www.rds.ca/arc/outboundfeeds/rss/category/football/nfl/?outputType=xml", gnews("NFL football")]),
}

# ---------- Canadiens (API publique de la LNH) ----------
hab = {"next": [], "last": []}
s = get("https://api-web.nhle.com/v1/club-schedule-season/MTL/now")
if s:
    for g in s.get("games", []):
        if g.get("gameType") not in (1, 2, 3):
            continue
        side = lambda t: {"abbrev": t.get("abbrev"), "name": (t.get("commonName") or {}).get("default") or (t.get("placeName") or {}).get("default"), "score": t.get("score"), "logo": t.get("logo")}
        tv = [b.get("network") for b in g.get("tvBroadcasts", []) if b.get("countryCode") == "CA"]
        item = {"id": g.get("id"), "start": g.get("startTimeUTC"), "state": g.get("gameState"), "away": side(g.get("awayTeam", {})), "home": side(g.get("homeTeam", {})),
                "tv": tv, "period": (g.get("gameOutcome") or {}).get("lastPeriodType", ""), "link": f"https://www.nhl.com/fr/gamecenter/{g.get('id')}",
                "recap": ("https://www.nhl.com" + g["threeMinRecapFr"]) if g.get("threeMinRecapFr") else ("https://www.nhl.com" + g["threeMinRecap"]) if g.get("threeMinRecap") else ""}
        (hab["last"] if g.get("gameState") in ("OFF", "FINAL") else hab["next"]).append(item)
    hab["last"] = hab["last"][-5:][::-1]
    hab["next"] = hab["next"][:6]
st = get("https://api-web.nhle.com/v1/standings/now")
if st:
    for t in st.get("standings", []):
        if (t.get("teamAbbrev") or {}).get("default") == "MTL":
            hab["record"] = {"w": t.get("wins"), "l": t.get("losses"), "otl": t.get("otLosses"), "pts": t.get("points"), "div": (t.get("divisionName") or ""), "rank": t.get("divisionSequence")}

# ---------- Formule 1 (API Jolpica, successeur d'Ergast) ----------
f1 = {}
now = datetime.now(timezone.utc)
year = now.year
races = []
for y in (year, year + 1):
    d = get(f"https://api.jolpi.ca/ergast/f1/{y}.json")
    races += ((d or {}).get("MRData", {}).get("RaceTable", {}).get("Races", []))
def rstart(r):
    return f"{r['date']}T{r.get('time', '12:00:00Z')}"
up = [r for r in races if rstart(r) >= now.strftime("%Y-%m-%dT%H:%M:%SZ")]
if up:
    r = up[0]
    sess = {k: f"{v['date']}T{v.get('time', '12:00:00Z')}" for k, v in r.items() if isinstance(v, dict) and "date" in v}
    f1["next"] = {"name": r["raceName"], "round": r["round"], "season": r["season"], "place": f"{r['Circuit']['Location']['locality']}, {r['Circuit']['Location']['country']}", "start": rstart(r), "sessions": sess}
    f1["upcoming"] = [{"name": x["raceName"], "start": rstart(x)} for x in up[1:5]]
last = get("https://api.jolpi.ca/ergast/f1/current/last/results.json")
lr = ((last or {}).get("MRData", {}).get("RaceTable", {}).get("Races") or [None])[0]
if lr:
    f1["last"] = {"name": lr["raceName"], "date": lr["date"], "podium": [{"pos": x["position"], "driver": f"{x['Driver']['givenName']} {x['Driver']['familyName']}", "team": x["Constructor"]["name"]} for x in lr["Results"][:3]]}
ds = get("https://api.jolpi.ca/ergast/f1/current/driverStandings.json")
sl = ((ds or {}).get("MRData", {}).get("StandingsTable", {}).get("StandingsLists") or [None])[0]
if sl:
    f1["standings"] = [{"pos": x["position"], "driver": f"{x['Driver']['givenName']} {x['Driver']['familyName']}", "pts": x["points"], "team": x["Constructors"][0]["name"]} for x in sl["DriverStandings"][:5]]

# ---------- NFL (tableau public d'ESPN) ----------
nfl = []
sb = get("https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard")
for e in (sb or {}).get("events", []):
    c = (e.get("competitions") or [{}])[0]
    teams = {t.get("homeAway"): {"abbrev": t["team"].get("abbreviation"), "name": t["team"].get("shortDisplayName"), "score": t.get("score"), "logo": t["team"].get("logo")} for t in c.get("competitors", [])}
    nfl.append({"start": e.get("date"), "state": e.get("status", {}).get("type", {}).get("state"), "detail": e.get("status", {}).get("type", {}).get("shortDetail"),
                "away": teams.get("away"), "home": teams.get("home"), "tv": [n for b in c.get("broadcasts", []) for n in b.get("names", [])], "link": (e.get("links") or [{}])[0].get("href", "")})
nfl_week = ((sb or {}).get("week") or {}).get("number")

out = {"at": int(now.timestamp() * 1000), "news": news, "hab": hab, "f1": f1, "nfl": {"week": nfl_week, "games": nfl}, "log": log[:20]}
with open("sports.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print({k: len(v) for k, v in news.items()}, "hab", len(hab["next"]), len(hab["last"]), "f1", list(f1), "nfl", len(nfl))
print("\n".join(log))

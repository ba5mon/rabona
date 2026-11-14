#!/usr/bin/env python3
"""
Builds RABONA Manager's transfer market: src/server/manager/players.json.

  python3 scripts/manager-players.py [cache-dir]      (default cache: .manager-cache/, git-ignored)

1. Wikidata (query.wikidata.org): footballers born since 1984 whose current club (a P54 statement with no end date;
   the latest start wins when there are several) plays in one of 16 leagues, with their position, country and the
   number of Wikipedias that have an article on them (sitelinks). One query per league; results are cached.
2. Positions: Wikidata's labels mapped to GK / DEF / MID / FWD (specific labels outweigh "midfielder" etc.;
   "wing half", "centerhalf" and "stopper" are used for midfielders there). The most famous per position are kept:
   200 goalkeepers, 650 defenders, 750 midfielders, 600 forwards.
3. Fame: yearly English Wikipedia views (median month × 12, as the quiz measures answers; wikimedia.org, slow because
   of rate limits, cached per player) and the sitelinks count, each turned into a rank within the position and
   averaged. Rating = 94 − 34 × rank^0.7 (60–94), minus 4 / 7 / 10 at 36 / 38 / 40+; price = 4 + 11 × ((rating − 60) / 34)^1.8
   million, to the nearest half million.
"""
import collections, json, os, re, subprocess, sys, time, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "server", "manager", "players.json")
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", ".manager-cache")
os.makedirs(CACHE, exist_ok=True)
UA = "RABONA-question-builder/1.0 (daily football trivia; https://github.com/ba5mon/rabona)"
YEAR = 2026
RANGE = ("2025110100", "2026103100")  # the twelve months the views are counted over

LEAGUES = {  # Wikidata ids of the leagues whose clubs' players are in the market
    "Q9448": "Premier League", "Q324867": "La Liga", "Q15804": "Serie A", "Q82595": "Bundesliga", "Q13394": "Ligue 1",
    "Q167541": "Eredivisie", "Q182994": "Primeira Liga", "Q255633": "Saudi Pro League", "Q18543": "MLS", "Q485568": "Süper Lig",
    "Q216022": "Belgian Pro League", "Q206813": "Brasileirão", "Q223170": "Argentine Primera", "Q14377162": "Scottish Premiership",
    "Q764690": "Liga MX", "Q19510": "EFL Championship",
}
ORDER = list(LEAGUES)
KEEP = {"GK": 200, "DEF": 650, "MID": 750, "FWD": 600}


def curl(url, accept="application/json", tries=20):
    for _ in range(tries):
        r = subprocess.run(["curl", "-sS", "--max-time", "150", "-w", "\n%{http_code}", "-H", "User-Agent: " + UA, "-H", "Api-User-Agent: " + UA,
                            "-H", "Accept: " + accept, url], capture_output=True, text=True)
        body, _, code = r.stdout.rpartition("\n")
        if code == "200": return body
        if code == "404": return None
        time.sleep(1.5)
    raise RuntimeError(f"no answer from {url[:80]}")


QUERY = """SELECT ?p ?pLabel ?article ?links ?dob ?club ?clubLabel ?start ?pos ?posLabel ?nat ?natLabel WHERE {
 ?club wdt:P118 wd:%s.
 ?p p:P54 ?st. ?st ps:P54 ?club. FILTER NOT EXISTS { ?st pq:P582 ?e }
 ?p wdt:P106 wd:Q937857; wikibase:sitelinks ?links. FILTER(?links >= 10)
 ?p wdt:P569 ?dob FILTER(?dob > "1984-01-01"^^xsd:dateTime)
 ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>.
 OPTIONAL { ?st pq:P580 ?start }
 OPTIONAL { ?p wdt:P413 ?pos }
 OPTIONAL { ?p wdt:P1532 ?nat }
 SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}"""


def league_rows(q):
    path = os.path.join(CACHE, f"L_{q}.json")
    if not os.path.exists(path):
        url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": QUERY % q})
        open(path, "w").write(curl(url, "application/sparql-results+json", tries=4))
        time.sleep(2)
    return json.load(open(path))["results"]["bindings"]


GK = {"goalkeeper"}
DEF = {"defender", "full-back", "centre-back", "wing-back", "right back", "left-back", "right-back"}
MID = {"midfielder", "wing half", "attacking midfielder", "defensive midfielder", "central midfielder", "wide midfielder",
       "left midfielder", "right midfielder", "playmaker", "centerhalf", "stopper"}
FWD = {"forward", "winger", "centre-forward", "attacker", "inside forward", "left winger", "right winger", "second striker", "wing", "inverted winger"}
GENERIC = {"defender", "midfielder", "forward", "wing half"}


def position(labels):
    if "woman" in labels: return None
    if labels & GK: return "GK"
    score = collections.Counter()
    for l in labels:
        for c, s in (("DEF", DEF), ("MID", MID), ("FWD", FWD)):
            if l in s: score[c] += 1 if l in GENERIC else 2
    return max(score, key=lambda c: (score[c], {"FWD": 2, "MID": 1, "DEF": 0}[c])) if score else None


def club_name(c):
    s = re.sub(r"\s+(F\.?C\.?|A\.?F\.?C\.?|C\.?F\.?|S\.?C\.?|Club de Fútbol|Football Club|Futebol Clube)$", "", c)
    return re.sub(r"^(F\.?C\.?|C\.?F\.?|A\.?C\.?|S\.?C\.?|SL|RC|RCD|CA|CD|Club)\s+", "", s)


def views(qid, title, cache):
    if qid in cache: return cache[qid]
    t = urllib.parse.quote(urllib.parse.unquote(title), safe="")
    body = curl(f"https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/{t}/monthly/{RANGE[0]}/{RANGE[1]}")
    months = [i["views"] for i in json.loads(body).get("items", [])] if body else []
    med = lambda a: sorted(a)[len(a) // 2] if a else 0
    cache[qid] = round(max(med(months), med(months[-3:])) * 12)
    return cache[qid]


def main():
    players = {}
    for q in ORDER:
        for b in league_rows(q):
            pid = b["p"]["value"].rsplit("/", 1)[1]
            r = players.setdefault(pid, {"name": b["pLabel"]["value"], "title": b["article"]["value"].rsplit("/", 1)[1], "links": int(b["links"]["value"]),
                                         "dob": b["dob"]["value"][:10], "clubs": {}, "pos": set(), "nat": set()})
            club, start = b["club"]["value"].rsplit("/", 1)[1], b.get("start", {}).get("value", "")[:10]
            old = r["clubs"].get(club)
            r["clubs"][club] = (b["clubLabel"]["value"], max(start, old[1]) if old else start, min(ORDER.index(q), old[2]) if old else ORDER.index(q))
            if "posLabel" in b: r["pos"].add(b["posLabel"]["value"])
            if "natLabel" in b: r["nat"].add(b["natLabel"]["value"])
    by = collections.defaultdict(list)
    for pid, r in players.items():
        p = position(r["pos"])
        if p: by[p].append((pid, r))
    vpath = os.path.join(CACHE, "views.json")
    vcache = json.load(open(vpath)) if os.path.exists(vpath) else {}
    out = []
    for pos, lst in by.items():
        lst.sort(key=lambda x: (-x[1]["links"], x[0]))
        lst = lst[:KEEP[pos]]
        for k, (pid, r) in enumerate(lst):
            views(pid, r["title"], vcache)
            if k % 25 == 0: json.dump(vcache, open(vpath, "w"))
        json.dump(vcache, open(vpath, "w"))
        n = len(lst)
        def ranks(key):  # 0 = most famous; ties share the best rank
            order = sorted(lst, key=key)
            out, prev = {}, None
            for i, (pid, r) in enumerate(order):
                v = key((pid, r))
                if v != prev: first, prev = i, v
                out[pid] = first / (n - 1)
            return out
        by_links = ranks(lambda x: -x[1]["links"])
        by_views = ranks(lambda x: -vcache.get(x[0], 0))
        for pid, r in lst:
            fame = (by_links[pid] + by_views[pid]) / 2
            rating = 94 - 34 * fame ** 0.7
            age = YEAR - int(r["dob"][:4])
            rating -= 10 if age >= 40 else 7 if age >= 38 else 4 if age >= 36 else 0
            rating = max(60, round(rating))
            price = round((4 + 11 * ((rating - 60) / 34) ** 1.8) * 2) / 2
            name = r["name"]
            if re.fullmatch(r"Q\d+", name): name = re.sub(r"\s*\(.*\)$", "", urllib.parse.unquote(r["title"]).replace("_", " "))
            club = sorted(r["clubs"].values(), key=lambda c: (c[1] or "0000", -c[2]), reverse=True)[0][0]
            out.append([pid, name, pos, club_name(club), sorted(r["nat"])[0] if r["nat"] else "", rating, int(round(price * 10)), int(r["dob"][:4])])
    out.sort(key=lambda x: (-x[5], x[1]))
    json.dump(out, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
    open(OUT, "a").write("\n")
    print(len(out), "footballers →", os.path.relpath(OUT), dict(collections.Counter(x[2] for x in out)))


if __name__ == "__main__":
    main()

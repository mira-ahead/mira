#!/usr/bin/env python3
"""MIRA-63: trace what PRIM exposes for the passages of one step-free journey.

Usage: scripts/trace-journey-passages.py FROM_STOP_AREA TO_STOP_AREA YYYYMMDDTHHMMSS [INDEX]

FROM/TO are the numbers of `stop_area:IDFM:<n>`. INDEX picks one of the 5 journeys
PRIM returns (default 0); PRIM answers change with the live timetable, so check
the printed departure time. Read-only: calls PRIM and the IDFM lift export, writes nothing.
Keys PRIM_API_KEY and IDFM_API_KEY come from apps/server/.env and are never printed.
"""
import json
import pathlib
import sys
import urllib.error
import urllib.parse
import urllib.request

ENV = pathlib.Path(__file__).resolve().parent.parent / "apps/server/.env"
PRIM = "https://prim.iledefrance-mobilites.fr/marketplace/v2/navitia/journeys"
LIFTS = "https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/etat-des-ascenseurs/exports/jsonl"


def env(name):
    for line in ENV.read_text().splitlines():
        if line.startswith(name + "="):
            return line.split("=", 1)[1].strip()
    sys.exit(f"{name} missing from {ENV}")


def fetch(url, headers):
    try:
        return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=120).read()
    except urllib.error.HTTPError as error:
        sys.exit(f"{url.split('?')[0]} answered {error.code}")


def station(place):
    point = (place or {}).get("stop_point") or {}
    area = point.get("stop_area") or (place or {}).get("stop_area") or {}
    return area.get("id", "").removeprefix("stop_area:IDFM:")


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    origin, destination, when = sys.argv[1:4]
    index = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    query = urllib.parse.urlencode({
        "from": f"stop_area:IDFM:{origin}", "to": f"stop_area:IDFM:{destination}",
        "datetime": when, "datetime_represents": "departure",
        "wheelchair": "true", "traveler_type": "wheelchair", "count": 5, "depth": 3,
    })
    body = json.loads(fetch(f"{PRIM}?{query}", {"apiKey": env("PRIM_API_KEY")}))
    journey = body["journeys"][index]
    print(f"journey {index}: {journey['departure_date_time']} -> {journey['arrival_date_time']}, {journey['nb_transfers']} transfers")

    stations = set()
    for s in journey["sections"]:
        if s["type"] == "waiting":
            continue
        a, b = station(s.get("from")), station(s.get("to"))
        stations |= {a, b}
        label = ""
        if s["type"] == "public_transport":
            info = s["display_informations"]
            label = f"{info['label']} direction {info.get('direction')}"
        print(f"- {s['type']:16} {label} {s.get('from', {}).get('name')} [{a}] -> {s.get('to', {}).get('name')} [{b}]")
        for via in s.get("vias", []):
            print(f"    via {via['id']} '{via['name']}' code={via['access_point'].get('access_point_code')} "
                  f"pathway_mode={via['pathway_mode']} entrance={via['is_entrance']} exit={via['is_exit']}")
        if s["type"] in ("transfer", "street_network") and not s.get("vias"):
            print("    (no via: PRIM names no passage for this section)")

    lifts = [json.loads(l) for l in fetch(LIFTS, {"Authorization": f"Apikey {env('IDFM_API_KEY')}"}).decode().splitlines() if l.strip()]
    for zdc in sorted(stations - {""}):
        here = [l for l in lifts if str(l["zdcid"]) == zdc]
        print(f"\nstation {zdc}: {len(here)} lifts in the IDFM export (fields: {', '.join(sorted(lifts[0]))})")
        for lift in here:
            print(f"  {lift['liftid']} | {lift['liftsituation']} | {lift['liftdirection']} | {lift['liftstatus']}")


main()

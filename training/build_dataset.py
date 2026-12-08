"""Builds query -> activity training pairs from the VibeCheck catalog.

The app asks the model two kinds of questions:
  * context: "an evening activity for a couple, indoors" -> which activities fit
  * taste:   "the user liked bowling"                    -> which activities are close to it

Both are generated here from the catalog's own metadata (team, environment, season, time of day,
budget, category), in Turkish and English, so the model learns what this app means by each situation.
Queries built from one set of templates are held out for evaluation, so the reported scores measure
phrasings the model never saw during training.

Usage: python training/build_dataset.py  (reads training/data/catalog.json, writes train/eval files)
"""
from __future__ import annotations

import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"

TEAM = {
    "tr": {"solo": "tek başıma", "duo": "bir arkadaşımla", "lovers": "sevgilimle", "group": "arkadaş grubumla"},
    "en": {"solo": "on my own", "duo": "with a friend", "lovers": "with my partner", "group": "with a group of friends"},
}
ENV = {
    "tr": {"Indoor": "kapalı mekânda", "Outdoor": "açık havada"},
    "en": {"Indoor": "indoors", "Outdoor": "outdoors"},
}
SEASON = {
    "tr": {"winter": "kış", "spring": "bahar", "summer": "yaz", "autumn": "sonbahar"},
    "en": {"winter": "winter", "spring": "spring", "summer": "summer", "autumn": "autumn"},
}
TIME = {
    "tr": {"morning": "sabah", "noon": "öğleden sonra", "evening": "akşam", "night": "gece"},
    "en": {"morning": "morning", "noon": "afternoon", "evening": "evening", "night": "night"},
}
BUDGET = {
    "tr": {1: "bedava ya da çok ucuz", 2: "orta bütçeli", 3: "biraz pahalı ama özel"},
    "en": {1: "free or very cheap", 2: "mid-budget", 3: "a bit pricey but special"},
}
CATEGORY = {
    "tr": {"spor": "spor", "doga": "doğa", "sanat": "sanat", "yemek": "yemek", "oyun": "oyun", "kultur": "kültür",
           "eglence": "eğlence", "rahat": "rahatlama", "kesif": "keşif", "ogrenme": "yeni bir şey öğrenme"},
    "en": {"spor": "sports", "doga": "nature", "sanat": "art", "yemek": "food", "oyun": "games", "kultur": "culture",
           "eglence": "fun", "rahat": "relaxing", "kesif": "exploring", "ogrenme": "learning something new"},
}

# The last template of each language is held out for evaluation.
TEMPLATES = {
    "tr": [
        "{team} {when} {env} yapılacak {cat} aktivitesi",
        "{team} {budget} bir {cat} planı, {when}",
        "{when} {team} ne yapsak? {env} olsun",
        "{team} {env} {cat} odaklı {budget} bir şey arıyorum, {when}",
    ],
    "en": [
        "a {cat} activity {team} {env} on a {when}",
        "{budget} {cat} plan {team}, {when}",
        "what can I do {team} on a {when}? something {env}",
        "looking for something {budget} and {cat}-themed to do {team} {env}, {when}",
    ],
}
TASTE = {
    "tr": ["{title} gibi şeyleri seviyorum", "{title} hoşuma gitti, buna benzer ne var?"],
    "en": ["I enjoyed {title}, suggest something similar", "more activities like {title}"],
}


def when(lang: str, activity: dict, rng: random.Random) -> str:
    season = rng.choice(activity.get("seasons") or list(SEASON[lang]))
    part = rng.choice(activity.get("times") or list(TIME[lang]))
    return f"{SEASON[lang][season]} {TIME[lang][part]}"


def env(lang: str, activity: dict, rng: random.Random) -> str:
    choice = activity["environment"]
    if choice == "Any":
        choice = rng.choice(["Indoor", "Outdoor"])
    return ENV[lang][choice]


def passage(activity: dict) -> str:
    return f"{activity['title']}. {activity['description']}"


def build(catalog: list[dict], seed: int = 7) -> tuple[list[dict], list[dict]]:
    rng = random.Random(seed)
    train, held_out = [], []
    for activity in catalog:
        for lang, templates in TEMPLATES.items():
            for index, template in enumerate(templates):
                fields = {
                    "team": TEAM[lang][rng.choice(activity["teams"])],
                    "when": when(lang, activity, rng),
                    "env": env(lang, activity, rng),
                    "cat": CATEGORY[lang][activity["category"]],
                    "budget": BUDGET[lang][activity["budget"]],
                }
                row = {"query": template.format(**fields), "positive": passage(activity), "id": activity["id"], "lang": lang}
                (held_out if index == len(templates) - 1 else train).append(row)

    # Taste pairs: an activity and another one from the same category that suits the same people.
    by_category: dict[str, list[dict]] = {}
    for activity in catalog:
        by_category.setdefault(activity["category"], []).append(activity)
    for activity in catalog:
        neighbours = [b for b in by_category[activity["category"]]
                      if b["id"] != activity["id"] and set(b["teams"]) & set(activity["teams"])]
        if not neighbours:
            continue
        for lang, templates in TASTE.items():
            other = rng.choice(neighbours)
            train.append({"query": templates[0].format(title=activity["title"]), "positive": passage(other),
                          "id": other["id"], "lang": lang})
            other = rng.choice(neighbours)
            held_out.append({"query": templates[1].format(title=activity["title"]), "positive": passage(other),
                             "id": other["id"], "lang": lang, "category": activity["category"]})
    rng.shuffle(train)
    return train, held_out


def main() -> None:
    catalog = json.loads((DATA / "catalog.json").read_text(encoding="utf-8"))
    train, held_out = build(catalog)
    for name, rows in (("train.jsonl", train), ("eval.jsonl", held_out)):
        with (DATA / name).open("w", encoding="utf-8") as out:
            for row in rows:
                out.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(f"{len(catalog)} activities -> {len(train)} training pairs, {len(held_out)} held-out queries")


if __name__ == "__main__":
    main()

# Fine-tuning the recommendation model

VibeCheck ranks activity ideas with a multilingual sentence-embedding model. This folder fine-tunes
[`intfloat/multilingual-e5-small`](https://huggingface.co/intfloat/multilingual-e5-small) on the app's own
activity catalog, so that Turkish and English descriptions of a situation ("bir kış akşamı sevgilimle,
kapalı mekânda" / "something cheap to do with friends outdoors") land close to the activities that fit it,
and liked activities land close to similar ones.

## Pipeline

| Step | Command | Output |
|---|---|---|
| 1. Export the catalog | `npm run catalog:export` | `training/data/catalog.json` |
| 2. Build training pairs | `python training/build_dataset.py` | `training/data/train.jsonl`, `eval.jsonl` |
| 3. Fine-tune | `python training/finetune.py` | `training/output/vibecheck-e5-small`, `training/results.json` |
| 4. Convert for the server | `python training/export_onnx.py` | `models/ygtknglc/vibecheck-e5-small` (8-bit ONNX) |

```sh
python -m venv .venv && source .venv/bin/activate
pip install -r training/requirements.txt
npm run catalog:export
python training/build_dataset.py
python training/finetune.py        # a few minutes on a laptop CPU, faster on Apple Silicon or a GPU
python training/export_onnx.py     # add --push-to-hub to publish it (needs `huggingface-cli login`)
```

The server picks up `models/ygtknglc/vibecheck-e5-small` on its next start and logs
`{"event":"model_loaded","model":"ygtknglc/vibecheck-e5-small"}`. If the folder is missing it falls back
to the base model, and if no model is available at all, recommendations are computed without it.

## Data

Training pairs are generated from the catalog's metadata (who it suits, indoor or outdoor, season, time of
day, budget, category) with Turkish and English templates, plus "liked X → similar Y" pairs inside a
category. One template per language is held out, so evaluation measures phrasings the model never saw.

## Training

- Loss: `MultipleNegativesRankingLoss`: in-batch negatives, the standard objective for retrieval embeddings.
- Batches never contain the same activity twice (`NO_DUPLICATES`), so it is never its own negative.
- `query: ` / `passage: ` prefixes match what E5 expects and what `server/engine/semantic.ts` sends.
- Defaults: 3 epochs, batch size 32, learning rate 2e-5, warm-up 10%.

## Evaluation

`finetune.py` ranks all activities for every held-out query before and after training and writes
Recall@5 and MRR@10 to `training/results.json`. A context query counts as a hit when its activity is in
the top 5; a taste query counts any activity from the liked category.

## Results

Held-out queries (848, phrasings never seen in training), ranking all 212 activities:

| Model | Recall@5 | MRR@10 |
|---|---|---|
| `multilingual-e5-small` (base) | 53.7% | 0.517 |
| VibeCheck fine-tuned (3 epochs, 1,696 pairs) | **64.6%** | **0.565** |

The server loads the 8-bit ONNX export. Scored on the same queries with Transformers.js the way the server
embeds them (the catalog in one batch, each query alone), it reaches Recall@5 63.9% and MRR@10 0.558.

Fine-tuning raised Recall@5 by 10.9 points (about 20% relative). Raw numbers: [`results.json`](results.json).

## How the app uses it

`server/engine/semantic.ts` scores ideas two ways with the model:

1. **Context:** how well each activity fits the chosen company, indoor/outdoor, season and time of day.
2. **Swipe history:** how close each activity is to what the user liked (weighted: a final pick counts more
   than a right swipe) minus half of how close it is to what they swiped away.

Both scores feed into the ranking in `server/engine/rank.ts` next to weather, nearby places and community
signals; the model's weight shrinks as real usage signals accumulate.

## Search conditions

The home screen search reads "at home", "outside", "cheap" and who is coming from the typed sentence
(`server/engine/search.ts`). `npx tsx training/evaluate_search.ts test` measures it on labelled Turkish
sentences:

| Reading conditions | Development (30) | Test (30) |
|---|---|---|
| First rules | 9 | 13 |
| Current rules | 30 | 28 |
| Current rules, gaps filled by nearest example sentences with the embedding model | 20 | 21 |

The rules were written against the development set. Both sets were written by the same author as the
rules, so the test score is likely higher than on real users' sentences. The embedding classifier was
tried and left out because it made results worse.


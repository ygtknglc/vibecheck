"""Fine-tunes multilingual-e5-small on VibeCheck's activity catalog.

Training uses in-batch negatives (MultipleNegativesRankingLoss): for each query the matching activity is
the positive and every other activity in the batch is a negative. Queries and passages get the "query: "
and "passage: " prefixes that E5 models expect and that server/engine/semantic.ts also uses.

The held-out queries are scored before and after training (Recall@5, MRR@10) and written to
training/results.json, so the effect of fine-tuning is measured rather than assumed.

Usage: python training/finetune.py [--base intfloat/multilingual-e5-small] [--epochs 3]
"""
from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer, losses
from sentence_transformers.training_args import BatchSamplers
from sentence_transformers.trainer import SentenceTransformerTrainer
from sentence_transformers.training_args import SentenceTransformerTrainingArguments
from datasets import Dataset

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"


def read(name: str) -> list[dict]:
    with (DATA / name).open(encoding="utf-8") as rows:
        return [json.loads(line) for line in rows]


def evaluate(model: SentenceTransformer, catalog: list[dict], held_out: list[dict]) -> dict:
    """Ranks the whole catalog for every held-out query. Taste queries count any activity of the liked category."""
    ids = [a["id"] for a in catalog]
    category = {a["id"]: a["category"] for a in catalog}
    passages = model.encode([f"passage: {a['title']}. {a['description']}" for a in catalog], normalize_embeddings=True)
    queries = model.encode([f"query: {row['query']}" for row in held_out], normalize_embeddings=True)
    ranks = np.argsort(-queries @ passages.T, axis=1)
    recall, mrr = [], []
    for row, order in zip(held_out, ranks):
        relevant = ({i for i in ids if category[i] == row["category"]} if "category" in row else {row["id"]})
        hits = [position for position, index in enumerate(order[:10]) if ids[index] in relevant]
        recall.append(1.0 if hits and hits[0] < 5 else 0.0)
        mrr.append(1.0 / (hits[0] + 1) if hits else 0.0)
    return {"recall@5": round(float(np.mean(recall)), 4), "mrr@10": round(float(np.mean(mrr)), 4), "queries": len(held_out)}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="intfloat/multilingual-e5-small")
    parser.add_argument("--output", default=str(ROOT / "output" / "vibecheck-e5-small"))
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--learning-rate", type=float, default=2e-5)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    random.seed(args.seed)
    catalog = json.loads((DATA / "catalog.json").read_text(encoding="utf-8"))
    train, held_out = read("train.jsonl"), read("eval.jsonl")

    model = SentenceTransformer(args.base)
    before = evaluate(model, catalog, held_out)
    print("before:", before)

    dataset = Dataset.from_dict({
        "anchor": [f"query: {row['query']}" for row in train],
        "positive": [f"passage: {row['positive']}" for row in train],
    })
    training_args = SentenceTransformerTrainingArguments(
        output_dir=str(ROOT / "output" / "checkpoints"),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        learning_rate=args.learning_rate,
        warmup_ratio=0.1,
        seed=args.seed,
        # Two queries about the same activity in one batch would count each other as negatives.
        batch_sampler=BatchSamplers.NO_DUPLICATES,
        save_strategy="no",
        logging_steps=20,
        report_to="none",
    )
    trainer = SentenceTransformerTrainer(
        model=model, args=training_args, train_dataset=dataset,
        loss=losses.MultipleNegativesRankingLoss(model),
    )
    trainer.train()

    after = evaluate(model, catalog, held_out)
    print("after:", after)
    model.save(args.output)
    results = {"base": args.base, "epochs": args.epochs, "training_pairs": len(train), "before": before, "after": after}
    (ROOT / "results.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    print(f"saved to {args.output}; scores in training/results.json")


if __name__ == "__main__":
    main()

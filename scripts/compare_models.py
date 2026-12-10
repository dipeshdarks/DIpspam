"""Train candidate variants on one split and compare them (measured, not guessed).

Every run records which dataset was used; with the proxy dataset the whole
comparison is stamped is_proxy=true and must be read as a sanity check only —
it does NOT tell you anything about accuracy on the original 268k dataset.

Usage:
    python scripts/compare_models.py
    python scripts/compare_models.py --csv data.csv --out benchmarks/model_comparison.json
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import accuracy_score, f1_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from dipspam.preprocessing import resolve_dataset

# (name, vectorizer kwargs, MultinomialNB alpha)
CANDIDATES = [
    ("baseline (notebook)", {}, 1.0),
    ("unigram-only", {"ngram_range": (1, 1)}, 1.0),
    ("min_df=1", {"min_df": 1}, 1.0),
    ("max_df=0.95", {"max_df": 0.95}, 1.0),
    ("nb_alpha=0.5", {}, 0.5),
    ("nb_alpha=2.0", {}, 2.0),
]


def make_pipeline(vec_kwargs: dict, alpha: float) -> Pipeline:
    vec = {
        "lowercase": True,
        "strip_accents": "unicode",
        "ngram_range": (1, 2),
        "min_df": 2,
        "max_df": 0.98,
    }
    vec.update(vec_kwargs)
    return Pipeline([
        ("tfidf", TfidfVectorizer(**vec)),
        ("classifier", MultinomialNB(alpha=alpha)),
    ])


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--csv", default=None)
    ap.add_argument("--out", default=str(ROOT / "benchmarks" / "model_comparison.json"))
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    df, dataset_name, is_proxy = resolve_dataset(args.csv)
    if is_proxy:
        print("=" * 72)
        print("PROXY DATASET:", dataset_name)
        print("Comparison is only meaningful as a relative sanity check.")
        print("=" * 72)

    X_train, X_test, y_train, y_test = train_test_split(
        df["message"], df["label"], test_size=0.20,
        random_state=args.seed, stratify=df["label"],
    )
    y_true = (y_test.values == "spam").astype(int)
    print(f"rows={len(df)} train={len(X_train)} test={len(X_test)}")

    results = []
    for name, vec_kwargs, alpha in CANDIDATES:
        pipe = make_pipeline(vec_kwargs, alpha)
        t0 = time.time()
        pipe.fit(X_train, y_train)
        fit_s = time.time() - t0

        classes = [str(c) for c in pipe.classes_]
        spam_idx = classes.index("spam")
        p_spam = pipe.predict_proba(X_test)[:, spam_idx]
        t1 = time.time()
        y_pred = pipe.predict(X_test)
        infer_s = time.time() - t1

        y_bin = (y_pred == "spam").astype(int)
        row = {
            "name": name,
            "accuracy": round(float(accuracy_score(y_true, y_bin)), 4),
            "spam_f1": round(float(f1_score(y_true, y_bin, pos_label=1)), 4),
            "roc_auc": round(float(roc_auc_score(y_true, p_spam)), 4),
            "n_features": int(pipe.named_steps["tfidf"].vocabulary_.__len__()),
            "fit_seconds": round(fit_s, 2),
            "test_infer_seconds": round(infer_s, 3),
        }
        results.append(row)
        print(f"  {name:22s} acc={row['accuracy']:.4f} spamF1={row['spam_f1']:.4f} "
              f"auc={row['roc_auc']:.4f} feats={row['n_features']}")

    results.sort(key=lambda r: (-r["accuracy"], -r["spam_f1"]))
    best = results[0]
    print(f"\nbest on this split: {best['name']} (acc {best['accuracy']})")

    payload = {
        "generated_at": __import__("pandas").Timestamp.utcnow().isoformat(),
        "dataset": {"name": dataset_name, "is_proxy": is_proxy, "rows": len(df),
                    "train": len(X_train), "test": len(X_test)},
        "split": {"test_size": 0.20, "random_state": args.seed, "stratify": True},
        "note": (
            "PROXY results are not comparable to the shipped model's real "
            "held-out metrics (96.79% / 53,668 rows)."
            if is_proxy else
            "Same split as Dipspam.ipynb — directly comparable to 0.9679 baseline."
        ),
        "results": results,
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

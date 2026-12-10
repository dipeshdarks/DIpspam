"""Train a DIPSPAM candidate model (TF-IDF + MultinomialNB) on a dataset.

Usage:
    python scripts/train.py                       # auto-resolve dataset
    python scripts/train.py --csv path/to/data.csv
    python scripts/train.py --output model/my_candidate.joblib

Safety rules:
  * NEVER overwrites model/dipspam_model.joblib unless --replace-shipped is
    passed explicitly. The default output is model/dipspam_model.candidate.joblib.
  * If the original training CSV is unavailable, the UCI SMS Spam Collection
    proxy is used and every result is loudly labelled PROXY — proxy numbers
    are NOT comparable to the shipped model's real held-out metrics.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from dipspam.config import EVAL_PATH, MODEL_PATH
from dipspam.preprocessing import resolve_dataset

DEFAULT_OUTPUT = ROOT / "model" / "dipspam_model.candidate.joblib"


def build_pipeline(ngram_max: int = 2, min_df: int = 2, max_df: float = 0.98,
                   alpha: float = 1.0) -> Pipeline:
    return Pipeline([
        ("tfidf", TfidfVectorizer(
            lowercase=True,
            strip_accents="unicode",
            ngram_range=(1, ngram_max),
            min_df=min_df,
            max_df=max_df,
        )),
        ("classifier", MultinomialNB(alpha=alpha)),
    ])


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--csv", default=None, help="dataset CSV (default: auto-resolve)")
    ap.add_argument("--output", default=str(DEFAULT_OUTPUT),
                    help="where to write the trained model")
    ap.add_argument("--replace-shipped", action="store_true",
                    help="ALLOW overwriting model/dipspam_model.joblib")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    df, dataset_name, is_proxy = resolve_dataset(args.csv)
    if is_proxy:
        print("=" * 72)
        print("PROXY DATASET IN USE:", dataset_name)
        print("These numbers are NOT comparable to the shipped model's")
        print("real held-out metrics (96.79% on 53,668 test rows).")
        print("=" * 72)

    X, y = df["message"], df["label"]
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=args.seed, stratify=y
    )
    print(f"dataset: {dataset_name}")
    print(f"rows: {len(df)}  train: {len(X_train)}  test: {len(X_test)}")
    print(f"class counts: {y.value_counts().to_dict()}")

    pipe = build_pipeline()
    t0 = time.time()
    pipe.fit(X_train, y_train)
    fit_s = time.time() - t0

    y_pred = pipe.predict(X_test)
    classes = [str(c) for c in pipe.classes_]
    spam_idx = classes.index("spam")
    p_spam = pipe.predict_proba(X_test)[:, spam_idx]
    y_true = (y_test.values == "spam").astype(int)
    y_bin = (y_pred == "spam").astype(int)

    metrics = {
        "accuracy": round(float(accuracy_score(y_true, y_bin)), 4),
        "spam_precision": round(float(precision_score(y_true, y_bin)), 4),
        "spam_recall": round(float(recall_score(y_true, y_bin)), 4),
        "spam_f1": round(float(f1_score(y_true, y_bin)), 4),
        "ham_precision": round(float(precision_score(1 - y_true, 1 - y_bin)), 4),
        "ham_recall": round(float(recall_score(1 - y_true, 1 - y_bin)), 4),
        "ham_f1": round(float(f1_score(1 - y_true, 1 - y_bin)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, p_spam)), 4),
        "confusion_matrix": {
            k: int(v) for k, v in
            zip(("tn", "fp", "fn", "tp"), confusion_matrix(y_true, y_bin).ravel())
        },
        "fit_seconds": round(fit_s, 2),
        "n_features": int(pipe.named_steps["tfidf"].vocabulary_.__len__()),
    }

    print(f"\nheld-out metrics ({'PROXY' if is_proxy else 'real'} split):")
    for k, v in metrics.items():
        print(f"  {k}: {v}")

    if not is_proxy and EVAL_PATH.is_file():
        shipped = json.loads(EVAL_PATH.read_text(encoding="utf-8"))
        base = shipped["overall"]["accuracy"]
        print(f"\nvs shipped model on the same split: "
              f"{base:.4f} -> {metrics['accuracy']:.4f} "
              f"({metrics['accuracy'] - base:+.4f})")

    out = Path(args.output)
    if out.resolve() == MODEL_PATH.resolve() and not args.replace_shipped:
        print("\nREFUSING to overwrite the shipped model without --replace-shipped")
        return 1
    out.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipe, out)
    print(f"\nwrote {out} ({out.stat().st_size / 1e6:.1f} MB)")
    if out.resolve() == MODEL_PATH.resolve():
        print("NOTE: regenerate model/evaluation.json (scripts/evaluate.py) so "
              "/api/metrics matches the new artifact.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Evaluate a DIPSPAM model on a held-out split and emit evaluation.json.

Reproduces Dipspam.ipynb exactly (cleaning → stratified 80/20 split,
random_state=42 → predict_proba) for the ORIGINAL dataset. With the proxy
dataset the output is clearly marked and must not be published as the
shipped model's metrics.

Usage:
    python scripts/evaluate.py                       # shipped model, auto dataset
    python scripts/evaluate.py --model model/x.joblib --out /tmp/ev.json
    python scripts/evaluate.py --no-curves           # skip ROC/PR curves (faster)
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import joblib
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from dipspam.config import EVAL_PATH, MODEL_PATH
from dipspam.preprocessing import resolve_dataset


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--model", default=str(MODEL_PATH))
    ap.add_argument("--csv", default=None, help="dataset CSV (default: auto-resolve)")
    ap.add_argument("--out", default=str(EVAL_PATH))
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--no-curves", action="store_true")
    args = ap.parse_args()

    model_path = Path(args.model)
    if not model_path.is_file():
        raise SystemExit(f"model not found: {model_path}")

    t0 = time.time()
    df, dataset_name, is_proxy = resolve_dataset(args.csv)
    if is_proxy:
        print("=" * 72)
        print("PROXY DATASET IN USE:", dataset_name)
        print("Do NOT publish this output as the shipped model's metrics.")
        print("=" * 72)

    X_train, X_test, _y_train, y_test = train_test_split(
        df["message"], df["label"], test_size=0.20,
        random_state=args.seed, stratify=df["label"],
    )
    print(f"clean rows: {len(df)}  train: {len(X_train)}  test: {len(X_test)}")

    pipeline = joblib.load(model_path)
    classes = [str(c) for c in pipeline.classes_]
    spam_idx = classes.index("spam")
    p_spam = pipeline.predict_proba(X_test)[:, spam_idx]
    y_pred = np.where(p_spam >= 0.5, "spam", "ham")
    y_true = (y_test.values == "spam").astype(int)
    y_bin = (y_pred == "spam").astype(int)

    acc = accuracy_score(y_true, y_bin)
    prec_spam = precision_score(y_true, y_bin, pos_label=1)
    rec_spam = recall_score(y_true, y_bin, pos_label=1)
    f1_spam = f1_score(y_true, y_bin, pos_label=1)
    prec_ham = precision_score(y_true, y_bin, pos_label=0)
    rec_ham = recall_score(y_true, y_bin, pos_label=0)
    f1_ham = f1_score(y_true, y_bin, pos_label=0)
    tn, fp, fn, tp = (int(x) for x in confusion_matrix(y_true, y_bin).ravel())
    ap = float(average_precision_score(y_true, p_spam))

    print(f"accuracy: {acc:.4f}")
    print(f"spam P/R/F1: {prec_spam:.4f}/{rec_spam:.4f}/{f1_spam:.4f}")
    print(f"ham  P/R/F1: {prec_ham:.4f}/{rec_ham:.4f}/{f1_ham:.4f}")
    print(f"CM: tn={tn} fp={fp} fn={fn} tp={tp}  AP={ap:.4f}")

    roc_auc = roc_points = pr_points = None
    if not args.no_curves:
        fpr, tpr, _ = roc_curve(y_true, p_spam)
        keep = np.unique(np.linspace(0, len(fpr) - 1, min(120, len(fpr))).astype(int))
        roc_points = [[round(float(fpr[i]), 5), round(float(tpr[i]), 5)] for i in keep]
        roc_auc = float(np.trapezoid(tpr, fpr)) if hasattr(np, "trapezoid") else float(np.trapz(tpr, fpr))

        prec, rec, _ = precision_recall_curve(y_true, p_spam)
        keep2 = np.unique(np.linspace(0, len(rec) - 1, min(120, len(rec))).astype(int))
        pr_points = [[round(float(rec[i]), 5), round(float(prec[i]), 5)] for i in keep2]

    report = classification_report(
        y_true, y_bin, target_names=["ham", "spam"], output_dict=True, zero_division=0
    )
    ham_n = int((df["label"] == "ham").sum())
    spam_n = int((df["label"] == "spam").sum())

    payload = {
        "generated_at": __import__("pandas").Timestamp.utcnow().isoformat(),
        "source": (
            f"{dataset_name} — 20% split, random_state={args.seed}, stratified; "
            f"predictions from {model_path.name}"
        ),
        "dataset": {
            "total": len(df), "ham": ham_n, "spam": spam_n,
            "ham_pct": round(100 * ham_n / len(df), 2),
            "spam_pct": round(100 * spam_n / len(df), 2),
            "train": len(X_train), "test": len(X_test),
            "is_proxy": is_proxy,
            "name": dataset_name,
        },
        "overall": {
            "accuracy": round(float(acc), 4),
            "precision": round(float(report["weighted avg"]["precision"]), 4),
            "recall": round(float(report["weighted avg"]["recall"]), 4),
            "f1": round(float(report["weighted avg"]["f1-score"]), 4),
            "roc_auc": round(roc_auc, 4) if roc_auc is not None else None,
            "pr_auc": round(ap, 4),
        },
        "per_class": {
            "spam": {"precision": round(float(prec_spam), 4), "recall": round(float(rec_spam), 4),
                     "f1": round(float(f1_spam), 4), "support": int(report["spam"]["support"])},
            "ham": {"precision": round(float(prec_ham), 4), "recall": round(float(rec_ham), 4),
                    "f1": round(float(f1_ham), 4), "support": int(report["ham"]["support"])},
        },
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
        "roc_curve": {"points": roc_points, "auc": round(roc_auc, 4) if roc_auc is not None else None},
        "pr_curve": {"points": pr_points, "average_precision": round(ap, 4)},
        "threshold": 0.5,
        "model": {
            "type": "sklearn.pipeline.Pipeline",
            "steps": ["tfidf", "classifier"],
            "vectorizer": {
                "lowercase": True, "strip_accents": "unicode",
                "ngram_range": [1, 2], "min_df": 2, "max_df": 0.98,
                "n_features": int(pipeline.named_steps["tfidf"].idf_.shape[0]),
            },
            "classifier": "MultinomialNB",
            "classes": classes,
            "artifact_sha256_prefix": None,
        },
        "elapsed_sec": round(time.time() - t0, 1),
    }

    out = Path(args.out)
    if is_proxy and out.resolve() == EVAL_PATH.resolve():
        print("\nREFUSING to overwrite model/evaluation.json with PROXY results "
              "(pass --out explicitly to save elsewhere)")
        return 1

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"\nwrote {out} ({out.stat().st_size} bytes) in {payload['elapsed_sec']}s")
    if is_proxy:
        print("reminder: this is PROXY output — the live /api/metrics still "
              "serves the real evaluation.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

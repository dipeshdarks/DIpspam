"""Generate evaluation.json from the REAL model on the REAL held-out test set.

Reproduces Dipspam.ipynb exactly:
  - cleaning (fillna/strip/label normalize/drop_duplicates)
  - train_test_split(test_size=0.20, random_state=42, stratify=y)
  - pipeline.predict_proba
Writes ml/model/evaluation.json consumed by GET /api/metrics.
"""
import json
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split

ROOT = Path.cwd()
for cand in [ROOT / "dataset_v3_for_deberta.csv", ROOT.parent / "dataset_v3_for_deberta.csv"]:
    if cand.exists():
        CSV = cand
        break
else:
    raise SystemExit(f"dataset not found near {ROOT}")
MODEL_DIRS = [ROOT / "ml" / "model", ROOT / "model", ROOT.parent / "ml" / "model"]
MODEL = next((d / "dipspam_model.joblib" for d in MODEL_DIRS if (d / "dipspam_model.joblib").is_file()), None)
if MODEL is None:
    raise SystemExit(f"model file not found in {[str(d) for d in MODEL_DIRS]}")
OUT = MODEL.parent / "evaluation.json"

t0 = time.time()

# --- load + clean exactly like notebook cells 2-4 ---
df = pd.read_csv(CSV)
df = df[["message", "label"]].copy()
df["message"] = df["message"].fillna("").astype(str).str.strip()
df["label"] = df["label"].fillna("").astype(str).str.strip().str.lower()
df["label"] = df["label"].replace(
    {"1": "spam", "0": "ham", "malicious": "spam", "benign": "ham", "not spam": "ham"}
)
df = df[(df["message"] != "") & (df["label"].isin(["spam", "ham"]))].copy()
df = df.drop_duplicates(subset=["message", "label"]).reset_index(drop=True)

print(f"clean rows: {len(df)}")
print(df["label"].value_counts().to_dict())

# --- split exactly like notebook cell 9 ---
X_train, X_test, y_train, y_test = train_test_split(
    df["message"], df["label"], test_size=0.20, random_state=42, stratify=df["label"]
)
print(f"train: {len(X_train)}  test: {len(X_test)}")

# --- real model predictions ---
pipeline = joblib.load(MODEL)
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

cm = confusion_matrix(y_true, y_bin)  # [[tn, fp], [fn, tp]]
tn, fp, fn, tp = (int(x) for x in cm.ravel())

print(f"accuracy: {acc:.4f}")
print(f"spam P/R/F1: {prec_spam:.4f}/{rec_spam:.4f}/{f1_spam:.4f}")
print(f"ham  P/R/F1: {prec_ham:.4f}/{rec_ham:.4f}/{f1_ham:.4f}")
print(f"CM: tn={tn} fp={fp} fn={fn} tp={tp}")

# --- ROC curve (downsampled) ---
fpr, tpr, roc_thr = roc_curve(y_true, p_spam)
keep = np.unique(np.linspace(0, len(fpr) - 1, min(120, len(fpr))).astype(int))
roc_points = [
    [round(float(fpr[i]), 5), round(float(tpr[i]), 5)] for i in keep
]

# --- Precision-Recall curve (downsampled) ---
prec, rec, pr_thr = precision_recall_curve(y_true, p_spam)
keep2 = np.unique(np.linspace(0, len(rec) - 1, min(120, len(rec))).astype(int))
pr_points = [
    [round(float(rec[i]), 5), round(float(prec[i]), 5)] for i in keep2
]

# --- AUCs (trapezoid) ---
roc_auc = float(np.trapezoid(tpr, fpr)) if hasattr(np, "trapezoid") else float(np.trapz(tpr, fpr))
# PR AUC (average precision)
ap = float(np.sum(np.diff(rec) * prec[:-1])) if len(rec) > 1 else 0.0
# trapezoid on PR is less standard; use average precision (sklearn style)
from sklearn.metrics import average_precision_score
ap = float(average_precision_score(y_true, p_spam))

report = classification_report(
    y_true, y_bin, target_names=["ham", "spam"], output_dict=True, zero_division=0
)

# --- dataset stats (from cleaned frame) ---
ham_n = int((df["label"] == "ham").sum())
spam_n = int((df["label"] == "spam").sum())
total_n = int(len(df))

payload = {
    "generated_at": pd.Timestamp.utcnow().isoformat(),
    "source": "Dipspam.ipynb held-out test set (20% split, random_state=42, stratified) — predictions from dipspam_model.joblib",
    "dataset": {
        "total": total_n,
        "ham": ham_n,
        "spam": spam_n,
        "ham_pct": round(100 * ham_n / total_n, 2),
        "spam_pct": round(100 * spam_n / total_n, 2),
        "train": int(len(X_train)),
        "test": int(len(X_test)),
    },
    "overall": {
        "accuracy": round(float(acc), 4),
        "precision": round(float(report["weighted avg"]["precision"]), 4),
        "recall": round(float(report["weighted avg"]["recall"]), 4),
        "f1": round(float(report["weighted avg"]["f1-score"]), 4),
        "roc_auc": round(roc_auc, 4),
        "pr_auc": round(ap, 4),
    },
    "per_class": {
        "spam": {
            "precision": round(float(prec_spam), 4),
            "recall": round(float(rec_spam), 4),
            "f1": round(float(f1_spam), 4),
            "support": int(report["spam"]["support"]),
        },
        "ham": {
            "precision": round(float(prec_ham), 4),
            "recall": round(float(rec_ham), 4),
            "f1": round(float(f1_ham), 4),
            "support": int(report["ham"]["support"]),
        },
    },
    "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
    "roc_curve": {"points": roc_points, "auc": round(roc_auc, 4)},
    "pr_curve": {"points": pr_points, "average_precision": round(ap, 4)},
    "threshold": 0.5,
    "model": {
        "type": "sklearn.pipeline.Pipeline",
        "steps": ["tfidf", "classifier"],
        "vectorizer": {
            "lowercase": True,
            "strip_accents": "unicode",
            "ngram_range": [1, 2],
            "min_df": 2,
            "max_df": 0.98,
            "n_features": int(pipeline.named_steps["tfidf"].idf_.shape[0]),
        },
        "classifier": "MultinomialNB",
        "classes": classes,
        "sklearn_version_trained": "1.6.1",
    },
    "elapsed_sec": round(time.time() - t0, 1),
}

OUT.write_text(json.dumps(payload, indent=2), encoding="utf-8")
print(f"\nwrote {OUT} ({OUT.stat().st_size} bytes) in {payload['elapsed_sec']}s")
print("verification vs notebook: acc 0.9679 | spam P/R/F1 0.93/0.95/0.94 | ham 0.98/0.97/0.98")

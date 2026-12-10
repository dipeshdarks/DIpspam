"""Configuration: paths, limits and tunables (env-overridable).

Everything the API and the training/evaluation scripts share lives here so
there is a single source of truth for limits and artifact locations.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent

MODEL_PATH = Path(os.environ.get("MODEL_PATH") or ROOT / "model" / "dipspam_model.joblib")
EVAL_PATH = Path(os.environ.get("EVAL_PATH") or ROOT / "model" / "evaluation.json")
PUBLIC_DIR = ROOT / "public"

# Fingerprint of the original trained artifact (verified against the HF Space
# copy). Used for provenance reporting in /api/info — a mismatch is logged but
# never blocks a deliberately retrained model.
SHIPPED_MODEL_SHA256 = (
    "9e0b2bfed160053359b5780f075d57b4f46f12393d6bc56320873517d09d92fc"
)

# Input validation
MAX_MESSAGE_LENGTH = 10_000
MAX_BATCH_SIZE = 32
MIN_THRESHOLD = 0.05
MAX_THRESHOLD = 0.95
DEFAULT_THRESHOLD = 0.5
BODY_LIMIT_BYTES = 600_000

# Abuse protection (best-effort per instance — serverless instances each keep
# their own counters; documented in README).
RATE_LIMIT_WINDOW_MS = int(os.environ.get("RATE_LIMIT_WINDOW_MS", "60000"))
RATE_LIMIT_MAX = int(os.environ.get("RATE_LIMIT_MAX", "60"))

# CORS is OFF by default: the dashboard is same-origin, so no cross-origin
# access is required. Set ALLOWED_ORIGINS=https://a.example,https://b.example
# to opt in explicitly.
ALLOWED_ORIGINS: list[str] = [
    o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()
]

API_VERSION = "2.0.0"
MODEL_NAME = "MultinomialNB+TF-IDF"
ALGORITHM = "TF-IDF (1-2 grams) + MultinomialNB"

# Fallback held-out metrics from Dipspam.ipynb (20% split, random_state=42,
# stratified). Used only when model/evaluation.json is unavailable.
FALLBACK_METRICS: dict[str, Any] = {
    "algorithm": ALGORITHM,
    "dataset_rows": 268340,
    "dataset_ham": 194504,
    "dataset_spam": 73836,
    "training_rows": 214672,
    "test_rows": 53668,
    "test_accuracy": 0.9679,
    "spam_precision": 0.93,
    "spam_recall": 0.95,
    "spam_f1": 0.94,
    "ham_precision": 0.98,
    "ham_recall": 0.97,
    "ham_f1": 0.98,
    "source": "Dipspam.ipynb held-out test set (20% split, random_state=42)",
}


def metrics_from_evaluation(ev: dict[str, Any]) -> dict[str, Any]:
    """Map evaluation.json (real artifacts) onto the health-endpoint schema.

    Keys are kept identical to FALLBACK_METRICS so consumers never see a
    shape change whether the artifact exists or not.
    """
    try:
        ds = ev["dataset"]
        ov = ev["overall"]
        pc = ev["per_class"]
        return {
            "algorithm": ALGORITHM,
            "dataset_rows": ds["total"],
            "dataset_ham": ds["ham"],
            "dataset_spam": ds["spam"],
            "training_rows": ds["train"],
            "test_rows": ds["test"],
            "test_accuracy": ov["accuracy"],
            "spam_precision": pc["spam"]["precision"],
            "spam_recall": pc["spam"]["recall"],
            "spam_f1": pc["spam"]["f1"],
            "ham_precision": pc["ham"]["precision"],
            "ham_recall": pc["ham"]["recall"],
            "ham_f1": pc["ham"]["f1"],
            "source": "Held-out test set (20% split, random_state=42, stratified)",
        }
    except (KeyError, TypeError):
        return dict(FALLBACK_METRICS)

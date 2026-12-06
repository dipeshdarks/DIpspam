"""DIPSPAM AI — FastAPI backend (Vercel Python function entrypoint).

Serves the real trained sklearn pipeline (TF-IDF + MultinomialNB) and the
static dashboard in public/. Vercel detects the FastAPI `app` below and
routes every request to this module.
"""

import os
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

# ---------------------------------------------------------------------------
# Model loading
# ---------------------------------------------------------------------------

MODEL_PATH = Path(
    os.environ.get("MODEL_PATH")
    or Path(__file__).resolve().parent.parent / "model" / "dipspam_model.joblib"
)

# Real metrics recorded by the training notebook (Dipspam.ipynb cells 9-11):
# held-out test set, 20% split, random_state=42, stratified.
MODEL_METRICS: Dict[str, Any] = {
    "algorithm": "TF-IDF (1-2 grams) + MultinomialNB",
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

_state: Dict[str, Any] = {
    "pipeline": None,
    "error": None,
    "load_ms": None,
    "classes": [],
    "spam_idx": 1,
    "ham_idx": 0,
}


def _load_model() -> None:
    """Load the trusted model file shipped inside this repository.

    Failure never crashes the process: /api/health reports it and
    /api/predict answers 503 until a reload succeeds.
    """
    started = time.perf_counter()
    try:
        if not MODEL_PATH.is_file():
            raise FileNotFoundError(f"model file not found: {MODEL_PATH}")
        pipeline = joblib.load(MODEL_PATH)
        classes = [str(c) for c in getattr(pipeline, "classes_", [])]
        if not classes:
            raise ValueError("model has no classes_ attribute")
        spam_idx = next(
            (i for i, c in enumerate(classes) if c.lower() == "spam"), len(classes) - 1
        )
        ham_idx = 1 - spam_idx if len(classes) == 2 else 0
        _state.update(
            pipeline=pipeline,
            error=None,
            load_ms=round((time.perf_counter() - started) * 1000, 1),
            classes=classes,
            spam_idx=spam_idx,
            ham_idx=ham_idx,
        )
    except Exception as exc:  # noqa: BLE001 — surface any load failure cleanly
        _state.update(pipeline=None, error=f"{type(exc).__name__}: {exc}", load_ms=None)


_load_model()


# ---------------------------------------------------------------------------
# Prediction helpers (logic preserved from the original app.py / HF Space)
# ---------------------------------------------------------------------------


def _spam_probability(text: str) -> float:
    pipeline = _state["pipeline"]
    prob = pipeline.predict_proba([text])[0]
    return float(prob[_state["spam_idx"]])


def _explain(text: str) -> Optional[Dict[str, List[List[Any]]]]:
    """Per-token log-odds contribution toward SPAM (real model coefficients).

    Ported from the original notebook UI. Returns None when the pipeline
    shape does not support it — never blocks a prediction.
    """
    try:
        pipeline = _state["pipeline"]
        final, pre = pipeline[-1], pipeline[:-1]
        X = pre.transform([text])
        if not hasattr(X, "tocoo"):
            return None
        X = X.tocoo()
        names = None
        try:
            names = pre.get_feature_names_out()
        except Exception:
            for _, step in reversed(pre.steps):
                if hasattr(step, "get_feature_names_out"):
                    names = step.get_feature_names_out()
                    break
        if names is None:
            return None
        if hasattr(final, "feature_log_prob_"):
            lp = np.asarray(final.feature_log_prob_)
            w = lp[_state["spam_idx"]] - lp[_state["ham_idx"]]
        elif hasattr(final, "coef_"):
            coef = np.asarray(final.coef_)
            w = (
                (coef[0] if _state["spam_idx"] == 1 else -coef[0])
                if coef.shape[0] == 1
                else coef[_state["spam_idx"]]
            )
        else:
            return None
        totals: Dict[str, float] = {}
        for j, v in zip(X.col, X.data):
            key = str(names[j])
            totals[key] = totals.get(key, 0.0) + float(v) * float(w[j])
        items = [(n, c) for n, c in totals.items() if abs(c) > 1e-9]
        items.sort(key=lambda kv: -abs(kv[1]))
        spam = [[n, round(c, 4)] for n, c in items if c > 0][:8]
        ham = [[n, round(c, 4)] for n, c in items if c < 0][:8]
        return {"spam": spam, "ham": ham}
    except Exception:
        return None


# ---------------------------------------------------------------------------
# API
# ---------------------------------------------------------------------------

app = FastAPI(
    title="DIPSPAM AI API",
    version="1.0.0",
    description="Real spam/ham classification using the original trained DIPSPAM model.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        o.strip()
        for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",")
        if o.strip()
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class PredictRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=10000)
    threshold: float = Field(default=0.5, ge=0.05, le=0.95)
    explain: bool = Field(default=True)

    @field_validator("message", mode="before")
    @classmethod
    def _strip_message(cls, v: Any) -> Any:
        if isinstance(v, str):
            return v.strip()
        return v


@app.get("/api/health")
def health() -> Dict[str, Any]:
    loaded = _state["pipeline"] is not None
    return {
        "status": "ok" if loaded else "degraded",
        "model_loaded": loaded,
        "model_file": MODEL_PATH.name,
        "model_type": "sklearn.pipeline.Pipeline",
        "model_path": str(MODEL_PATH),
        "classes": _state["classes"],
        "default_threshold": 0.5,
        "load_ms": _state["load_ms"],
        "error": _state["error"],
        "metrics": MODEL_METRICS,
    }


@app.post("/api/predict")
def predict(req: PredictRequest) -> Dict[str, Any]:
    if _state["pipeline"] is None:
        raise HTTPException(
            status_code=503,
            detail=f"Model unavailable: {_state['error'] or 'not loaded'}",
        )

    started = time.perf_counter()
    try:
        p_spam = _spam_probability(req.message)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=500, detail=f"Prediction failed ({type(exc).__name__})"
        ) from exc

    p_ham = 1.0 - p_spam
    is_spam = p_spam >= req.threshold
    label = "spam" if is_spam else "ham"
    confidence = p_spam if is_spam else p_ham
    signals = _explain(req.message) if req.explain else None
    latency_ms = round((time.perf_counter() - started) * 1000, 1)

    return {
        "prediction": "Spam" if is_spam else "Not Spam",
        "label": label,
        "confidence": round(confidence, 4),
        "probabilities": {"ham": round(p_ham, 4), "spam": round(p_spam, 4)},
        "is_spam": is_spam,
        "threshold": req.threshold,
        "latency_ms": latency_ms,
        "signals": signals,
        "model": "MultinomialNB+TF-IDF",
    }


# Static dashboard — registered LAST so /api/* routes win the match.
_public = Path(__file__).resolve().parent.parent / "public"
if _public.is_dir():
    app.mount("/", StaticFiles(directory=str(_public), html=True), name="static")

"""Safe model loading and single-transform prediction.

Design notes
------------
* The model is loaded exactly once per process (module-level singleton) —
  never per request, never from user input.
* Prediction vectorizes the message **once**: the resulting sparse matrix is
  shared by the classifier and the explainer (the previous implementation
  transformed twice when explanations were enabled).
* Any load failure is captured in ``error`` so ``/api/health`` can report it
  and ``/api/predict`` can answer 503 instead of crashing the process.
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from scipy import sparse

from dipspam import config
from dipspam.explain import Explainer

logger = logging.getLogger("dipspam.predictor")


class Predictor:
    """Holds one fitted sklearn pipeline and serves predictions from it."""

    def __init__(self, model_path: Path | None = None, eval_path: Path | None = None) -> None:
        self.model_path = Path(model_path or config.MODEL_PATH)
        self.eval_path = Path(eval_path or config.EVAL_PATH)
        self.pipeline: Any = None
        self.error: str | None = None
        self.load_ms: float | None = None
        self.classes: list[str] = []
        self.spam_idx: int = 1
        self.ham_idx: int = 0
        self.n_features: int = 0
        self.evaluation: dict[str, Any] | None = None
        self._metrics: dict[str, Any] | None = None
        self._explainer: Explainer | None = None
        self._pre: Any = None
        self._clf: Any = None
        self._sha256: str | None = None
        self._shipped_sha_mismatch: bool = False

    # ------------------------------------------------------------------ load

    @property
    def available(self) -> bool:
        return self.pipeline is not None

    @property
    def metrics(self) -> dict[str, Any]:
        """Held-out metrics for /api/health (evaluation.json, else fallback)."""
        if self._metrics is None:
            self._metrics = (
                config.metrics_from_evaluation(self.evaluation)
                if self.evaluation
                else dict(config.FALLBACK_METRICS)
            )
        return self._metrics

    @property
    def explanation_ready(self) -> bool:
        return self._explainer is not None and self._explainer.available

    def sha256(self) -> str | None:
        """SHA-256 of the model file (computed lazily, cached)."""
        if self._sha256 is None and self.model_path.is_file():
            try:
                h = hashlib.sha256()
                with self.model_path.open("rb") as fh:
                    for chunk in iter(lambda: fh.read(1 << 20), b""):
                        h.update(chunk)
                self._sha256 = h.hexdigest()
                self._shipped_sha_mismatch = (
                    self._sha256 != config.SHIPPED_MODEL_SHA256
                )
                if self._shipped_sha_mismatch:
                    logger.warning(
                        "model sha256 %s does not match the shipped artifact fingerprint",
                        self._sha256[:16],
                    )
            except OSError:
                return None
        return self._sha256

    def load(self) -> bool:
        """Load the trusted model file shipped inside this repository."""
        started = time.perf_counter()
        try:
            if not self.model_path.is_file():
                raise FileNotFoundError("model file not found")
            pipeline = joblib.load(self.model_path)
            classes = [str(c) for c in getattr(pipeline, "classes_", [])]
            if not classes:
                raise ValueError("model has no classes_ attribute")
            spam_idx = next(
                (i for i, c in enumerate(classes) if c.lower() == "spam"), len(classes) - 1
            )
            ham_idx = 1 - spam_idx if len(classes) == 2 else 0

            steps = getattr(pipeline, "steps", [])
            vectorizer = next(
                (s for _, s in steps if hasattr(s, "vocabulary_") and hasattr(s, "transform")),
                None,
            )
            classifier = next(
                (s for _, s in steps if hasattr(s, "predict_proba")), None
            )
            # Fast path only when the classifier is the final step — then
            # pipeline[:-1].transform output feeds it directly.
            last = steps[-1][1] if steps else None
            use_fast = classifier is not None and last is classifier and len(steps) >= 2
            pre = pipeline[:-1] if use_fast else None
            clf = last if use_fast else None
            if not use_fast:
                logger.warning("non-standard pipeline shape; using generic predict path")

            explainer = None
            if vectorizer is not None and classifier is not None:
                explainer = Explainer.build(vectorizer, classifier, spam_idx, ham_idx)
                if not explainer.available:
                    logger.warning("explanations unavailable for this model shape")

            n_features = 0
            if vectorizer is not None:
                n_features = int(getattr(vectorizer, "vocabulary_", {}).__len__()) or int(
                    getattr(vectorizer, "n_features_in_", 0) or 0
                )

            evaluation = None
            if self.eval_path.is_file():
                try:
                    evaluation = json.loads(self.eval_path.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    logger.warning("evaluation.json unreadable; falling back to static metrics")

            self.pipeline = pipeline
            self.error = None
            self.load_ms = round((time.perf_counter() - started) * 1000, 1)
            self.classes = classes
            self.spam_idx = spam_idx
            self.ham_idx = ham_idx
            self.n_features = n_features
            self.evaluation = evaluation
            self._metrics = None
            self._explainer = explainer
            self._pre = pre
            self._clf = clf
            self._sha256 = None
            logger.info(
                "model loaded in %.1fms (%d features, classes=%s)",
                self.load_ms,
                n_features,
                classes,
            )
            return True
        except Exception as exc:
            self.pipeline = None
            # Never expose paths or internals to callers — log them server-side.
            self.error = f"{type(exc).__name__}: {exc}"
            self.load_ms = None
            logger.error("model load failed: %s", self.error)
            return False

    # -------------------------------------------------------------- scoring

    def score(self, texts: Sequence[str], explain: bool = False) -> list[dict[str, Any]]:
        """Classify texts with ONE vectorization pass.

        Returns a list of ``{"p_spam": float, "signals": dict | None}``.
        The sparse matrix produced by the transform is shared by the
        classifier and the explainer — no second TF-IDF pass.
        """
        if self.pipeline is None:
            raise RuntimeError("model not loaded")
        items = list(texts)
        X: sparse.spmatrix | None = None
        if self._pre is not None and self._clf is not None and hasattr(self._clf, "predict_proba"):
            X = self._pre.transform(items)
            probs = np.asarray(self._clf.predict_proba(X))
        else:
            probs = np.asarray(self.pipeline.predict_proba(items))
        p_spam = probs[:, self.spam_idx]

        out: list[dict[str, Any]] = []
        for i in range(len(items)):
            signals = None
            if explain and X is not None and self._explainer is not None:
                signals = self._explainer.explain(X, row=i)
            out.append({"p_spam": float(p_spam[i]), "signals": signals})
        return out


_predictor: Predictor | None = None


def get_predictor() -> Predictor:
    """Process-wide singleton: the model is loaded at most once."""
    global _predictor
    if _predictor is None:
        _predictor = Predictor()
        _predictor.load()
    return _predictor


def reset_predictor() -> None:
    """Test hook: drop the singleton so the next get_predictor() reloads."""
    global _predictor
    _predictor = None

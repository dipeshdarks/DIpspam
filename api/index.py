"""DIPSPAM AI — FastAPI app (Vercel Python function entrypoint).

Routes (public contract):
    GET  /api/health        model status + held-out metrics (sanitized)
    GET  /api/info          model fingerprint, limits, endpoint catalog
    POST /api/predict       classify one message
    POST /api/batch-predict classify 1–32 messages in one vectorization pass
    GET  /api/metrics       real held-out evaluation artifacts (evaluation.json)

The static dashboard in ``public/`` is mounted **last** so ``/api/*`` always
wins the match. The model is loaded once at import time by
``dipspam.predictor.get_predictor()`` and never reloaded per request.
"""

from __future__ import annotations

import logging
import os
import re
import time
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from api import dependencies, schemas
from dipspam import config
from dipspam.predictor import Predictor, get_predictor

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("dipspam.api")

_PATH_RE = re.compile(r"\S*[/\\]\S+")


def _safe_error(err: str | None) -> str | None:
    """Strip anything path-like from a load error before exposing it."""
    if not err:
        return None
    return _PATH_RE.sub("<redacted>", err)[:200]


def create_app(predictor: Predictor | None = None) -> FastAPI:
    pred = predictor or get_predictor()

    app = FastAPI(
        title="DIPSPAM AI API",
        version=config.API_VERSION,
        description=(
            "Real spam/ham classification with the original trained DIPSPAM model "
            "(TF-IDF + Multinomial Naive Bayes). Probabilities are model scores, "
            "not guaranteed calibrated confidence."
        ),
    )

    # Middleware is applied last-added-first (outermost). Order chosen so that
    # CORS headers are present on every error response (413/429 included) and
    # the access log sees the final status code.
    limiter = dependencies.RateLimiter(config.RATE_LIMIT_MAX, config.RATE_LIMIT_WINDOW_MS)
    app.add_middleware(dependencies.RateLimitMiddleware, limiter=limiter)
    app.add_middleware(dependencies.BodySizeLimitMiddleware)
    if config.ALLOWED_ORIGINS:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=config.ALLOWED_ORIGINS,
            allow_methods=["GET", "POST"],
            allow_headers=["Content-Type", "X-Request-Id"],
        )
    app.add_middleware(dependencies.RequestContextMiddleware)

    @app.exception_handler(Exception)
    async def _unhandled(request, exc):
        # Logged server-side with traceback; the client only ever sees this.
        logger.exception("unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse({"detail": "Internal server error"}, status_code=500)

    # ------------------------------------------------------------------ routes

    @app.get("/api/health", response_model=schemas.HealthResponse)
    def health() -> dict[str, Any]:
        loaded = pred.available
        return {
            "status": "ok" if loaded else "degraded",
            "model_loaded": loaded,
            "model_file": pred.model_path.name,
            "model_type": "sklearn.pipeline.Pipeline",
            "classes": pred.classes,
            "default_threshold": config.DEFAULT_THRESHOLD,
            "load_ms": pred.load_ms,
            "version": config.API_VERSION,
            "error": _safe_error(pred.error),
            "metrics": pred.metrics,
        }

    @app.get("/api/info", response_model=schemas.InfoResponse)
    def info() -> dict[str, Any]:
        sha = pred.sha256() or ""
        return {
            "name": "DIPSPAM AI",
            "version": config.API_VERSION,
            "model": {
                "type": "sklearn.pipeline.Pipeline",
                "algorithm": config.ALGORITHM,
                "classes": pred.classes,
                "features": pred.n_features,
                "file": pred.model_path.name,
                "sha256": sha,
                "matches_shipped_artifact": sha == config.SHIPPED_MODEL_SHA256,
            },
            "limits": {
                "max_message_length": config.MAX_MESSAGE_LENGTH,
                "max_batch_size": config.MAX_BATCH_SIZE,
                "threshold_min": config.MIN_THRESHOLD,
                "threshold_max": config.MAX_THRESHOLD,
                "rate_limit_per_minute": config.RATE_LIMIT_MAX,
                "max_request_body_bytes": config.BODY_LIMIT_BYTES,
            },
            "endpoints": [
                {"method": "GET", "path": "/api/health", "description": "Model status and held-out metrics"},
                {"method": "GET", "path": "/api/info", "description": "Model fingerprint, limits, endpoint catalog"},
                {"method": "POST", "path": "/api/predict", "description": "Classify a single message"},
                {"method": "POST", "path": "/api/batch-predict", "description": "Classify 1–32 messages"},
                {"method": "GET", "path": "/api/metrics", "description": "Confusion matrix, ROC and PR curves"},
            ],
            "probability_note": (
                "Probabilities are raw scores from the model's predict_proba — useful for "
                "ranking and thresholding, but NOT guaranteed calibrated confidence. "
                "Spam detection always carries a risk of false positives and false negatives."
            ),
            "metrics_source": pred.metrics.get("source", ""),
        }

    @app.post("/api/predict", response_model=schemas.PredictResponse)
    def predict(req: schemas.PredictRequest) -> dict[str, Any]:
        if not pred.available:
            raise HTTPException(
                status_code=503, detail="Model unavailable — predictions are temporarily disabled."
            )

        started = time.perf_counter()
        try:
            item = pred.score([req.message], explain=req.explain)[0]
        except Exception as exc:
            logger.exception("prediction failed")
            raise HTTPException(
                status_code=500, detail=f"Prediction failed ({type(exc).__name__})"
            ) from exc

        p_spam = item["p_spam"]
        p_ham = 1.0 - p_spam
        is_spam = p_spam >= req.threshold
        confidence = p_spam if is_spam else p_ham
        latency_ms = round((time.perf_counter() - started) * 1000, 1)

        return {
            "prediction": "Spam" if is_spam else "Not Spam",
            "label": "spam" if is_spam else "ham",
            "confidence": round(confidence, 4),
            "probabilities": {"ham": round(p_ham, 4), "spam": round(p_spam, 4)},
            "is_spam": is_spam,
            "threshold": req.threshold,
            "latency_ms": latency_ms,
            "signals": item["signals"],
            "model": config.MODEL_NAME,
        }

    @app.post("/api/batch-predict", response_model=schemas.BatchPredictResponse)
    def batch_predict(req: schemas.BatchPredictRequest) -> dict[str, Any]:
        if not pred.available:
            raise HTTPException(
                status_code=503, detail="Model unavailable — predictions are temporarily disabled."
            )

        started = time.perf_counter()
        try:
            items = pred.score(req.messages, explain=req.explain)
        except Exception as exc:
            logger.exception("batch prediction failed")
            raise HTTPException(
                status_code=500, detail=f"Prediction failed ({type(exc).__name__})"
            ) from exc

        results = []
        for i, item in enumerate(items):
            p_spam = item["p_spam"]
            p_ham = 1.0 - p_spam
            is_spam = p_spam >= req.threshold
            results.append(
                {
                    "index": i,
                    "label": "spam" if is_spam else "ham",
                    "is_spam": is_spam,
                    "confidence": round(p_spam if is_spam else p_ham, 4),
                    "probabilities": {"ham": round(p_ham, 4), "spam": round(p_spam, 4)},
                    "signals": item["signals"],
                }
            )

        return {
            "count": len(results),
            "threshold": req.threshold,
            "batch_latency_ms": round((time.perf_counter() - started) * 1000, 1),
            "model": config.MODEL_NAME,
            "results": results,
        }

    @app.get("/api/metrics")
    def metrics() -> dict[str, Any]:
        """Held-out evaluation: confusion matrix + ROC/PR curves (real predictions)."""
        if pred.evaluation is None:
            raise HTTPException(status_code=503, detail="Evaluation artifacts not available")
        return pred.evaluation

    # Static dashboard — registered LAST so /api/* routes win the match.
    if config.PUBLIC_DIR.is_dir():
        app.mount("/", StaticFiles(directory=str(config.PUBLIC_DIR), html=True), name="static")

    return app


app = create_app()

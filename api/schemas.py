"""Pydantic request/response schemas for the DIPSPAM API.

Validation rules (mirrored in dipspam.config so there is one source of truth):
* ``message`` is stripped before length checks; 1..MAX_MESSAGE_LENGTH chars,
* ``threshold`` in [0.05, 0.95],
* batch ``messages``: 1..MAX_BATCH_SIZE items, each stripped and non-empty,
* unknown / wrong-typed fields are rejected with HTTP 422 by Pydantic.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field, field_validator

from dipspam import config


class PredictRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        max_length=config.MAX_MESSAGE_LENGTH,
        description="Message to classify (1–10,000 characters, whitespace stripped).",
    )
    threshold: float = Field(
        default=config.DEFAULT_THRESHOLD,
        ge=config.MIN_THRESHOLD,
        le=config.MAX_THRESHOLD,
        description="P(spam) ≥ threshold → spam verdict.",
    )
    explain: bool = Field(
        default=True,
        description="Include per-token log-odds signals in the response.",
    )

    @field_validator("message", mode="before")
    @classmethod
    def _strip_message(cls, v: Any) -> Any:
        if isinstance(v, str):
            return v.strip()
        return v


class BatchPredictRequest(BaseModel):
    messages: list[str] = Field(
        ...,
        min_length=1,
        max_length=config.MAX_BATCH_SIZE,
        description=f"1–{config.MAX_BATCH_SIZE} messages to classify.",
    )
    threshold: float = Field(
        default=config.DEFAULT_THRESHOLD,
        ge=config.MIN_THRESHOLD,
        le=config.MAX_THRESHOLD,
    )
    explain: bool = Field(
        default=False,
        description="Include per-token signals for every message (off by default in batches).",
    )

    @field_validator("messages", mode="before")
    @classmethod
    def _strip_messages(cls, v: Any) -> Any:
        if isinstance(v, list):
            return [m.strip() if isinstance(m, str) else m for m in v]
        return v

    @field_validator("messages")
    @classmethod
    def _check_messages(cls, v: Any) -> Any:
        if not isinstance(v, list):
            raise ValueError("messages must be a list of strings")
        for i, m in enumerate(v):
            if not isinstance(m, str):
                raise ValueError(f"messages[{i}] must be a string")
            if len(m) == 0:
                raise ValueError(f"messages[{i}] is empty after stripping")
            if len(m) > config.MAX_MESSAGE_LENGTH:
                raise ValueError(
                    f"messages[{i}] exceeds {config.MAX_MESSAGE_LENGTH} characters"
                )
        return v


class Probabilities(BaseModel):
    ham: float = Field(..., ge=0.0, le=1.0)
    spam: float = Field(..., ge=0.0, le=1.0)


class PredictResponse(BaseModel):
    """All numeric values come from the model's own predict_proba /
    coefficients — never hand-written constants."""

    prediction: str = Field(..., description="'Spam' or 'Not Spam'")
    label: str = Field(..., description="'spam' or 'ham'")
    confidence: float = Field(
        ...,
        description="Model probability of the predicted class (NOT a calibrated guarantee).",
    )
    probabilities: Probabilities
    is_spam: bool
    threshold: float
    latency_ms: float = Field(..., description="Server-side processing time for this request.")
    signals: dict[str, list[list[Any]]] | None = Field(
        default=None,
        description="Top token log-odds contributions {spam: [[token, score]…], ham: […]} or null.",
    )
    model: str


class BatchItem(BaseModel):
    index: int
    label: str
    is_spam: bool
    confidence: float
    probabilities: Probabilities
    signals: dict[str, list[list[Any]]] | None = None


class BatchPredictResponse(BaseModel):
    count: int
    threshold: float
    batch_latency_ms: float = Field(..., description="Server-side time for the whole batch.")
    model: str
    results: list[BatchItem]


class HealthResponse(BaseModel):
    status: str = Field(..., description="'ok' when the model is loaded, else 'degraded'.")
    model_loaded: bool
    model_file: str
    model_type: str
    classes: list[str]
    default_threshold: float
    load_ms: float | None
    version: str
    error: str | None = Field(
        default=None,
        description="Sanitized failure summary (no paths, no stack traces).",
    )
    metrics: dict[str, Any]


class ModelInfo(BaseModel):
    type: str
    algorithm: str
    classes: list[str]
    features: int
    file: str
    sha256: str
    matches_shipped_artifact: bool


class Limits(BaseModel):
    max_message_length: int
    max_batch_size: int
    threshold_min: float
    threshold_max: float
    rate_limit_per_minute: int
    max_request_body_bytes: int


class InfoResponse(BaseModel):
    name: str
    version: str
    model: ModelInfo
    limits: Limits
    endpoints: list[dict[str, str]]
    probability_note: str
    metrics_source: str

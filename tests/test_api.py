"""API contract tests — every endpoint, every validation rule, every guard."""
from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.index import _safe_error, create_app
from dipspam import config
from tests.conftest import HAM_MESSAGE, SPAM_MESSAGE

# --------------------------------------------------------------------- health


def test_health_ok(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True
    assert body["model_file"] == "dipspam_model.joblib"
    assert body["classes"] == ["ham", "spam"]
    assert body["default_threshold"] == 0.5
    assert body["version"] == config.API_VERSION
    assert body["error"] is None
    assert body["load_ms"] > 0
    # Security: no filesystem paths may leak from health.
    assert "model_path" not in body
    assert "path" not in body
    assert "/var" not in r.text and "C:" not in r.text


def test_health_metrics_match_shipped_evaluation(client):
    metrics = client.get("/api/health").json()["metrics"]
    assert metrics["test_accuracy"] == 0.9679
    assert metrics["test_rows"] == 53668
    assert metrics["dataset_rows"] == 268340
    assert metrics["spam_f1"] == 0.9422
    assert "source" in metrics


# ---------------------------------------------------------------------- info


def test_info_model_fingerprint(client):
    body = client.get("/api/info").json()
    model = body["model"]
    assert model["sha256"] == config.SHIPPED_MODEL_SHA256
    assert model["matches_shipped_artifact"] is True
    assert model["features"] == 394768
    assert model["classes"] == ["ham", "spam"]
    # The filename only — never a path.
    assert model["file"] == "dipspam_model.joblib"
    assert "/" not in model["file"] and "\\" not in model["file"]


def test_info_limits_and_note(client):
    body = client.get("/api/info").json()
    limits = body["limits"]
    assert limits["max_message_length"] == 10000
    assert limits["max_batch_size"] == 32
    assert limits["threshold_min"] == 0.05
    assert limits["threshold_max"] == 0.95
    assert limits["rate_limit_per_minute"] == 60
    assert "NOT guaranteed calibrated confidence" in body["probability_note"]
    paths = {e["path"] for e in body["endpoints"]}
    assert paths == {
        "/api/health", "/api/info", "/api/predict",
        "/api/batch-predict", "/api/metrics",
    }


# -------------------------------------------------------------------- predict


def test_predict_spam(client):
    r = client.post("/api/predict", json={"message": SPAM_MESSAGE})
    assert r.status_code == 200
    b = r.json()
    assert b["is_spam"] is True
    assert b["label"] == "spam"
    assert b["prediction"] == "Spam"
    assert b["probabilities"]["spam"] > 0.9
    assert b["confidence"] == pytest.approx(max(b["probabilities"].values()), abs=1e-6)
    assert b["probabilities"]["ham"] + b["probabilities"]["spam"] == pytest.approx(1.0, abs=1e-6)
    assert b["threshold"] == 0.5
    assert 0 < b["latency_ms"] < 500
    assert b["model"] == "MultinomialNB+TF-IDF"
    assert isinstance(b["signals"]["spam"], list) and b["signals"]["spam"]
    assert isinstance(b["signals"]["ham"], list)


def test_predict_ham(client):
    r = client.post("/api/predict", json={"message": HAM_MESSAGE})
    assert r.status_code == 200
    b = r.json()
    assert b["is_spam"] is False
    assert b["label"] == "ham"
    assert b["probabilities"]["spam"] < 0.5


def test_predict_explain_false(client):
    r = client.post("/api/predict", json={"message": SPAM_MESSAGE, "explain": False})
    assert r.status_code == 200
    assert r.json()["signals"] is None


def test_predict_threshold_applied(client):
    """The API must compare p_spam against the REQUESTED threshold."""
    first = client.post("/api/predict", json={"message": HAM_MESSAGE}).json()
    p_spam = first["probabilities"]["spam"]
    # Request a threshold that must flip the ham verdict iff p_spam >= it.
    thr = 0.05
    second = client.post(
        "/api/predict", json={"message": HAM_MESSAGE, "threshold": thr}
    ).json()
    assert second["is_spam"] is (p_spam >= thr)
    assert second["threshold"] == thr


@pytest.mark.parametrize(
    "payload",
    [
        {"message": ""},                          # empty
        {"message": "x" * 10001},                 # too long
        {"message": 12345},                       # non-string
        {"message": "hi", "threshold": 1.5},      # above max
        {"message": "hi", "threshold": 0.01},     # below min
        {"message": "hi", "explain": 2},          # non-bool (0/1 would coerce)
        {},                                       # missing field
    ],
)
def test_predict_validation_422(client, payload):
    r = client.post("/api/predict", json=payload)
    assert r.status_code == 422
    assert "detail" in r.json()


def test_predict_malformed_json(client):
    r = client.post(
        "/api/predict", content=b"{not json",
        headers={"content-type": "application/json"},
    )
    assert r.status_code == 422


# ------------------------------------------------------------ batch-predict


def test_batch_predict_mixed(client):
    msgs = [SPAM_MESSAGE if i % 2 == 0 else HAM_MESSAGE for i in range(16)]
    r = client.post("/api/batch-predict", json={"messages": msgs, "explain": True})
    assert r.status_code == 200
    b = r.json()
    assert b["count"] == 16
    assert b["threshold"] == 0.5
    assert b["model"] == "MultinomialNB+TF-IDF"
    assert 0 < b["batch_latency_ms"] < 2000
    assert [item["index"] for item in b["results"]] == list(range(16))
    assert b["results"][0]["is_spam"] is True
    assert b["results"][1]["is_spam"] is False
    assert b["results"][0]["signals"] is not None


def test_batch_predict_bounds(client):
    assert client.post("/api/batch-predict", json={"messages": []}).status_code == 422
    assert client.post(
        "/api/batch-predict", json={"messages": ["m"] * 33}
    ).status_code == 422
    assert client.post(
        "/api/batch-predict", json={"messages": "not-a-list"}
    ).status_code == 422
    assert client.post(
        "/api/batch-predict", json={"messages": ["x" * 10001]}
    ).status_code == 422


# ------------------------------------------------------------------- metrics


def test_metrics_artifacts(client):
    r = client.get("/api/metrics")
    assert r.status_code == 200
    b = r.json()
    cm = b["confusion_matrix"]
    assert sum(cm.values()) == 53668
    assert cm == {"tn": 37923, "fp": 978, "fn": 743, "tp": 14024}
    assert b["overall"]["accuracy"] == 0.9679
    assert b["overall"]["roc_auc"] == 0.9926
    assert b["overall"]["pr_auc"] == 0.9815
    assert len(b["roc_curve"]["points"]) > 10
    assert len(b["pr_curve"]["points"]) > 10
    assert b["threshold"] == 0.5


# ------------------------------------------------------- guards & middleware


def test_rate_limit_429(monkeypatch, predictor):
    monkeypatch.setattr(config, "RATE_LIMIT_MAX", 2)
    monkeypatch.setattr(config, "RATE_LIMIT_WINDOW_MS", 60_000)
    with TestClient(create_app(predictor)) as c:
        assert c.post("/api/predict", json={"message": "a"}).status_code == 200
        assert c.post("/api/predict", json={"message": "b"}).status_code == 200
        limited = c.post("/api/predict", json={"message": "c"})
        assert limited.status_code == 429
        assert "Retry-After" in limited.headers
        assert "Rate limit exceeded" in limited.json()["detail"]
        # Reads are not rate-limited.
        assert c.get("/api/health").status_code == 200


def test_body_size_limit_413(client):
    r = client.post(
        "/api/predict",
        json={"message": "x" * (config.BODY_LIMIT_BYTES + 1000)},
    )
    assert r.status_code == 413
    assert "exceeds" in r.json()["detail"]


def test_request_id_header(client):
    r = client.get("/api/health")
    assert "X-Request-Id" in r.headers
    r2 = client.get("/api/health", headers={"X-Request-Id": "abc123"})
    assert r2.headers["X-Request-Id"] == "abc123"


def test_cors_off_by_default(client):
    r = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in r.headers


def test_cors_enabled_when_configured(monkeypatch, predictor):
    monkeypatch.setattr(config, "ALLOWED_ORIGINS", ["https://app.example"])
    with TestClient(create_app(predictor)) as c:
        r = c.get("/api/health", headers={"Origin": "https://app.example"})
        assert r.headers.get("access-control-allow-origin") == "https://app.example"
        r2 = c.get("/api/health", headers={"Origin": "https://other.example"})
        assert "access-control-allow-origin" not in r2.headers


def test_unavailable_model_503_and_degraded_health(predictor):
    broken = Predictor_with_missing_model()
    with TestClient(create_app(broken)) as c:
        health = c.get("/api/health").json()
        assert health["status"] == "degraded"
        assert health["model_loaded"] is False
        assert "FileNotFoundError" in health["error"]
        assert c.post("/api/predict", json={"message": "hi"}).status_code == 503
        assert c.post(
            "/api/batch-predict", json={"messages": ["hi"]}
        ).status_code == 503


def test_metrics_503_without_artifact(predictor):
    from dipspam.predictor import Predictor

    p = Predictor(eval_path=Path("does/not/exist.json"))
    assert p.load() is True
    with TestClient(create_app(p)) as c:
        assert c.get("/api/metrics").status_code == 503


def test_unknown_route_404(client):
    r = client.get("/api/nope")
    assert r.status_code == 404
    assert r.json() == {"detail": "Not Found"}


def test_safe_error_redacts_paths():
    assert _safe_error(None) is None
    assert _safe_error("FileNotFoundError: /var/task/model/x.joblib") == (
        "FileNotFoundError: <redacted>"
    )
    assert "C:\\Users" not in (_safe_error("boom C:\\Users\\a\\b") or "")
    assert _safe_error("plain message") == "plain message"


def Predictor_with_missing_model():
    from dipspam.predictor import Predictor

    p = Predictor(model_path=Path("no/such/model.joblib"))
    assert p.load() is False
    return p

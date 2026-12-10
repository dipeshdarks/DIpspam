"""Model behavior: scoring, fingerprint, singleton, batch semantics."""
from __future__ import annotations

import pytest

from dipspam import config
from dipspam.predictor import get_predictor, reset_predictor
from tests.conftest import HAM_MESSAGE, SPAM_MESSAGE


def test_singleton_identity():
    assert get_predictor() is get_predictor()


def test_load_metadata(predictor):
    assert predictor.available is True
    assert predictor.error is None
    assert predictor.classes == ["ham", "spam"]
    assert predictor.n_features == 394768
    assert predictor.load_ms and predictor.load_ms > 0
    assert predictor.spam_idx == 1 and predictor.ham_idx == 0
    assert predictor.explanation_ready is True


def test_sha256_matches_shipped_artifact(predictor):
    assert predictor.sha256() == config.SHIPPED_MODEL_SHA256


def test_score_spam_high_probability(predictor):
    [item] = predictor.score([SPAM_MESSAGE])
    assert item["p_spam"] > 0.9
    assert item["signals"] is None  # explain defaults to False


def test_score_ham_low_probability(predictor):
    [item] = predictor.score([HAM_MESSAGE])
    assert item["p_spam"] < 0.5


def test_score_batch(predictor):
    items = predictor.score([SPAM_MESSAGE, HAM_MESSAGE, SPAM_MESSAGE])
    assert len(items) == 3
    assert items[0]["p_spam"] > 0.5
    assert items[1]["p_spam"] < 0.5
    assert all("signals" in it for it in items)


def test_score_explain_structure(predictor):
    [item] = predictor.score([SPAM_MESSAGE], explain=True)
    sig = item["signals"]
    assert sig is not None
    assert set(sig) == {"spam", "ham"}
    # spam list = positive contributions, ham list = negative, both sorted
    # by absolute contribution (see dipspam.explain).
    assert all(val > 0 for _, val in sig["spam"])
    assert all(val < 0 for _, val in sig["ham"])
    assert all(sig["spam"][i][1] >= sig["spam"][i + 1][1] for i in range(len(sig["spam"]) - 1))
    assert all(sig["ham"][i][1] <= sig["ham"][i + 1][1] for i in range(len(sig["ham"]) - 1))
    assert all(isinstance(tok, str) and tok for tok, _ in sig["spam"] + sig["ham"])


def test_reset_predictor_reloads(tmp_path):
    """reset_predictor must actually drop the singleton (test hook)."""
    first = get_predictor()
    reset_predictor()
    second = get_predictor()
    assert second is not first
    assert second.available is True
    # Restore canonical singleton for any later tests.
    reset_predictor()
    assert get_predictor().available is True


def test_unavailable_predictor_raises():
    from pathlib import Path

    from dipspam.predictor import Predictor

    p = Predictor(model_path=Path("missing.joblib"))
    assert p.load() is False
    with pytest.raises(RuntimeError, match="not loaded"):
        p.score(["hi"])

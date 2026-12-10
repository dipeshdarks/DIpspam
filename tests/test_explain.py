"""Explanation math: feature names, NB log-odds weights, per-row contributions."""
from __future__ import annotations

import numpy as np

from dipspam.explain import Explainer, build_feature_names, build_weights


def _parts(predictor):
    vec = predictor.pipeline.named_steps["tfidf"]
    clf = predictor.pipeline.named_steps["classifier"]
    return vec, clf


def test_build_feature_names_matches_sklearn(predictor):
    vec, _ = _parts(predictor)
    fast = build_feature_names(vec)
    assert fast is not None
    assert len(fast) == 394768
    # The fast reverse-vocab path must agree with sklearn's own ordering.
    authoritative = [str(n) for n in vec.get_feature_names_out()]
    assert fast == authoritative


def test_build_weights_matches_naive_bayes_log_odds(predictor):
    _, clf = _parts(predictor)
    w = build_weights(clf, spam_idx=1, ham_idx=0)
    assert w is not None
    assert w.shape == (394768,)
    assert np.isfinite(w).all()
    # Manual reference: log P(token|spam) - log P(token|ham).
    expected = clf.feature_log_prob_[1] - clf.feature_log_prob_[0]
    assert np.allclose(w, expected, atol=1e-9)


def test_explain_row_contributions_are_exact(predictor):
    """signal = tfidf_value * weight for every non-zero term — verified."""
    vec, clf = _parts(predictor)
    msg = "prize free winner claim now"
    X = vec.transform([msg])
    names = build_feature_names(vec)
    weights = build_weights(clf, spam_idx=1, ham_idx=0)

    explainer = Explainer.build(vec, clf, spam_idx=1, ham_idx=0)
    assert explainer.available
    signals = explainer.explain(X, row=0)
    assert signals is not None

    coo = X.tocoo()
    manual = {
        names[int(j)]: float(v) * float(weights[int(j)])
        for j, v in zip(coo.col, coo.data)
    }
    for token, value in signals["spam"] + signals["ham"]:
        assert token in manual
        assert value == round(manual[token], 4)

    # Every reported spam signal is genuinely pro-spam, ham anti-spam.
    assert all(v > 0 for _, v in signals["spam"])
    assert all(v < 0 for _, v in signals["ham"])


def test_explain_unavailable_model_returns_none(predictor):
    vec, _clf = _parts(predictor)
    broken = Explainer(names=None, weights=None, spam_idx=1, ham_idx=0)
    assert broken.available is False
    assert broken.explain(vec.transform(["hi"]), row=0) is None

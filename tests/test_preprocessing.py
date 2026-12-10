"""Dataset cleaning rules and dataset resolution (incl. proxy labelling)."""
from __future__ import annotations

import pandas as pd
import pytest

from dipspam.preprocessing import (
    PROXY_DATASET_NAME,
    clean_dataset,
    load_dataset,
    resolve_dataset,
)


def _frame(rows):
    return pd.DataFrame(rows, columns=["message", "label"])


def test_clean_maps_label_aliases():
    df = clean_dataset(_frame([
        ("a", "1"), ("b", "0"), ("c", "malicious"),
        ("d", "benign"), ("e", "not spam"), ("f", "Spam"), ("g", "HAM"),
    ]))
    assert df["label"].tolist() == ["spam", "ham", "spam", "ham", "ham", "spam", "ham"]


def test_clean_drops_empty_and_invalid():
    df = clean_dataset(_frame([
        ("ok", "spam"), ("", "spam"), ("   ", "ham"),
        ("msg", "promo"), ("msg2", ""), ("ok", "spam"),   # invalid + exact dup
        ("hi", "ham"),                                     # valid ham survivor
    ]))
    assert df["message"].tolist() == ["ok", "hi"]
    assert df["label"].tolist() == ["spam", "ham"]


def test_clean_drops_duplicates():
    df = clean_dataset(_frame([("same", "spam"), ("same", "spam"), ("same", "ham")]))
    assert len(df) == 2  # identical (message,label) deduped; cross-label kept


def test_clean_requires_both_classes():
    with pytest.raises(ValueError, match="both 'spam' and 'ham'"):
        clean_dataset(_frame([("a", "spam"), ("b", "spam")]))


def test_clean_requires_columns():
    with pytest.raises(ValueError, match="missing required columns"):
        clean_dataset(pd.DataFrame({"text": ["a"], "label": ["spam"]}))


def test_clean_requires_non_empty():
    with pytest.raises(ValueError, match="no valid rows"):
        clean_dataset(_frame([("", "spam")]))


def test_clean_does_not_mutate_input():
    raw = _frame([("a", "1"), ("b", "0")])
    clean_dataset(raw)
    assert raw["label"].tolist() == ["1", "0"]


def test_load_dataset_missing_file(tmp_path):
    with pytest.raises(FileNotFoundError):
        load_dataset(tmp_path / "nope.csv")


def test_load_dataset_roundtrip(tmp_path):
    csv = tmp_path / "d.csv"
    _frame([("hello", "spam"), ("hi", "ham")]).to_csv(csv, index=False)
    df = load_dataset(csv)
    assert len(df) == 2


def test_resolve_dataset_explicit_proxy_name(tmp_path):
    csv = tmp_path / "some_other.csv"
    _frame([("hello", "spam"), ("hi", "ham")]).to_csv(csv, index=False)
    df, name, is_proxy = resolve_dataset(csv)
    assert len(df) == 2
    assert name == "some_other.csv"
    assert is_proxy is True  # provenance unknown → treated as proxy


def test_resolve_dataset_explicit_real_name(tmp_path):
    csv = tmp_path / "dataset_v3_for_deberta.csv"
    _frame([("hello", "spam"), ("hi", "ham")]).to_csv(csv, index=False)
    _, name, is_proxy = resolve_dataset(csv)
    assert is_proxy is False
    assert "dataset_v3_for_deberta.csv" in name


def test_resolve_dataset_auto_local_or_proxy():
    """Auto-resolution must always return a usable frame with both classes."""
    df, name, is_proxy = resolve_dataset()
    assert len(df) > 100
    assert set(df["label"].unique()) == {"spam", "ham"}
    if is_proxy:
        assert name == PROXY_DATASET_NAME
    else:
        assert "dataset_v3" in name

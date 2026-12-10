"""Dataset cleaning shared by train / evaluate / compare scripts.

Single source of truth for the cleaning rules that were previously
duplicated across notebook cells 2, 4 and 8 (and again in
scripts/evaluate.py). The rules reproduce the notebook exactly:

1. keep only ``message`` and ``label`` columns,
2. fill NA, cast to str, strip,
3. lowercase labels, map aliases (1/malicious → spam, 0/benign → ham),
4. drop empty messages and labels outside {spam, ham},
5. drop duplicate (message, label) rows,
6. require both classes to be present.
"""

from __future__ import annotations

import io
import zipfile
from pathlib import Path
from urllib.request import urlopen

import pandas as pd

from dipspam.config import ROOT

REQUIRED_COLUMNS: set[str] = {"message", "label"}
LABEL_ALIASES = {
    "1": "spam",
    "0": "ham",
    "malicious": "spam",
    "benign": "ham",
    "not spam": "ham",
}
VALID_LABELS = ("spam", "ham")

# Public proxy dataset (UCI ML Repository). Used ONLY when the real training
# CSV is unavailable — every result produced from it must be labelled PROXY.
UCI_SMS_URL = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"
UCI_ZIP_MEMBER = "SMSSpamCollection"
REAL_DATASET_NAME = "dataset_v3_for_deberta.csv (original training data)"
PROXY_DATASET_NAME = "UCI SMS Spam Collection (PROXY — NOT the original training data)"
CACHE_DIR = ROOT / ".cache"


def clean_dataset(df: pd.DataFrame) -> pd.DataFrame:
    """Validate and clean a raw (message, label) frame. Never mutates input."""
    missing = REQUIRED_COLUMNS - set(df.columns)
    if missing:
        raise ValueError(f"dataset is missing required columns: {sorted(missing)}")

    out = df[["message", "label"]].copy()
    out["message"] = out["message"].fillna("").astype(str).str.strip()
    out["label"] = (
        out["label"].fillna("").astype(str).str.strip().str.lower().replace(LABEL_ALIASES)
    )
    out = out[(out["message"] != "") & (out["label"].isin(VALID_LABELS))]
    out = out.drop_duplicates(subset=["message", "label"]).reset_index(drop=True)

    if out.empty:
        raise ValueError("dataset has no valid rows after cleaning")
    if out["label"].nunique() != 2:
        raise ValueError("dataset must contain both 'spam' and 'ham' labels")
    return out


def load_dataset(path: str | Path) -> pd.DataFrame:
    """Read a CSV and run :func:`clean_dataset`."""
    csv = Path(path)
    if not csv.is_file():
        raise FileNotFoundError(f"dataset not found: {csv.name}")
    return clean_dataset(pd.read_csv(csv))


def _find_real_csv() -> Path | None:
    for cand in (
        ROOT / "dataset_v3_for_deberta.csv",
        ROOT.parent / "dataset_v3_for_deberta.csv",
    ):
        if cand.is_file():
            return cand
    return None


def _load_uci_proxy() -> pd.DataFrame:
    """Download (once) and parse the UCI SMS Spam Collection into a frame."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = CACHE_DIR / "sms_spam_collection.zip"
    if not zip_path.is_file():
        print(f"downloading proxy dataset -> {zip_path.relative_to(ROOT)}")
        with urlopen(UCI_SMS_URL, timeout=60) as resp:
            zip_path.write_bytes(resp.read())
    with zipfile.ZipFile(zip_path) as zf:
        raw = zf.read(UCI_ZIP_MEMBER)
    return pd.read_csv(
        io.BytesIO(raw), sep="\t", header=None, names=["label", "message"],
        encoding="latin-1",
    )


def resolve_dataset(
    csv: str | Path | None = None,
) -> tuple[pd.DataFrame, str, bool]:
    """Return ``(cleaned_frame, dataset_name, is_proxy)``.

    Resolution order:
    1. explicit ``csv`` argument,
    2. the original training CSV beside the repo (or its parent),
    3. the UCI SMS Spam Collection proxy (downloaded once into ``.cache/``).
    """
    if csv is not None:
        frame = load_dataset(csv)
        name = Path(csv).name
        is_proxy = name != Path(REAL_DATASET_NAME.split(" ")[0]).name
        return frame, name, is_proxy

    real = _find_real_csv()
    if real is not None:
        return load_dataset(real), REAL_DATASET_NAME, False

    frame = clean_dataset(_load_uci_proxy())
    return frame, PROXY_DATASET_NAME, True

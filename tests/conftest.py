"""Shared fixtures: one loaded model, one TestClient for the whole session."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient

from api.index import create_app
from dipspam.predictor import get_predictor

SPAM_MESSAGE = (
    "WINNER!! You have been selected to receive a 900 pound prize reward. "
    "Call 09061701461 now. Claim code KL341. Valid 12 hours only."
)
HAM_MESSAGE = (
    "Hey, are we still on for dinner tonight? I'll be about 20 minutes late, "
    "start without me."
)


@pytest.fixture(scope="session")
def predictor():
    pred = get_predictor()
    if not pred.available:
        pred.load()
    assert pred.available, f"model failed to load: {pred.error}"
    return pred


@pytest.fixture(scope="session")
def client(predictor):
    with TestClient(create_app(predictor)) as c:
        yield c

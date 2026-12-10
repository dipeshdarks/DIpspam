"""Measure real inference performance of the shipped model (no estimates).

Timings are taken in-process around dipspam.predictor:
  * cold load     — joblib.load wall time of a fresh Predictor
  * warm predict  — score() with/without explain, single messages
  * batch         — score() over batches of 16 and 32

Usage:
    python scripts/benchmark.py
    python scripts/benchmark.py --runs 50 --out benchmarks/inference_benchmark.json
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from dipspam.config import MODEL_PATH, SHIPPED_MODEL_SHA256
from dipspam.predictor import Predictor, reset_predictor

SPAM_MSG = (
    "WINNER!! You have been selected to receive a 900 pound prize reward. "
    "Call 09061701461 now. Claim code KL341. Valid 12 hours only."
)
HAM_MSG = (
    "Hey, are we still on for dinner tonight? I'll be about 20 minutes late, "
    "start without me."
)


def pct(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, round(q * (len(ordered) - 1))))
    return ordered[idx]


def summarize(values: list[float]) -> dict:
    return {
        "mean_ms": round(statistics.fmean(values), 3),
        "median_ms": round(statistics.median(values), 3),
        "p95_ms": round(pct(values, 0.95), 3),
        "min_ms": round(min(values), 3),
        "max_ms": round(max(values), 3),
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--runs", type=int, default=30, help="timed iterations per case")
    ap.add_argument("--out", default=str(ROOT / "benchmarks" / "inference_benchmark.json"))
    args = ap.parse_args()

    if not MODEL_PATH.is_file():
        raise SystemExit(f"model not found: {MODEL_PATH}")

    print(f"model: {MODEL_PATH.name} ({MODEL_PATH.stat().st_size / 1e6:.1f} MB)")

    reset_predictor()
    t0 = time.perf_counter()
    predictor = Predictor()
    ok = predictor.load()
    cold_ms = (time.perf_counter() - t0) * 1000
    if not ok:
        raise SystemExit(f"model failed to load: {predictor.load_error}")
    print(f"cold load: {cold_ms:.1f} ms")

    cases = {
        "single_no_explain": (SPAM_MSG, False),
        "single_explain": (SPAM_MSG, True),
        "single_ham_explain": (HAM_MSG, True),
    }
    results = {}
    for name, (msg, explain) in cases.items():
        # warm-up
        predictor.score([msg], explain=explain)
        times = []
        for _ in range(args.runs):
            t = time.perf_counter()
            predictor.score([msg], explain=explain)
            times.append((time.perf_counter() - t) * 1000)
        results[name] = summarize(times)
        print(f"{name:22s} {results[name]}")

    for batch in (16, 32):
        msgs = [SPAM_MSG if i % 2 == 0 else HAM_MSG for i in range(batch)]
        predictor.score(msgs, explain=False)
        times = []
        for _ in range(max(5, args.runs // 3)):
            t = time.perf_counter()
            predictor.score(msgs, explain=False)
            times.append((time.perf_counter() - t) * 1000)
        results[f"batch_{batch}"] = summarize(times)
        results[f"batch_{batch}"]["batch_size"] = batch
        print(f"batch_{batch:<17d} {results[f'batch_{batch}']}")

    payload = {
        "generated_at": __import__("pandas").Timestamp.utcnow().isoformat(),
        "model": {
            "file": MODEL_PATH.name,
            "bytes": MODEL_PATH.stat().st_size,
            "matches_shipped_sha256": predictor.sha256() == SHIPPED_MODEL_SHA256,
        },
        "runs_per_case": args.runs,
        "cold_load_ms": round(cold_ms, 1),
        "cases": results,
        "environment": {
            "python": sys.version.split()[0],
            "platform": sys.platform,
        },
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

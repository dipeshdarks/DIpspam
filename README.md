# DIPSPAM AI

Real-time spam & ham message classification — a **production-oriented machine-learning
application**: a scikit-learn TF-IDF + Multinomial Naive Bayes model (trained on
268,340 messages) served by a FastAPI backend with a static, dependency-free dashboard.

**Live:** <https://dipspam.vercel.app> · **Model card:** [MODEL_CARD.md](MODEL_CARD.md)
· **Source:** [github.com/dipeshdarks/DIpspam](https://github.com/dipeshdarks/DIpspam)

> Originally migrated from [Hugging Face Spaces `dipdarks/dipspam`](https://huggingface.co/spaces/dipdarks/dipspam).
> The shipped artifact `model/dipspam_model.joblib` was **not retrained or modified** —
> its SHA-256 (`9e0b2bfe…d92fc`) is verified at runtime against the constant in
> `dipspam/config.py` and reported by `GET /api/info`.

---

## Highlights

- **Single-service architecture** — one Vercel Python function (`api/index.py`) serves
  the JSON API *and* the static dashboard; no serverless split, no CORS needed by default.
- **Measured performance** — one TF-IDF transform per request shared by classifier and
  explainer; explanations went from **361.7 ms → 4.7 ms** (measured, in-process).
- **Safe by default** — no paths in responses, no stack traces, no request-body logging,
  rate limiting (60/min), 600 KB body cap, security headers, CSP without `unsafe-eval`.
- **Honest metrics** — every number is the real held-out result from the notebook's
  exact split; training/eval scripts refuse to overwrite shipped artifacts silently.
- **Tested** — 63 pytest cases (API contract, model fingerprint, explanation math,
  static-site consistency) + `ruff` lint, run in CI on every push.

---

## Repository layout

```
api/
  index.py            # FastAPI app + Vercel entrypoint (app = create_app())
  schemas.py          # request/response validation (Pydantic)
  dependencies.py     # access log, body-size guard, rate limiter
dipspam/              # importable package (no HTTP concerns)
  predictor.py        # safe model loading, singleton, single-transform scoring
  explain.py          # cached feature names + NB log-odds weights, Explainer
  preprocessing.py    # dataset cleaning + dataset resolution (real CSV → UCI proxy)
  config.py           # paths, limits, env settings, fallback metrics
model/
  dipspam_model.joblib  # shipped artifact (22.8 MB, unchanged from HF Space)
  evaluation.json       # held-out evaluation artifacts (confusion matrix, ROC, PR)
public/               # static dashboard (vanilla JS, no build step)
  index.html · analysis.html · ml.html · history.html · model.html · docs.html
  js/ (app, classifier, analysis, ml, history, dashboard-stats)
scripts/
  train.py evaluate.py compare_models.py benchmark.py
  generate_og_image.py check_frontend.py
tests/                # pytest suite
Dipspam.ipynb         # training notebook (cleaned: no duplicate cells)
vercel.json           # function config + security headers
```

---

## The model

A single scikit-learn `Pipeline` built in `Dipspam.ipynb`:

| Step | Configuration |
|---|---|
| `tfidf` | `TfidfVectorizer(lowercase, strip_accents="unicode", ngram_range=(1,2), min_df=2, max_df=0.98)` → **394,768 features** |
| `classifier` | `MultinomialNB()` → classes `['ham', 'spam']` |

Prediction: `predict_proba` → `p_spam`; verdict = `p_spam >= threshold` (default 0.5,
adjustable 0.05–0.95). **Probabilities are model scores, not calibrated confidence.**

### Held-out test metrics

Training-time numbers from the notebook's exact split (stratified 80/20,
`random_state=42`) — *not* live production accuracy:

| Metric | Value |
|---|---|
| Accuracy | **96.79 %** (53,668 test messages) |
| Spam precision / recall / F1 | 0.9348 / 0.9497 / 0.9422 |
| Ham precision / recall / F1 | 0.9808 / 0.9749 / 0.9778 |
| Confusion matrix @0.5 | TN 37,923 · FP 978 · FN 743 · TP 14,024 |
| ROC AUC / PR AUC | 0.9926 / 0.9815 |
| Dataset | 268,340 rows (194,504 ham / 73,836 spam) → 214,672 train / 53,668 test |

Curves and per-class detail are served live at `GET /api/metrics` and visualized on
`/ml.html`. See [MODEL_CARD.md](MODEL_CARD.md) for limitations.

---

## Quickstart

```bash
# install (Python 3.10)
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt

# run the API + dashboard
uvicorn api.index:app --reload
# → http://127.0.0.1:8000

# lint + tests
ruff check api dipspam scripts tests
pytest
```

> On Windows: `.venv\Scripts\activate`, and invoke tools as
> `.venv\Scripts\python.exe -m pytest`.

---

## API

Full reference with `curl` examples: **<https://dipspam.vercel.app/docs.html>**

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | model status + held-out metrics (sanitized) |
| GET | `/api/info` | SHA-256 fingerprint, limits, endpoint catalog |
| POST | `/api/predict` | classify one message (`message`, `threshold`, `explain`) |
| POST | `/api/batch-predict` | classify 1–32 messages in one vectorization pass |
| GET | `/api/metrics` | confusion matrix + ROC/PR curves (evaluation.json) |

```bash
curl -X POST https://dipspam.vercel.app/api/predict \
  -H "Content-Type: application/json" \
  -d '{"message": "Congratulations! You won a free prize."}'
```

**Errors:** `422` validation · `413` body > 600 KB · `429` rate limit (60/min per
client, `Retry-After` header) · `503` model unavailable · `500` shaped, never a trace.

---

## Measured performance

From `python scripts/benchmark.py` on the shipped artifact (Windows, Python 3.10,
scikit-learn 1.6.1) — real timings, not estimates:

| Case | Mean | Median | p95 |
|---|---|---|---|
| Cold model load | 3,251 ms (one-time per instance) | — | — |
| Single predict, no explain | 9.0 ms | 7.7 ms | 22.1 ms |
| Single predict + explain | 10.1 ms | 10.8 ms | 13.5 ms |
| Batch of 16 | 11.3 ms | 10.8 ms | 14.2 ms |
| Batch of 32 | 13.0 ms | 12.8 ms | 16.5 ms |

Explanations previously cost **361.7 ms/request** (`get_feature_names_out()` ran per
request); they are now precomputed once per process (**4.7 ms** end-to-end direct call).
Numbers live in `benchmarks/*.json` (git-ignored, regenerate any time).

---

## Training & evaluation

```bash
python scripts/train.py            # trains a CANDIDATE — never overwrites the shipped model
python scripts/evaluate.py         # held-out metrics + evaluation.json (real dataset only)
python scripts/compare_models.py   # 6 variants on one split → benchmarks/model_comparison.json
python scripts/benchmark.py        # inference timings → benchmarks/inference_benchmark.json
```

**Dataset policy:** scripts auto-resolve `dataset_v3_for_deberta.csv` (beside the repo;
git-ignored, never shipped). If it is missing, they fall back to the **UCI SMS Spam
Collection proxy** and stamp every result `PROXY` — proxy numbers are *not* comparable
to the shipped model's metrics, and `evaluate.py` refuses to overwrite
`model/evaluation.json` with proxy output.

Measured finding (real dataset, same split): `MultinomialNB(alpha=0.5)` scores
**0.9700** vs the baseline's 0.9679 (+0.0021). The shipped model was **kept** —
swapping artifacts would invalidate every published metric for a marginal gain;
`model/dipspam_model.candidate.joblib` is available if you want to pursue it.

---

## Frontend

Static pages (no framework, no build step, served by the same function):

| Page | Contents |
|---|---|
| `/` | live classifier: threshold slider, signals, heatmap, session stats |
| `/analysis.html` | dataset analysis (class balance, message stats) |
| `/ml.html` | confusion matrix, ROC & precision-recall curves |
| `/history.html` | local classification history (localStorage only) |
| `/model.html` | pipeline architecture, training data, **limitations** |
| `/docs.html` | HTTP API reference with curl examples |

Client-side behavior: the classify button stays **disabled until `/api/health`
confirms the model is loaded**, and never re-enables while it is unavailable.

---

## Security & privacy

- **Messages are never logged or stored server-side** — the access log records
  method/path/status/latency only.
- History lives entirely in the browser's localStorage.
- Rate limiting is per-instance (best effort on serverless) — it slows abuse,
  it is not a billing-grade quota.
- CORS is **off** by default (same-origin dashboard); set `ALLOWED_ORIGINS` to opt in.
- Security headers (CSP, X-Frame-Options, Referrer-Policy, nosniff) are set in
  `vercel.json`; CSP allows inline styles only — no `unsafe-eval`.
- Response payloads never contain filesystem paths (`_safe_error()` redacts them).

---

## Deployment (Vercel)

`vercel.json` points at the single Python function `api/index.py`
(`maxDuration: 30`) and serves `public/` as static files. Deployment is
manual/on-demand — this repository's CI runs lint + tests, not deploys.

---

## Tests & CI

```bash
pytest          # 63 tests: API contract, guards, model SHA, explain math, static site
ruff check api dipspam scripts tests
```

`.github/workflows/tests.yml` runs both on every push/PR (Python 3.10, Ubuntu).
The test suite never needs the training CSV (synthetic frames only).

---

## License

See the repository for license information.

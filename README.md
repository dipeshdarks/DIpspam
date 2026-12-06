# DIPSPAM AI

Real-time spam & abuse message classification — a **real machine-learning application**
(TF-IDF + Multinomial Naive Bayes, trained on 268,340 messages) with a FastAPI backend
and a premium dashboard, deployable to **Vercel**.

> Migrated from [Hugging Face Spaces `dipdarks/dipspam`](https://huggingface.co/spaces/dipdarks/dipspam).
> The trained model was **not retrained or modified** — the exact `dipspam_model.joblib`
> from the Space is served as-is.

---

## What's inside

```
├── api/
│   └── index.py            # FastAPI app (Vercel Python entrypoint): /api/health, /api/predict
├── public/
│   ├── index.html          # dashboard
│   ├── style.css           # dark navy / blue / violet theme
│   ├── script.js           # classifier UI, session stats, health polling
│   └── assets/logo.svg
├── model/
│   └── dipspam_model.joblib  # your original trained pipeline (22.8 MB, unchanged)
├── requirements.txt        # pinned runtime dependencies
├── vercel.json             # security headers + function bundle exclusions
├── .gitignore              # keeps the 68 MB dataset and tooling out of git
├── app.py                  # original notebook (ipywidgets) UI — kept for reference
├── Dipspam.ipynb           # original training notebook
└── dataset_v3_for_deberta.csv  # training data — local only, git-ignored
```

### The model

`dipspam_model.joblib` is a single scikit-learn `Pipeline` (built in `Dipspam.ipynb`):

| Step | What it does |
|---|---|
| `tfidf` | `TfidfVectorizer(lowercase, strip_accents="unicode", ngram_range=(1,2), min_df=2, max_df=0.98)` — 394,768 features |
| `classifier` | `MultinomialNB()` — classes `['ham', 'spam']` |

Prediction logic is preserved from the original app:
`predict_proba` → pick the `spam` class index → `p_spam`; verdict is `p_spam >= threshold`
(default `0.5`). Confidence is always the model's **real probability** for the predicted class.

**Held-out test metrics** (from `Dipspam.ipynb`, 20% split, `random_state=42`, stratified —
these are training-time numbers, *not* live production accuracy):

- Accuracy: **96.79 %** on 53,668 test messages
- Spam: precision 0.93 · recall 0.95 · F1 0.94
- Ham: precision 0.98 · recall 0.97 · F1 0.98
- Dataset: 268,340 rows (73,836 spam / 194,504 ham) → 214,672 train / 53,668 test

---

## API

### `GET /api/health`

```json
{
  "status": "ok",
  "model_loaded": true,
  "classes": ["ham", "spam"],
  "default_threshold": 0.5,
  "load_ms": 1234.5,
  "metrics": { "test_accuracy": 0.9679, "test_rows": 53668, "...": "..." }
}
```

### `POST /api/predict`

```bash
curl -X POST http://127.0.0.1:8000/api/predict \
  -H "Content-Type: application/json" \
  -d "{\"message\": \"Congratulations! You won a free prize.\"}"
```

Request:

```json
{ "message": "Congratulations! You won a free prize.", "threshold": 0.5, "explain": true }
```

- `message` — required, 1–10,000 characters (whitespace is stripped; empty → HTTP 422)
- `threshold` — optional, 0.05–0.95, default 0.5
- `explain` — optional, include per-token log-odds signals, default true

Response (all values real, from `predict_proba` / model coefficients):

```json
{
  "prediction": "Spam",
  "label": "spam",
  "confidence": 0.9893,
  "probabilities": { "ham": 0.0107, "spam": 0.9893 },
  "is_spam": true,
  "threshold": 0.5,
  "latency_ms": 4.2,
  "signals": { "spam": [["winner", 3.12], ["prize", 2.41]], "ham": [["dinner", -1.08]] },
  "model": "MultinomialNB+TF-IDF"
}
```

Errors: `422` invalid input · `503` model unavailable · `500` prediction failure.

---

## Run locally

Requires Python 3.10+.

```bash
# 1. dependencies (a virtual environment is recommended on Windows)
python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # macOS/Linux
pip install -r requirements.txt

# 2. start the server (API + dashboard on one origin)
uvicorn api.index:app --reload

# 3. open
#    http://127.0.0.1:8000/
```

### Test the API

```bash
curl http://127.0.0.1:8000/api/health

curl -X POST http://127.0.0.1:8000/api/predict -H "Content-Type: application/json" \
  -d "{\"message\": \"Congratulations! You won a free prize.\"}"

curl -X POST http://127.0.0.1:8000/api/predict -H "Content-Type: application/json" \
  -d "{\"message\": \"Hey, are we still on for dinner tonight?\"}"

# empty message must return 422:
curl -i -X POST http://127.0.0.1:8000/api/predict -H "Content-Type: application/json" \
  -d "{\"message\": \" \"}"
```

---

## Deploy: GitHub → Vercel → Production

### 1. Push to GitHub

```bash
git init
git add -A
git status                    # dataset_v3_for_deberta.csv must NOT be listed
git commit -m "DIPSPAM AI: FastAPI + dashboard, Vercel-ready"
git remote add origin https://github.com/dipeshdarks/DIpspam.git
git branch -M main
git push -u origin main
```

### 2. Import into Vercel

- Open <https://vercel.com/new> → import `dipeshdarks/DIpspam`
- Framework preset: **FastAPI** (auto-detected from `requirements.txt`)
- No build command or output directory needed — Vercel finds `app` in `api/index.py`
- Project name: `dipspam` → production URL `https://dipspam.vercel.app`
  (if the name is taken, Vercel appends a suffix)

Or with the CLI:

```bash
vercel login
vercel link --yes
vercel --prod --yes
```

### 3. Verify production

```bash
curl https://dipspam.vercel.app/api/health
curl -X POST https://dipspam.vercel.app/api/predict -H "Content-Type: application/json" \
  -d "{\"message\": \"Congratulations! You won a free prize.\"}"
```

Then open `https://dipspam.vercel.app` and classify a message.

---

## Configuration notes (why each file exists)

| File | Why |
|---|---|
| `api/index.py` | Vercel's Python runtime looks for a top-level `app` in `api/index.py` — this is the single serverless function that handles `/api/*` **and** serves `public/`. The static mount is registered **after** the API routes so `/api/*` always wins. |
| `requirements.txt` | `scikit-learn==1.6.1` is pinned to the **exact version that trained the model** — the pickle loads warning-free and behaves identically. Only runtime packages are listed (Vercel bundles every reachable file, so each dependency counts toward the size limit). |
| `vercel.json` → `excludeFiles` | Python functions bundle *every* project file. The 68 MB CSV, the notebook, and `.venv/` would bloat the deployment and expose training data inside the function — they are excluded. |
| `vercel.json` → `headers` | `nosniff`, `X-Frame-Options: DENY`, referrer/permissions policy, and a CSP that only allows same-origin scripts plus Google Fonts styles. |
| `.gitignore` | Keeps `dataset_v3_for_deberta.csv`, virtualenvs, and `.vercel/` out of git. |
| Root `app.py` | Your original notebook UI — **kept untouched**. It defines no `app` symbol, so Vercel correctly ignores it as an entrypoint. |

### Size & limits (measured / documented)

- Model file: **22.8 MB** — well within Vercel's **500 MB** uncompressed Python bundle limit
  (scikit-learn + numpy + FastAPI add ~100 MB).
- Request body cap on Vercel: 4.5 MB → the API enforces `max_length=10000` characters anyway.
- Cold start: loading the model takes ~1–3 s on a fresh instance; Fluid compute reuses warm
  instances, so most requests skip it (`load_ms` is reported by `/api/health`).

### Security

- Input validation via pydantic (length, type, threshold bounds); malformed JSON → 422.
- The model file ships inside this repository and is only ever loaded from disk at startup —
  never from user input or external URLs.
- No secrets, no datasets, no credentials in the repo or the deployment.
- Errors return structured JSON without stack traces.

---

## Honest statistics policy

- **Model metrics** (accuracy, precision/recall, dataset counts) come from the training
  notebook's held-out test set and are labeled as such in the UI.
- **Session statistics** (scanned, spam/ham split, average latency) are counted live in your
  browser for the current session only — there is no backend database.
- No accuracy, usage, or performance numbers are invented.

# Model Card — DIPSPAM AI

**Artifact:** `model/dipspam_model.joblib` (22.8 MB)
**SHA-256:** `9e0b2bfed160053359b5780f075d57b4f46f12393d6bc56320873517d09d92fc`
**Version:** shipped 2026 (served as API `v2.0.0`)
**Framework:** scikit-learn 1.6.1 · Python 3.10

---

## 1. Model details

| Property | Value |
|---|---|
| Model type | scikit-learn `Pipeline` (single file, joblib) |
| Step 1 | `TfidfVectorizer(lowercase=True, strip_accents="unicode", ngram_range=(1,2), min_df=2, max_df=0.98)` |
| Vocabulary size | 394,768 features |
| Step 2 | `MultinomialNB(alpha=1.0)` |
| Classes | `['ham', 'spam']` (index 0 = ham, index 1 = spam) |
| Training code | `Dipspam.ipynb` (this repository) |
| Original deployment | Hugging Face Space `dipdarks/dipspam` |

The artifact in this repository is byte-identical to the one served by the original
Hugging Face Space (SHA-256 verified). It has **not** been retrained, fine-tuned or
otherwise modified.

## 2. Intended use

- **Primary:** classify short English text messages as spam or ham for a
  browser-based demo/education product (dipspam.vercel.app).
- **Secondary:** explain *why* a verdict was reached via per-token log-odds
  contributions from the model's own parameters.
- Users may integrate the HTTP API for lightweight, keyless experimentation.

### Out-of-scope use

- **Blocking or auto-deleting messages without human review** — false positives
  are real (see §5) and the model is not calibrated for high-stakes decisions.
- Medical, legal, financial or safety-critical triage.
- Non-English text at scale (trained primarily on English SMS/email-style text).
- Adversarial or high-stakes detection where an attacker actively optimizes
  against the classifier.

## 3. Training data

| Property | Value |
|---|---|
| Source | Local dataset `dataset_v3_for_deberta.csv` (not redistributed with this repo) |
| Rows after cleaning | 268,340 (194,504 ham · 73,836 spam — 72.5% / 27.5%) |
| Cleaning | keep `message`,`label` → fill NA → strip → lowercase labels → alias map (`1/malicious→spam`, `0/benign→ham`, `not spam→ham`) → drop empties/invalid → drop duplicate `(message, label)` |
| Split | stratified 80/20, `random_state=42` → 214,672 train / 53,668 test |
| Test-set integrity | the test fold is never used for fitting; metrics below are from `predict_proba` on that fold |

A public **proxy dataset** (UCI SMS Spam Collection, 5,574 messages) is used only
when the original CSV is unavailable for local experiments; results from it are
stamped `PROXY` and are never published as this model's metrics.

## 4. Evaluation

All numbers are held-out results on the 53,668-message test fold at threshold 0.5,
reproduced independently by `python scripts/evaluate.py`:

| Metric | Value |
|---|---|
| Accuracy | **0.9679** |
| Spam precision / recall / F1 | 0.9348 / 0.9497 / 0.9422 |
| Ham precision / recall / F1 | 0.9808 / 0.9749 / 0.9778 |
| Weighted precision / recall / F1 | 0.9681 / 0.9679 / 0.9680 |
| ROC AUC | 0.9926 |
| Average precision (PR AUC) | 0.9815 |
| Confusion matrix | TN 37,923 · FP 978 · FN 743 · TP 14,024 |

Full curves and per-class reports: `GET /api/metrics` (from `model/evaluation.json`).

**These are training-time held-out metrics, not live production accuracy.**
Real-world performance depends on how similar production traffic is to the dataset.

## 5. Limitations

1. **False positives:** 978 of 38,901 legitimate test messages were flagged as
   spam (spam precision 93.5%). A legitimate message *will* occasionally be
   misclassified — never deploy as an unattended blocker.
2. **False negatives:** 743 of 14,767 spam test messages were missed (spam
   recall 95.0%). No threshold reaches 100%.
3. **Probabilities are not calibrated:** `p_spam = 0.95` is the model's score,
   not a 95% empirical correctness rate. Useful for ranking and thresholding only.
4. **Threshold sensitivity:** lowering the threshold catches more spam at the
   cost of more false alarms (and vice versa); the trade-off is not uniform
   across message types.
5. **English-centric:** trained mostly on English SMS/email-style text; other
   languages and code-switching degrade performance.
6. **Static model:** spam tactics drift; this artifact does not learn after
   training. Retraining requires the original dataset.
7. **Adversarial fragility:** obfuscation (leetspeak, unusual spacing,
   homoglyphs) can evade TF-IDF features; there is no adversarial training.
8. **Feature blindness:** the model sees bag-of-ngrams statistics — it cannot
   reason about sender identity, headers, URLs' destinations, or conversation
   context.

## 6. Ethical considerations

- Dataset biases (topic, region, era of the source messages) are inherited by
  the model; unusual but legitimate message styles may be over-flagged.
- False positives disproportionately affect senders of unusual-but-legitimate
  messages; the product therefore surfaces explanations and a user-adjustable
  threshold instead of a hard verdict.
- No personal data is stored server-side: messages are processed in memory and
  discarded; browser history stays in localStorage.

## 7. Training cost

Measured (`scripts/train.py`, CPU-only, this repository's machine):

- Fit time: **≈9–13 seconds** for 214,672 messages (394,768 features)
- Hardware: commodity CPU, no GPU
- Energy: negligible relative to typical ML workloads (seconds of CPU time)

## 8. Maintenance

| Task | Command |
|---|---|
| Verify fingerprint | `GET /api/info` → `model.matches_shipped_artifact` |
| Re-evaluate | `python scripts/evaluate.py` (refuses to publish proxy output) |
| Benchmark inference | `python scripts/benchmark.py` |
| Compare variants | `python scripts/compare_models.py` |
| Train a candidate | `python scripts/train.py` (writes `*.candidate.joblib`; overwriting the shipped model requires explicit `--replace-shipped`) |

If the model is ever replaced, the following must be updated together:
`model/dipspam_model.joblib`, `model/evaluation.json`, `SHIPPED_MODEL_SHA256` in
`dipspam/config.py`, `FALLBACK_METRICS`, and every published metric in
`README.md`, `public/index.html`, `public/ml.html`, `public/model.html`.

## 9. References

- Live API & dashboard: <https://dipspam.vercel.app>
- API documentation: <https://dipspam.vercel.app/docs.html>
- Architecture & limitations page: <https://dipspam.vercel.app/model.html>
- Source: <https://github.com/dipeshdarks/DIpspam>
- Original Space: <https://huggingface.co/spaces/dipdarks/dipspam>

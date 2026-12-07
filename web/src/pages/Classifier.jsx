import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Eraser,
  Info,
  MessageSquare,
  Send,
  Sparkles,
  Timer,
  Zap,
} from "lucide-react";
import useSeo from "../lib/seo.js";
import { REPO, SAMPLES } from "../lib/constants.js";
import { predict } from "../lib/api.js";
import { addPrediction } from "../lib/history.js";
import { formatInt, formatMs, formatPct } from "../lib/format.js";
import HealthPill from "../components/HealthPill.jsx";
import { Callout, PageHeader } from "../components/Ui.jsx";

const MAX = 10000;
const DEFAULT_THRESHOLD = 0.5;

/** Split the message so signal tokens can be colour-coded inline. */
function tokenizeWithSignals(message, spamTokens, hamTokens) {
  const spam = new Set(spamTokens.map((t) => t.toLowerCase()));
  const ham = new Set(hamTokens.map((t) => t.toLowerCase()));
  if (!spam.size && !ham.size) return [{ text: message, tone: null }];
  const parts = message.split(/([a-z0-9']+)/gi);
  return parts
    .filter((p) => p !== "")
    .map((part) => {
      const key = part.toLowerCase();
      if (spam.has(key)) return { text: part, tone: "spam" };
      if (ham.has(key)) return { text: part, tone: "ham" };
      return { text: part, tone: null };
    });
}

function ProbabilityBar({ label, value, tone }) {
  const pct = Math.round(value * 1000) / 10;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold text-dim">{label}</span>
        <span className={`font-mono text-sm font-bold ${tone}`}>{formatPct(value)}</span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-panel-2">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className={`h-full rounded-full ${tone === "text-spam" ? "bg-spam" : "bg-ham"}`}
        />
      </div>
    </div>
  );
}

function SignalChips({ tokens, tone }) {
  if (!tokens?.length) return null;
  const spam = tone === "spam";
  return (
    <div>
      <p className={`label ${spam ? "text-spam" : "text-ham"}`}>
        {spam ? "Spam-associated tokens" : "Ham-associated tokens"}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {tokens.map(([token, weight]) => (
          <span
            key={token}
            className={`badge ${spam ? "border-spam/40 bg-spam-soft text-spam" : "border-ham/40 bg-ham-soft text-ham"}`}
            title={`Contribution ${weight > 0 ? "+" : ""}${weight}`}
          >
            {token}
            <span className="opacity-70">{weight > 0 ? "+" : ""}{weight}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function Classifier() {
  useSeo({
    title: "Free Spam Message Classifier — Ham or Spam Checker",
    description:
      "Classify any message as Ham or Spam in real time with DIPSPAM. See confidence, ham/spam probabilities, latency and the tokens behind the verdict.",
    path: "/classifier",
    keywords: [
      "free spam message detector",
      "ham or spam checker",
      "online spam checker",
      "AI spam detector",
      "SMS spam classifier",
    ],
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "DIPSPAM Spam Message Classifier",
      url: "https://dipspam.vercel.app/classifier",
      applicationCategory: "SecurityApplication",
      description:
        "Real-time ham or spam classification powered by a TF-IDF + Multinomial Naive Bayes model.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
  });

  const [message, setMessage] = useState("");
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD);
  const [state, setState] = useState({ status: "idle" });
  const resultRef = useRef(null);

  const chars = message.length;
  const overLimit = chars > MAX;

  const result = state.status === "done" ? state.result : null;

  const highlighted = useMemo(() => {
    if (!result?.signals) return null;
    return tokenizeWithSignals(
      result.sourceMessage ?? message,
      result.signals.spam ?? [],
      result.signals.ham ?? []
    );
  }, [result, message]);

  async function classify(e) {
    e?.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || overLimit) return;
    setState({ status: "loading" });
    try {
      const res = await predict({ message: trimmed, threshold, explain: true });
      addPrediction({ ...res, message: trimmed });
      setState({ status: "done", result: { ...res, sourceMessage: trimmed } });
      requestAnimationFrame(() =>
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
      );
    } catch (error) {
      setState({ status: "error", error });
    }
  }

  function clear() {
    setMessage("");
    setState({ status: "idle" });
  }

  const loading = state.status === "loading";

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Real-time classifier"
        title="Ham or Spam message classifier"
        description="Every verdict is produced by the original trained scikit-learn model through the Node.js API layer. If the backend is down, DIPSPAM reports the error instead of guessing."
        actions={<HealthPill />}
      />

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        {/* Input */}
        <form onSubmit={classify} className="surface panel-pad">
          <div className="flex items-center justify-between gap-3">
            <h2 className="card-title">Message input</h2>
            <span
              className={`font-mono text-xs ${overLimit ? "text-spam" : chars > MAX * 0.9 ? "text-amber-400" : "text-faint"}`}
            >
              {formatInt(chars)} / {formatInt(MAX)}
            </span>
          </div>

          <label className="label mt-4" htmlFor="classifier-input">
            Paste an SMS, email or chat message
          </label>
          <textarea
            id="classifier-input"
            className="input mt-2 min-h-[220px] resize-y leading-relaxed"
            placeholder="Congratulations! You won a free prize…"
            value={message}
            maxLength={MAX + 100}
            onChange={(e) => setMessage(e.target.value)}
            aria-describedby="classifier-hint"
          />
          <p id="classifier-hint" className="mt-2 text-[11px] text-faint">
            Messages are sent to the API for classification and stored only in this browser's
            session history.
          </p>

          <div className="mt-5">
            <div className="flex items-center justify-between">
              <label className="label" htmlFor="threshold">
                Classification threshold
              </label>
              <span className="font-mono text-xs font-bold text-blue">{threshold.toFixed(2)}</span>
            </div>
            <input
              id="threshold"
              type="range"
              min="0.05"
              max="0.95"
              step="0.01"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--blue)]"
            />
            <div className="flex justify-between font-mono text-[10px] text-faint">
              <span>0.05 · more aggressive</span>
              <span>0.50 · default</span>
              <span>0.95 · more conservative</span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || !message.trim() || overLimit}
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Classifying…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" /> Classify message
                </>
              )}
            </button>
            <button type="button" className="btn btn-ghost" onClick={clear} disabled={loading}>
              <Eraser className="h-4 w-4" /> Clear
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setMessage(SAMPLES.spam);
                setState({ status: "idle" });
              }}
              disabled={loading}
            >
              <Zap className="h-4 w-4" /> Sample spam
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setMessage(SAMPLES.ham);
                setState({ status: "idle" });
              }}
              disabled={loading}
            >
              <MessageSquare className="h-4 w-4" /> Sample ham
            </button>
          </div>
        </form>

        {/* Result */}
        <div ref={resultRef} className="surface panel-pad">
          <div className="flex items-center justify-between gap-3">
            <h2 className="card-title">Result</h2>
            {result ? <span className="badge">{result.model}</span> : null}
          </div>

          {state.status === "idle" ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-center">
              <Sparkles className="h-8 w-8 text-faint" aria-hidden="true" />
              <p className="text-sm font-semibold">No classification yet</p>
              <p className="max-w-xs text-xs text-dim">
                Enter a message and press “Classify message”. The model returns P(ham), P(spam),
                confidence and latency.
              </p>
            </div>
          ) : null}

          {loading ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-blue/30 border-t-blue" />
              <p className="text-sm text-dim">Running TF-IDF + Naive Bayes…</p>
            </div>
          ) : null}

          {state.status === "error" ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex min-h-[260px] flex-col justify-center gap-3"
            >
              <div className="rounded-lg border border-spam/40 bg-spam-soft p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-spam">
                  <AlertTriangle className="h-4 w-4" /> Prediction failed
                </p>
                <p className="mt-2 break-words text-xs text-dim">{state.error?.message}</p>
                <p className="mt-2 font-mono text-[11px] text-faint">
                  code: {state.error?.code || "unknown"}
                  {state.error?.status ? ` · HTTP ${state.error.status}` : ""}
                </p>
              </div>
              <Callout tone="info" title="No fake results, ever">
                DIPSPAM only shows a verdict produced by the real model. Make sure the FastAPI
                ML service (<code>npm run dev:ml</code>) and the Node integration layer (
                <code>npm run dev:api</code>) are running, then try again.
              </Callout>
              <button type="button" className="btn btn-ghost" onClick={classify}>
                Retry classification
              </button>
            </motion.div>
          ) : null}

          {result && state.status === "done" ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4"
            >
              <div
                className={`rounded-xl border px-5 py-5 text-center ${
                  result.is_spam
                    ? "border-spam/50 bg-spam-soft"
                    : "border-ham/50 bg-ham-soft"
                }`}
              >
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-faint">
                  Prediction
                </p>
                <p
                  className={`mt-1 text-4xl font-extrabold tracking-tight ${
                    result.is_spam ? "text-spam" : "text-ham"
                  }`}
                >
                  {result.is_spam ? "SPAM" : "HAM"}
                </p>
                <p className="mt-1 text-sm font-semibold text-text">
                  {result.prediction === "Not Spam" ? "Legitimate message" : "Unsolicited message"}
                </p>
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-panel px-3 py-1 font-mono text-xs text-dim">
                  <CheckCircle2 className="h-3.5 w-3.5 text-ham" aria-hidden="true" />
                  confidence {formatPct(result.confidence)}
                </p>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <ProbabilityBar label="Ham probability" value={result.probabilities.ham} tone="text-ham" />
                <ProbabilityBar label="Spam probability" value={result.probabilities.spam} tone="text-spam" />
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-dim">
                    Threshold {result.threshold.toFixed(2)}
                  </span>
                  <span className="font-mono text-faint">
                    {formatPct(result.probabilities.spam)} {result.is_spam ? "≥" : "<"}{" "}
                    {formatPct(result.threshold, 0)}
                  </span>
                </div>
                <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-panel-2">
                  <div
                    className={`h-full ${result.is_spam ? "bg-spam" : "bg-ham"}`}
                    style={{ width: `${result.probabilities.spam * 100}%` }}
                  />
                  <div
                    className="absolute inset-y-0 w-0.5 bg-text"
                    style={{ left: `${result.threshold * 100}%` }}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-panel-2 p-3">
                  <p className="label">Latency</p>
                  <p className="mt-1 font-mono text-sm font-bold">
                    {formatMs(result.latency_ms)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-panel-2 p-3">
                  <p className="label">Threshold</p>
                  <p className="mt-1 font-mono text-sm font-bold">{result.threshold}</p>
                </div>
                <div className="rounded-lg border border-border bg-panel-2 p-3">
                  <p className="label">Model</p>
                  <p className="mt-1 font-mono text-sm font-bold">MultinomialNB</p>
                </div>
              </div>

              <Link
                to="/history"
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline"
              >
                Saved to session history →
              </Link>
            </motion.div>
          ) : null}
        </div>
      </div>

      {/* Explanation */}
      <section className="surface panel-pad">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="card-title">Prediction explanation</h2>
            <p className="card-sub">
              Token contributions returned by the API when <code>explain: true</code>.
            </p>
          </div>
          <span className="badge">log-odds vs. model coefficients</span>
        </div>

        {!result?.signals ? (
          <div className="mt-4">
            <EmptyExplanation hasResult={Boolean(result)} />
          </div>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div className="grid gap-5">
              <SignalChips tokens={result.signals.spam} tone="spam" />
              <SignalChips tokens={result.signals.ham} tone="ham" />

              <div className="grid gap-3 sm:grid-cols-2">
                <ProbabilityBar
                  label="P(ham)"
                  value={result.probabilities.ham}
                  tone="text-ham"
                />
                <ProbabilityBar
                  label="P(spam)"
                  value={result.probabilities.spam}
                  tone="text-spam"
                />
              </div>

              <div className="rounded-lg border border-border bg-panel-2 p-3">
                <p className="label">Decision rule</p>
                <p className="mt-1.5 font-mono text-xs text-dim">
                  P(spam) {formatPct(result.probabilities.spam)}{" "}
                  {result.is_spam ? "≥" : "<"} threshold {formatPct(result.threshold, 0)} →{" "}
                  <span className={result.is_spam ? "text-spam" : "text-ham"}>
                    {result.label.toUpperCase()}
                  </span>
                </p>
              </div>
            </div>

            <div>
              <p className="label">Message with highlighted signals</p>
              <div className="mt-2 rounded-lg border border-border bg-panel-2 p-4 text-sm leading-relaxed">
                {highlighted?.map((part, i) =>
                  part.tone === "spam" ? (
                    <mark
                      key={i}
                      className="rounded bg-spam/25 px-1 py-0.5 text-spam"
                      title="Token associated with spam by the model"
                    >
                      {part.text}
                    </mark>
                  ) : part.tone === "ham" ? (
                    <mark
                      key={i}
                      className="rounded bg-ham/25 px-1 py-0.5 text-ham"
                      title="Token associated with ham by the model"
                    >
                      {part.text}
                    </mark>
                  ) : (
                    <span key={i}>{part.text}</span>
                  )
                )}
              </div>

              <div className="mt-4">
                <Callout tone="warn" title="What token signals do — and don't — mean">
                  These tokens indicate <strong>statistical associations learned by the model</strong>{" "}
                  from the training corpus. They are evidence for the verdict, not proof that a
                  message is malicious. A legitimate message can contain spam-associated words,
                  and vice versa — always review the context yourself.
                </Callout>
              </div>

              <p className="mt-4 flex items-start gap-2 text-[11px] text-faint">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Signals are computed from the pipeline's TF-IDF weights and MultinomialNB
                feature log-probabilities. Full source:{" "}
                <a
                  href={`${REPO.url}/blob/main/ml/index.py`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  ml/index.py
                </a>
                .
              </p>
            </div>
          </div>
        )}
      </section>

      <div className="surface panel-pad flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-dim">
          Model cold start? <span className="font-mono text-faint">GET /api/health</span>{" "}
          reports load time and model status.
        </p>
        <div className="flex gap-2">
          <Link to="/model" className="btn btn-ghost">
            How the model works
          </Link>
          <Link to="/analytics" className="btn btn-ghost">
            <Timer className="h-4 w-4" /> Evaluation charts
          </Link>
        </div>
      </div>
    </div>
  );
}

function EmptyExplanation({ hasResult }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center">
      <Info className="h-6 w-6 text-faint" aria-hidden="true" />
      <p className="text-sm font-semibold">
        {hasResult ? "No token signals for this message" : "Run a classification to see signals"}
      </p>
      <p className="max-w-md text-xs text-dim">
        {hasResult
          ? "The model found no tokens with a non-zero contribution in this message."
          : "Spam-associated and ham-associated tokens, probability comparison and the decision rule appear here."}
      </p>
    </div>
  );
}

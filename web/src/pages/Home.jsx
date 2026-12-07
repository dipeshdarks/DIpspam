import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Braces,
  Github,
  Layers,
  LineChart,
  MessageSquareWarning,
  Radio,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import useSeo, { SITE } from "../lib/seo.js";
import { DATASET, MODEL, PIPELINE, REPO, SAMPLES } from "../lib/constants.js";
import { predict } from "../lib/api.js";
import { addPrediction } from "../lib/history.js";
import { formatInt, formatMs, formatPct } from "../lib/format.js";
import HealthPill from "../components/HealthPill.jsx";
import { Callout, KpiCard, PageHeader } from "../components/Ui.jsx";

const FEATURES = [
  {
    icon: Sparkles,
    title: "Real ML predictions",
    body: "Every verdict comes from the original scikit-learn pipeline (TF-IDF + Multinomial Naive Bayes) served by FastAPI — never from JavaScript rules.",
  },
  {
    icon: Braces,
    title: "Token-level explanations",
    body: "See which tokens pushed the message toward SPAM or HAM using the model's own log-odds coefficients.",
  },
  {
    icon: LineChart,
    title: "Honest evaluation charts",
    body: "Confusion matrix, ROC and precision-recall curves computed from the real held-out test set, not invented numbers.",
  },
  {
    icon: Radio,
    title: "Live API health",
    body: "The Node.js integration layer exposes GET /api/health so you always know whether the model is loaded.",
  },
  {
    icon: ShieldCheck,
    title: "Private by default",
    body: "Prediction history lives in your browser's localStorage only. No accounts, no server-side message logging.",
  },
  {
    icon: Layers,
    title: "Full stack, one repo",
    body: "React + Vite + Tailwind frontend, Express integration layer, Python FastAPI ML service — deployable to Vercel.",
  },
];

function QuickClassify() {
  const [message, setMessage] = useState("");
  const [state, setState] = useState({ status: "idle" });

  async function run(e) {
    e?.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;
    setState({ status: "loading" });
    try {
      const result = await predict({ message: trimmed, threshold: 0.5, explain: true });
      addPrediction({ ...result, message: trimmed });
      setState({ status: "done", result });
    } catch (error) {
      setState({ status: "error", error });
    }
  }

  const result = state.status === "done" ? state.result : null;

  return (
    <div className="surface panel-pad">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="card-title">Try it right now</h2>
          <p className="card-sub">Real request → Node.js → FastAPI → trained model.</p>
        </div>
        <HealthPill />
      </div>

      <form onSubmit={run} className="mt-4">
        <label className="label" htmlFor="quick-message">
          Message
        </label>
        <textarea
          id="quick-message"
          className="input mt-2 min-h-[110px] resize-y"
          placeholder="Paste an SMS, email or chat message…"
          maxLength={10000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={state.status === "loading" || !message.trim()}
          >
            {state.status === "loading" ? "Classifying…" : "Classify message"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setMessage(SAMPLES.spam);
              setState({ status: "idle" });
            }}
          >
            Load spam sample
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setMessage(SAMPLES.ham);
              setState({ status: "idle" });
            }}
          >
            Load ham sample
          </button>
          <Link to="/classifier" className="btn btn-quiet ml-auto">
            Full classifier <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </form>

      <div className="mt-4">
        {state.status === "error" ? (
          <Callout tone="spam" title="The API could not be reached">
            {state.error?.message} Nothing was classified — DIPSPAM never shows a guessed
            result. Check that the ML service and Node integration layer are running, then
            retry.
          </Callout>
        ) : null}

        {result ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-lg border px-4 py-3 ${
              result.is_spam
                ? "border-spam/40 bg-spam-soft"
                : "border-ham/40 bg-ham-soft"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p
                className={`text-lg font-extrabold ${result.is_spam ? "text-spam" : "text-ham"}`}
              >
                {result.is_spam ? "SPAM" : "HAM"}
              </p>
              <p className="font-mono text-xs text-dim">
                confidence {formatPct(result.confidence)} · p(spam){" "}
                {formatPct(result.probabilities.spam)} · {formatMs(result.latency_ms)}
              </p>
            </div>
            <p className="mt-1 text-xs text-dim">
              Model: {result.model} · threshold {result.threshold}
            </p>
          </motion.div>
        ) : null}

        {state.status === "idle" && !result ? (
          <p className="text-xs text-faint">
            Results appear here after you classify a message.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function Home() {
  useSeo({
    title: null,
    description: SITE.description,
    path: "/",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "DIPSPAM AI",
      url: SITE.url,
      applicationCategory: "SecurityApplication",
      operatingSystem: "Web",
      description: SITE.description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: [
        "Real-time spam classification",
        "Spam probability scores",
        "Token-level signal explanations",
        "Adjustable spam threshold",
        "Dataset analysis charts",
        "Confusion matrix, ROC and precision-recall curves",
      ],
    },
  });

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Free AI spam message detector"
        title="Classify any message as Ham or Spam with a real machine-learning model"
        description="DIPSPAM runs a trained TF-IDF + Multinomial Naive Bayes pipeline on 268,340 messages. Paste a message, get a verdict with confidence, probabilities and the token signals behind it — free, instant and without signup."
        actions={
          <>
            <Link to="/classifier" className="btn btn-primary">
              <Sparkles className="h-4 w-4" /> Open classifier
            </Link>
            <Link to="/analytics" className="btn btn-ghost">
              <BarChart3 className="h-4 w-4" /> Ham vs Spam analysis
            </Link>
          </>
        }
      />

      {/* Headline metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Dataset messages"
          value={formatInt(DATASET.total)}
          sub={`${formatInt(DATASET.ham)} ham · ${formatInt(DATASET.spam)} spam`}
          icon={Layers}
          hint="offline training data"
          delay={0}
        />
        <KpiCard
          label="Model accuracy"
          value={`${MODEL.accuracy}%`}
          sub="Held-out test set (53,668 messages)"
          icon={ShieldCheck}
          tone="violet"
          hint="offline evaluation"
          delay={0.05}
        />
        <KpiCard
          label="Feature extraction"
          value="TF-IDF"
          sub={`Unigrams + bigrams · ${formatInt(MODEL.vocabulary)} features`}
          icon={Braces}
          tone="cyan"
          delay={0.1}
        />
        <KpiCard
          label="Classifier"
          value="Naive Bayes"
          sub="MultinomialNB · scikit-learn pipeline"
          icon={MessageSquareWarning}
          tone="ham"
          delay={0.15}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <QuickClassify />

        <div className="surface panel-pad">
          <h2 className="card-title">How DIPSPAM works</h2>
          <p className="card-sub">
            One pipeline, five stages — identical to the original training notebook.
          </p>
          <ol className="mt-4 space-y-3">
            {PIPELINE.map((item) => (
              <li key={item.step} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-blue/40 bg-blue/10 font-mono text-[11px] font-bold text-blue">
                  {item.step}
                </span>
                <div>
                  <p className="text-sm font-semibold text-text">{item.title}</p>
                  <p className="text-xs leading-relaxed text-dim">{item.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Features */}
      <section>
        <h2 className="text-xl font-extrabold">Everything in one platform</h2>
        <p className="mt-1 text-sm text-dim">
          Classifier, analytics, model evaluation, session history and documentation.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.article
              key={f.title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.3, delay: i * 0.04 }}
              className="surface panel-pad"
            >
              <f.icon className="h-5 w-5 text-blue" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-bold">{f.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-dim">{f.body}</p>
            </motion.article>
          ))}
        </div>
      </section>

      {/* GitHub */}
      <section className="surface panel-pad">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-violet">
              Open source
            </p>
            <h2 className="mt-2 text-xl font-extrabold">
              Built with the DIPSPAM GitHub project
            </h2>
            <p className="mt-2 text-sm text-dim">
              Training notebook, FastAPI service, React frontend and deployment config live in{" "}
              <a
                href={REPO.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                dipeshdarks/DIpspam
              </a>
              . Repository statistics are intentionally not shown — check GitHub for live
              numbers.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={REPO.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              <Github className="h-4 w-4" /> Repository
            </a>
            <a href={REPO.readme} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <BookOpen className="h-4 w-4" /> Read documentation
            </a>
            <a
              href={`${REPO.url}/tree/main`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost"
            >
              View source code
            </a>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { k: "Frontend", v: "React 18 · Vite · Tailwind · Recharts · Framer Motion" },
            { k: "Integration", v: "Node.js · Express · rate limiting · timeouts" },
            { k: "Machine learning", v: "Python · FastAPI · scikit-learn · TF-IDF" },
            { k: "Deployment", v: "Vercel Services (web + ml) · GitHub" },
          ].map((row) => (
            <div key={row.k}>
              <p className="label">{row.k}</p>
              <p className="mt-1 text-xs text-dim">{row.v}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Database,
  Layers,
  MessageSquare,
  Percent,
  ShieldCheck,
  Sparkles,
  Timer,
} from "lucide-react";
import useSeo from "../lib/seo.js";
import { DATASET, MODEL, REPO } from "../lib/constants.js";
import { useHealth, useMetrics } from "../lib/hooks.js";
import { useHistory } from "../lib/history.js";
import { formatInt, formatMs, formatPct, relativeTime, truncate } from "../lib/format.js";
import HealthPill from "../components/HealthPill.jsx";
import {
  Callout,
  Card,
  EmptyState,
  KpiCard,
  PageHeader,
  Stat,
} from "../components/Ui.jsx";

function sessionStats(entries) {
  if (!entries.length) {
    return { total: 0, ham: 0, spam: 0, avgLatency: null, avgConfidence: null };
  }
  const ham = entries.filter((e) => e.label === "ham").length;
  const spam = entries.length - ham;
  const lat = entries.filter((e) => Number.isFinite(e.latency_ms));
  const conf = entries.filter((e) => Number.isFinite(e.confidence));
  return {
    total: entries.length,
    ham,
    spam,
    avgLatency: lat.length ? lat.reduce((s, e) => s + e.latency_ms, 0) / lat.length : null,
    avgConfidence: conf.length
      ? conf.reduce((s, e) => s + e.confidence, 0) / conf.length
      : null,
  };
}

export default function Dashboard() {
  useSeo({
    title: "Analytics Dashboard",
    description:
      "DIPSPAM dashboard: dataset KPIs, held-out model accuracy, live API health and your session's prediction statistics.",
    path: "/dashboard",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: "DIPSPAM Analytics Dashboard",
      url: `${REPO.live.replace(/\/$/, "")}/dashboard`,
      description:
        "Dataset KPIs, offline model evaluation metrics and session prediction statistics for DIPSPAM.",
    },
  });

  const metrics = useMetrics();
  const health = useHealth({ pollMs: 30000 });
  const history = useHistory();

  const data = metrics.data?.dataset ?? null;
  const overall = metrics.data?.overall ?? null;
  const offline = metrics.error
    ? "Offline evaluation values from Dipspam.ipynb (API metrics unavailable)."
    : "Offline evaluation on the held-out test set — not live user activity.";

  const ds = data ?? DATASET;
  const accuracy = overall?.accuracy != null ? overall.accuracy * 100 : MODEL.accuracy;
  const session = sessionStats(history);

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Main dashboard"
        title="Dataset & model KPIs"
        description={`All dataset and training metrics below are offline evaluation results from the training notebook — they do not represent live traffic. ${offline}`}
        actions={
          <>
            <Link to="/classifier" className="btn btn-primary">
              <Sparkles className="h-4 w-4" /> Classify a message
            </Link>
            <Link to="/analytics" className="btn btn-ghost">
              <BarChart3 className="h-4 w-4" /> Full analysis
            </Link>
          </>
        }
      />

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total dataset messages"
          value={formatInt(ds.total)}
          sub="Cleaned training corpus"
          icon={Database}
          hint="offline dataset"
          delay={0}
        />
        <KpiCard
          label="Ham messages"
          value={formatInt(ds.ham)}
          sub={`Ham share ${formatPct(ds.ham_pct ?? ds.hamPct)}`}
          icon={MessageSquare}
          tone="ham"
          hint="offline dataset"
          delay={0.04}
        />
        <KpiCard
          label="Spam messages"
          value={formatInt(ds.spam)}
          sub={`Spam share ${formatPct(ds.spam_pct ?? ds.spamPct)}`}
          icon={ShieldCheck}
          tone="spam"
          hint="offline dataset"
          delay={0.08}
        />
        <KpiCard
          label="Dataset spam percentage"
          value={formatPct(ds.spam_pct ?? ds.spamPct)}
          sub="Minority class in the corpus"
          icon={Percent}
          tone="violet"
          hint="offline dataset"
          delay={0.12}
        />
        <KpiCard
          label="Dataset ham percentage"
          value={formatPct(ds.ham_pct ?? ds.hamPct)}
          sub="Majority class in the corpus"
          icon={Percent}
          tone="cyan"
          hint="offline dataset"
          delay={0.16}
        />
        <KpiCard
          label="Model accuracy"
          value={`${accuracy.toFixed(2)}%`}
          sub={`${formatInt(ds.test ?? DATASET.test)} held-out test messages`}
          icon={CheckCircle2}
          tone="violet"
          hint="offline evaluation"
          delay={0.2}
        />
        <KpiCard
          label="Model"
          value="Multinomial NB"
          sub="Multinomial Naive Bayes classifier"
          icon={BrainCircuit}
          tone="blue"
          hint="trained pipeline"
          delay={0.24}
        />
        <KpiCard
          label="Feature extraction"
          value="TF-IDF"
          sub={`n-gram range ${MODEL.ngramRange} · ${formatInt(MODEL.vocabulary)} features`}
          icon={Layers}
          tone="cyan"
          hint="trained pipeline"
          delay={0.28}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        {/* Session statistics */}
        <Card
          title="Your session statistics"
          subtitle="Counted live in this browser from predictions you run. Not multi-user, not server-side."
          badge={<span className="badge">session-only</span>}
        >
          {session.total === 0 ? (
            <EmptyState
              title="No predictions in this session yet"
              message="Classify a message and its result will appear here and in the history page."
              action={
                <Link to="/classifier" className="btn btn-primary">
                  Open classifier <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-panel-2 p-3">
                  <p className="label">Predictions</p>
                  <p className="mt-1 text-xl font-extrabold">{session.total}</p>
                </div>
                <div className="rounded-lg border border-ham/30 bg-ham-soft p-3">
                  <p className="label">Ham</p>
                  <p className="mt-1 text-xl font-extrabold text-ham">{session.ham}</p>
                </div>
                <div className="rounded-lg border border-spam/30 bg-spam-soft p-3">
                  <p className="label">Spam</p>
                  <p className="mt-1 text-xl font-extrabold text-spam">{session.spam}</p>
                </div>
                <div className="rounded-lg border border-border bg-panel-2 p-3">
                  <p className="label">Avg latency</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {session.avgLatency != null ? formatMs(session.avgLatency) : "—"}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <Stat
                  label="Average confidence"
                  value={
                    session.avgConfidence != null
                      ? formatPct(session.avgConfidence)
                      : "—"
                  }
                />
                <Stat
                  label="Session spam rate"
                  value={formatPct(session.spam / session.total, 1)}
                  tone={session.spam > session.ham ? "text-spam" : "text-ham"}
                />
              </div>

              <div className="mt-4">
                <p className="label mb-2">Recent activity</p>
                <ul className="space-y-2">
                  {history.slice(0, 5).map((e) => (
                    <li
                      key={e.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-panel-2 px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-xs text-dim">
                        {truncate(e.message, 72)}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          e.label === "spam" ? "text-spam" : "text-ham"
                        }`}
                      >
                        {e.label.toUpperCase()}
                      </span>
                      <span className="font-mono text-[11px] text-faint">
                        {formatPct(e.confidence, 1)}
                      </span>
                      <span className="hidden font-mono text-[11px] text-faint sm:inline">
                        {relativeTime(e.at)}
                      </span>
                    </li>
                  ))}
                </ul>
                <Link
                  to="/history"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline"
                >
                  View full session history <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </>
          )}
        </Card>

        {/* Model + API status */}
        <div className="grid gap-6">
          <Card
            title="Model & API status"
            subtitle="Live values from GET /api/health through the Node.js integration layer."
            badge={<HealthPill />}
            loading={health.loading && !health.data}
            error={health.error && !health.data ? health.error : null}
            onRetry={health.refetch}
          >
            {health.data ? (
              <>
                <Stat
                  label="Status"
                  value={health.data.status || "—"}
                  tone={health.data.model_loaded ? "text-ham" : "text-spam"}
                />
                <Stat label="Model file" value={health.data.model_file || MODEL.file} />
                <Stat
                  label="Classes"
                  value={(health.data.classes || ["ham", "spam"]).join(", ")}
                />
                <Stat
                  label="Model load time"
                  value={health.data.load_ms != null ? formatMs(health.data.load_ms) : "—"}
                />
                <Stat
                  label="Default threshold"
                  value={String(health.data.default_threshold ?? 0.5)}
                />
                <Stat
                  label="Gateway"
                  value={health.data.gateway?.forwarded_to ? `→ ${health.data.gateway.forwarded_to}` : "—"}
                />
                {health.data.error ? (
                  <div className="mt-3">
                    <Callout tone="spam" title="Backend reported a problem">
                      {health.data.error}
                    </Callout>
                  </div>
                ) : null}
              </>
            ) : null}
          </Card>

          <Card
            title="Held-out evaluation"
            subtitle="Real test-set metrics from scripts/generate_evaluation.py."
            badge={<span className="badge">offline</span>}
            loading={metrics.loading && !metrics.data}
            error={metrics.error && !metrics.data ? metrics.error : null}
            onRetry={metrics.refetch}
          >
            {metrics.data ? (
              <>
                <Stat label="Accuracy" value={formatPct(metrics.data.overall.accuracy)} tone="text-ham" />
                <Stat label="ROC AUC" value={String(metrics.data.overall.roc_auc)} />
                <Stat label="PR AUC (avg precision)" value={String(metrics.data.overall.pr_auc)} />
                <Stat
                  label="Confusion matrix"
                  value={`TN ${metrics.data.confusion_matrix.tn} · FP ${metrics.data.confusion_matrix.fp} · FN ${metrics.data.confusion_matrix.fn} · TP ${metrics.data.confusion_matrix.tp}`}
                />
                <Stat
                  label="Source"
                  value={metrics.data.dataset.test.toLocaleString("en-US") + " test rows"}
                />
                <Link
                  to="/analytics"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline"
                >
                  See confusion matrix, ROC & PR curves <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <Stat label="Accuracy" value={`${MODEL.accuracy}%`} tone="text-ham" />
            )}
          </Card>
        </div>
      </div>

      {/* Quick links */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: "/classifier", icon: Sparkles, title: "Classifier", body: "Real-time Ham/Spam verdict with explanations." },
          { to: "/analytics", icon: BarChart3, title: "Analytics", body: "Nine interactive dataset & evaluation charts." },
          { to: "/model", icon: Cpu, title: "ML model", body: "Pipeline, hyperparameters and metrics explained." },
          { to: "/documentation", icon: Activity, title: "Documentation", body: "Architecture, API reference and deployment." },
        ].map((link) => (
          <Link key={link.to} to={link.to} className="surface panel-pad group transition hover:border-blue/50">
            <link.icon className="h-5 w-5 text-blue" aria-hidden="true" />
            <p className="mt-3 text-sm font-bold group-hover:text-blue">{link.title}</p>
            <p className="mt-1 text-xs text-dim">{link.body}</p>
          </Link>
        ))}
      </div>

      <p className="flex items-center gap-2 text-xs text-faint">
        <Timer className="h-3.5 w-3.5" aria-hidden="true" />
        API health refreshes every 30s · dataset metrics are static offline values · session
        metrics reset when you clear browser storage.
      </p>
    </div>
  );
}

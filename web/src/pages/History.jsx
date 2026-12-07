import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Download,
  Search,
  Sparkles,
  Trash2,
  Filter,
  Clock,
  ShieldCheck,
} from "lucide-react";
import useSeo from "../lib/seo.js";
import {
  clearHistory,
  downloadHistoryCsv,
  useHistory,
} from "../lib/history.js";
import { formatMs, formatPct, formatTime, truncate } from "../lib/format.js";
import { Callout, EmptyState, PageHeader } from "../components/Ui.jsx";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "ham", label: "Ham" },
  { id: "spam", label: "Spam" },
];

export default function History() {
  useSeo({
    title: "Prediction History",
    description:
      "Review, search and export your DIPSPAM session prediction history. Stored locally in your browser only.",
    path: "/history",
    noindex: true,
  });

  const history = useHistory();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((e) => {
      if (filter !== "all" && e.label !== filter) return false;
      if (!q) return true;
      return e.message.toLowerCase().includes(q);
    });
  }, [history, query, filter]);

  const counts = useMemo(
    () => ({
      all: history.length,
      ham: history.filter((e) => e.label === "ham").length,
      spam: history.filter((e) => e.label === "spam").length,
    }),
    [history]
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Session history"
        title="Your prediction history"
        description="Every classification you run in this browser is listed here. The data lives in localStorage on this device only — it is not a server-side or multi-user record."
        actions={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => downloadHistoryCsv(filtered)}
              disabled={filtered.length === 0}
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (confirmClear) {
                  clearHistory();
                  setConfirmClear(false);
                } else {
                  setConfirmClear(true);
                  setTimeout(() => setConfirmClear(false), 4000);
                }
              }}
              disabled={history.length === 0}
            >
              <Trash2 className="h-4 w-4" />
              {confirmClear ? "Click again to confirm" : "Clear history"}
            </button>
          </>
        }
      />

      <Callout tone="info" title="Session-only storage">
        History is stored in your browser's <code>localStorage</code> key{" "}
        <code>dipspam_history_v1</code> (max 300 entries). Clearing it here or wiping site data
        removes it permanently. Nothing is sent to a database.
      </Callout>

      <div className="surface panel-pad">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              type="search"
              className="input pl-9"
              placeholder="Search by message text…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search predictions by message"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-faint" aria-hidden="true" />
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`chip transition ${
                  filter === f.id
                    ? "border-blue/60 bg-blue/10 text-blue"
                    : "hover:text-text"
                }`}
                aria-pressed={filter === f.id}
              >
                {f.label}
                <span className="font-mono text-[10px] opacity-70">{counts[f.id]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 border-t border-border pt-3 text-xs text-faint">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {history.length} stored
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> local to this browser
          </span>
          <span>{filtered.length} matching current filter</span>
        </div>

        {history.length === 0 ? (
          <EmptyState
            title="No predictions yet"
            message="Classify a message and it will show up here with timestamp, confidence and latency."
            action={
              <Link to="/classifier" className="btn btn-primary">
                <Sparkles className="h-4 w-4" /> Open classifier
              </Link>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matches"
            message={`Nothing matches "${query}" with the ${filter} filter.`}
            action={
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                Reset filters
              </button>
            }
          />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="table-dip">
              <thead>
                <tr>
                  <th>Message</th>
                  <th>Verdict</th>
                  <th>Confidence</th>
                  <th>P(spam)</th>
                  <th>Threshold</th>
                  <th>Latency</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id}>
                    <td className="max-w-[280px]">
                      <span className="block truncate" title={e.message}>
                        {truncate(e.message, 90)}
                      </span>
                      {e.spamTokens?.length || e.hamTokens?.length ? (
                        <span className="mt-1 block font-mono text-[10px] text-faint">
                          signals: {[...e.spamTokens, ...e.hamTokens].slice(0, 5).join(", ")}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          e.label === "spam"
                            ? "border-spam/40 bg-spam-soft text-spam"
                            : "border-ham/40 bg-ham-soft text-ham"
                        }`}
                      >
                        {e.label.toUpperCase()}
                      </span>
                    </td>
                    <td className="font-mono font-semibold text-text">
                      {formatPct(e.confidence, 1)}
                    </td>
                    <td className="font-mono">{e.spam != null ? formatPct(e.spam, 1) : "—"}</td>
                    <td className="font-mono">{e.threshold}</td>
                    <td className="font-mono">
                      {e.latency_ms != null ? formatMs(e.latency_ms) : "—"}
                    </td>
                    <td className="whitespace-nowrap font-mono text-xs">
                      {formatTime(e.at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

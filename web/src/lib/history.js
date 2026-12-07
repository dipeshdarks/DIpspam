/**
 * Browser-local prediction session history.
 *
 * Everything is stored in localStorage on this device only. It is a record of
 * *this browser session*, never a server-side or multi-user log.
 */
import { useSyncExternalStore } from "react";

const KEY = "dipspam_history_v1";
const MAX_ENTRIES = 300;
const MAX_MESSAGE = 500;

const listeners = new Set();
let cache = null;

function read() {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? parsed : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next) {
  cache = next.slice(0, MAX_ENTRIES);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* quota exceeded — keep the in-memory copy for this session */
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Append one real prediction result to the session log. */
export function addPrediction(result) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    message: String(result.message ?? "").slice(0, MAX_MESSAGE),
    label: result.label,
    prediction: result.prediction,
    confidence: result.confidence,
    ham: result.probabilities?.ham ?? null,
    spam: result.probabilities?.spam ?? null,
    threshold: result.threshold ?? 0.5,
    latency_ms: result.latency_ms ?? null,
    spamTokens: Array.isArray(result.signals?.spam)
      ? result.signals.spam.slice(0, 6).map((s) => s[0])
      : [],
    hamTokens: Array.isArray(result.signals?.ham)
      ? result.signals.ham.slice(0, 6).map((s) => s[0])
      : [],
  };
  write([entry, ...read()]);
  return entry;
}

export function clearHistory() {
  write([]);
}

export function getHistory() {
  return read();
}

/** CSV export of the current session log (client-side download). */
export function exportHistoryCsv(entries = read()) {
  const header = [
    "timestamp",
    "prediction",
    "label",
    "confidence",
    "ham_probability",
    "spam_probability",
    "threshold",
    "latency_ms",
    "message",
  ];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = entries.map((e) =>
    [
      e.at,
      e.prediction,
      e.label,
      e.confidence,
      e.ham,
      e.spam,
      e.threshold,
      e.latency_ms,
      e.message,
    ]
      .map(esc)
      .join(",")
  );
  return [header.join(","), ...rows].join("\r\n");
}

export function downloadHistoryCsv(entries) {
  const blob = new Blob([exportHistoryCsv(entries)], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `dipspam-session-history-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Live subscription for React components. */
export function useHistory() {
  return useSyncExternalStore(subscribe, getHistory, getHistory);
}

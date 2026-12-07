import { Activity, ShieldAlert, ShieldCheck } from "lucide-react";
import { useHealth } from "../lib/hooks.js";

/** Live API/model status pill driven by GET /api/health. */
export default function HealthPill({ pollMs = 30000 }) {
  const { data, error, loading, refetch } = useHealth({ pollMs });

  const loaded = Boolean(data?.model_loaded);
  const down = Boolean(error) || (data && !loaded);

  const tone = loading
    ? "border-border text-dim"
    : down
      ? "border-spam/40 bg-spam-soft text-spam"
      : "border-ham/40 bg-ham-soft text-ham";

  const label = loading
    ? "Checking model…"
    : down
      ? "Model unavailable"
      : "Model online";

  return (
    <button
      type="button"
      onClick={refetch}
      title="Re-check API health"
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${tone}`}
    >
      {loading ? (
        <Activity className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
      ) : down ? (
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {label}
      {data?.load_ms != null && !down ? (
        <span className="font-mono text-[10px] opacity-70">{data.load_ms}ms</span>
      ) : null}
    </button>
  );
}

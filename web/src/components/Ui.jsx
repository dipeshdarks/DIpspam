import { motion } from "framer-motion";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";

export function Spinner({ className = "" }) {
  return <Loader2 className={`h-4 w-4 animate-spin ${className}`} aria-hidden="true" />;
}

export function LoadingState({ label = "Loading…" }) {
  return (
    <div className="flex items-center justify-center gap-2 py-14 text-sm text-dim">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <AlertTriangle className="h-7 w-7 text-spam" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold text-text">{title}</p>
        {message ? (
          <p className="mt-1 max-w-md break-words text-xs text-dim">{message}</p>
        ) : null}
      </div>
      {onRetry ? (
        <button type="button" className="btn btn-ghost" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, message, action }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <Inbox className="h-7 w-7 text-faint" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold text-text">{title}</p>
        {message ? <p className="mt-1 max-w-md text-xs text-dim">{message}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Card wrapper with a title row, source badge and built-in async states. */
export function Card({
  title,
  subtitle,
  badge,
  actions,
  loading,
  error,
  onRetry,
  empty,
  children,
  className = "",
  delay = 0,
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: "easeOut" }}
      className={`surface panel-pad ${className}`}
    >
      {(title || badge || actions) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h2 className="card-title">{title}</h2> : null}
            {subtitle ? <p className="card-sub">{subtitle}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {badge}
            {actions}
          </div>
        </header>
      )}
      {loading ? <LoadingState /> : null}
      {!loading && error ? (
        <ErrorState
          title="Couldn't load this data"
          message={error?.message}
          onRetry={onRetry}
        />
      ) : null}
      {!loading && !error && empty ? (
        typeof empty === "string" ? (
          <EmptyState title={empty} />
        ) : (
          empty
        )
      ) : null}
      {!loading && !error && !empty ? children : null}
    </motion.section>
  );
}

/** KPI tile used on the dashboard. `tone` colours the value. */
export function KpiCard({ label, value, sub, icon: Icon, tone = "blue", hint, delay = 0 }) {
  const tones = {
    blue: "text-blue",
    violet: "text-violet",
    cyan: "text-cyan",
    ham: "text-ham",
    spam: "text-spam",
    plain: "text-text",
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay, ease: "easeOut" }}
      className="surface panel-pad flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="label">{label}</p>
        {Icon ? (
          <Icon className={`h-4 w-4 ${tones[tone] || tones.blue}`} aria-hidden="true" />
        ) : null}
      </div>
      <p className={`text-2xl font-extrabold tracking-tight ${tones[tone] || tones.plain}`}>
        {value}
      </p>
      {sub ? <p className="text-xs text-dim">{sub}</p> : null}
      {hint ? <p className="mt-auto pt-1 font-mono text-[10px] uppercase tracking-wide text-faint">{hint}</p> : null}
    </motion.div>
  );
}

/** Small labelled statistic row. */
export function Stat({ label, value, tone = "" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border-soft py-2 last:border-0">
      <span className="text-xs text-dim">{label}</span>
      <span className={`font-mono text-sm font-semibold ${tone || "text-text"}`}>{value}</span>
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          {eyebrow ? (
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-violet">{eyebrow}</p>
          ) : null}
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
          {description ? (
            <p className="mt-2 text-sm leading-relaxed text-dim">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function Callout({ tone = "info", title, children }) {
  const tones = {
    info: "border-blue/30 bg-blue/5 text-dim",
    warn: "border-amber-400/30 bg-amber-400/5 text-dim",
    ham: "border-ham/30 bg-ham-soft text-dim",
    spam: "border-spam/30 bg-spam-soft text-dim",
  };
  return (
    <div className={`rounded-lg border px-4 py-3 text-xs leading-relaxed ${tones[tone]}`}>
      {title ? <p className="mb-1 font-bold text-text">{title}</p> : null}
      {children}
    </div>
  );
}

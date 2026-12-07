/**
 * Recharts building blocks for the analytics page.
 * All series colours come from the live theme via useChartColors().
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartColors } from "../lib/theme.jsx";
import { formatInt, formatPct } from "../lib/format.js";

const AXIS = { fontSize: 11, fontFamily: "JetBrains Mono, monospace" };

export function ChartBox({ height = 300, children, label }) {
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

function Panel({ active, payload, label, formatter, labelFormatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-panel px-3 py-2 shadow-xl">
      <p className="font-mono text-[11px] text-faint">
        {labelFormatter ? labelFormatter(label) : label}
      </p>
      {payload.map((entry) => (
        <p key={entry.name} className="mt-1 text-xs font-semibold" style={{ color: entry.color }}>
          {entry.name}:{" "}
          {formatter ? formatter(entry.value, entry.name, entry) : entry.value}
        </p>
      ))}
    </div>
  );
}

export function ChartTooltip({ formatter, labelFormatter }) {
  const colors = useChartColors();
  return (
    <Tooltip
      cursor={{ stroke: colors.muted }}
      content={
        <Panel formatter={formatter} labelFormatter={labelFormatter} />
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Dataset distribution doughnut                                            */
/* -------------------------------------------------------------------------- */

export function DistributionDoughnut({ ham, spam }) {
  const colors = useChartColors();
  const data = [
    { name: "Ham", value: ham, color: colors.ham },
    { name: "Spam", value: spam, color: colors.spam },
  ];
  const total = ham + spam;
  return (
    <ChartBox height={300} label="Doughnut chart of ham versus spam message counts">
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius="62%"
          outerRadius="88%"
          paddingAngle={2}
          stroke="none"
        >
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.color} />
          ))}
        </Pie>
        <ChartTooltip
          formatter={(v) => `${formatInt(v)} (${formatPct((v / total) * 100)})`}
        />
        <Legend
          verticalAlign="bottom"
          formatter={(value) => (
            <span style={{ color: colors.axis, fontSize: 12, fontWeight: 600 }}>{value}</span>
          )}
        />
      </PieChart>
    </ChartBox>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Ham vs Spam comparison bars                                              */
/* -------------------------------------------------------------------------- */

export function ComparisonBars({ ham, spam }) {
  const colors = useChartColors();
  const data = [
    { name: "Ham", count: ham, fill: colors.ham },
    { name: "Spam", count: spam, fill: colors.spam },
  ];
  return (
    <ChartBox height={300} label="Bar chart comparing ham and spam message counts">
      <BarChart data={data} margin={{ top: 10, right: 10, left: 10, bottom: 4 }}>
        <CartesianGrid stroke={colors.muted} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={AXIS} stroke={colors.axis} tickLine={false} axisLine={false} />
        <YAxis
          tick={AXIS}
          stroke={colors.axis}
          tickLine={false}
          axisLine={false}
          width={54}
          tickFormatter={(v) => formatInt(v)}
        />
        <ChartTooltip formatter={(v) => formatInt(v)} labelFormatter={() => "Class"} />
        <Bar dataKey="count" name="Messages" radius={[6, 6, 0, 0]} barSize={72}>
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.fill} />
          ))}
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Class imbalance horizontal bars                                          */
/* -------------------------------------------------------------------------- */

export function ImbalanceBars({ ham, spam, total }) {
  const colors = useChartColors();
  const data = [
    { name: "Ham (legitimate)", count: ham, pct: (ham / total) * 100, fill: colors.ham },
    { name: "Spam (unsolicited)", count: spam, pct: (spam / total) * 100, fill: colors.spam },
  ];
  return (
    <ChartBox height={230} label="Horizontal bar chart of dataset class imbalance">
      <BarChart data={data} layout="vertical" margin={{ top: 6, right: 58, left: 8, bottom: 6 }}>
        <CartesianGrid stroke={colors.muted} strokeDasharray="3 3" horizontal={false} />
        <XAxis
          type="number"
          tick={AXIS}
          stroke={colors.axis}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v) => formatInt(v)}
        />
        <YAxis
          type="category"
          dataKey="name"
          tick={{ ...AXIS, fontSize: 11 }}
          stroke={colors.axis}
          tickLine={false}
          axisLine={false}
          width={132}
        />
        <ChartTooltip
          formatter={(v, name) =>
            name === "Messages" ? `${formatInt(v)}` : `${Number(v).toFixed(2)}%`
          }
        />
        <Bar dataKey="count" name="Messages" radius={[0, 6, 6, 0]} barSize={26}>
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.fill} />
          ))}
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Model performance bars                                                   */
/* -------------------------------------------------------------------------- */

export function PerformanceBars({ rows }) {
  const colors = useChartColors();
  const data = rows.map((r) => ({
    name: r.short,
    label: r.label,
    value: r.value * 100,
    cls: r.cls,
  }));
  const fillFor = (cls) =>
    cls === "spam" ? colors.spam : cls === "ham" ? colors.ham : colors.blue;
  return (
    <ChartBox height={320} label="Bar chart of model evaluation metrics">
      <BarChart data={data} margin={{ top: 10, right: 10, left: 10, bottom: 4 }}>
        <CartesianGrid stroke={colors.muted} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={{ ...AXIS, fontSize: 10 }} stroke={colors.axis} tickLine={false} axisLine={false} interval={0} angle={-18} textAnchor="end" height={56} />
        <YAxis
          domain={[0, 100]}
          tick={AXIS}
          stroke={colors.axis}
          tickLine={false}
          axisLine={false}
          width={40}
          tickFormatter={(v) => `${v}%`}
        />
        <ChartTooltip
          formatter={(v, _n, p) => `${v.toFixed(2)}% — ${p.payload.label}`}
          labelFormatter={() => "Metric"}
        />
        <Bar dataKey="value" name="Score" radius={[6, 6, 0, 0]} barSize={34}>
          {data.map((entry) => (
            <Cell key={entry.name} fill={fillFor(entry.cls)} />
          ))}
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Confusion matrix (real held-out counts)                                  */
/* -------------------------------------------------------------------------- */

function MatrixCell({ value, tone, title, note }) {
  const tones = {
    tn: "border-ham/40 bg-ham-soft",
    tp: "border-ham/50 bg-ham-soft",
    fp: "border-spam/50 bg-spam-soft",
    fn: "border-spam/50 bg-spam-soft",
  };
  const textTone = tone === "tn" || tone === "tp" ? "text-ham" : "text-spam";
  return (
    <div className={`rounded-xl border px-4 py-5 text-center ${tones[tone]}`}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-faint">{title}</p>
      <p className={`mt-1.5 font-mono text-2xl font-extrabold ${textTone}`}>
        {formatInt(value)}
      </p>
      <p className="mt-1 text-[11px] text-dim">{note}</p>
    </div>
  );
}

export function ConfusionMatrix({ cm }) {
  const total = cm.tn + cm.fp + cm.fn + cm.tp;
  return (
    <div>
      <div className="mb-2 flex justify-center gap-6 font-mono text-[11px] text-faint">
        <span>↘ predicted</span>
      </div>
      <div className="grid grid-cols-[auto_1fr_1fr] gap-2">
        <div />
        <p className="pb-1 text-center text-[11px] font-bold uppercase tracking-wider text-faint">
          Pred. Ham
        </p>
        <p className="pb-1 text-center text-[11px] font-bold uppercase tracking-wider text-faint">
          Pred. Spam
        </p>

        <p className="flex items-center justify-end pr-2 text-[11px] font-bold uppercase tracking-wider text-faint">
          True Ham
        </p>
        <MatrixCell value={cm.tn} tone="tn" title="True Ham" note={`TN · ${((cm.tn / total) * 100).toFixed(2)}%`} />
        <MatrixCell value={cm.fp} tone="fp" title="False Spam" note={`FP · ${((cm.fp / total) * 100).toFixed(2)}%`} />

        <p className="flex items-center justify-end pr-2 text-[11px] font-bold uppercase tracking-wider text-faint">
          True Spam
        </p>
        <MatrixCell value={cm.fn} tone="fn" title="False Ham" note={`FN · ${((cm.fn / total) * 100).toFixed(2)}%`} />
        <MatrixCell value={cm.tp} tone="tp" title="True Spam" note={`TP · ${((cm.tp / total) * 100).toFixed(2)}%`} />
      </div>
      <p className="mt-3 text-center font-mono text-[11px] text-faint">
        {formatInt(total)} held-out test predictions · rows = actual class · columns = predicted
        class
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6 & 7. ROC + Precision-Recall curves                                       */
/* -------------------------------------------------------------------------- */

export function RocCurve({ points, auc }) {
  const colors = useChartColors();
  const data = points.map(([fpr, tpr], i) => ({ i, fpr: fpr * 100, tpr: tpr * 100 }));
  return (
    <div>
      <ChartBox height={300} label="ROC curve of the held-out test set">
        <LineChart data={data} margin={{ top: 10, right: 16, left: 6, bottom: 6 }}>
          <CartesianGrid stroke={colors.muted} strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="fpr"
            domain={[0, 100]}
            tick={AXIS}
            stroke={colors.axis}
            tickLine={false}
            axisLine={false}
            label={{ value: "False positive rate (%)", position: "insideBottom", offset: -4, fill: colors.axis, fontSize: 11 }}
          />
          <YAxis
            type="number"
            dataKey="tpr"
            domain={[0, 100]}
            tick={AXIS}
            stroke={colors.axis}
            tickLine={false}
            axisLine={false}
            width={44}
            label={{ value: "TPR %", angle: -90, position: "insideLeft", fill: colors.axis, fontSize: 11 }}
          />
          <ReferenceLine
            segment={[{ x: 0, y: 0 }, { x: 100, y: 100 }]}
            stroke={colors.muted}
            strokeDasharray="4 4"
          />
          <Line
            type="linear"
            dataKey="tpr"
            name={`ROC (AUC ${auc})`}
            stroke={colors.blue}
            strokeWidth={2.2}
            dot={false}
            isAnimationActive={false}
          />
          <ChartTooltip
            formatter={(v, name, entry) =>
              name.startsWith("ROC")
                ? `TPR ${Number(v).toFixed(2)}% · FPR ${Number(
                    entry?.payload?.fpr ?? 0
                  ).toFixed(2)}%`
                : `${v}`
            }
            labelFormatter={() => "Held-out test set"}
          />
        </LineChart>
      </ChartBox>
      <p className="mt-2 text-center font-mono text-[11px] text-faint">
        Random baseline = diagonal · AUC computed from real test-set probabilities
      </p>
    </div>
  );
}

export function PrCurve({ points, averagePrecision }) {
  const colors = useChartColors();
  const data = points.map(([rec, prec], i) => ({ i, rec: rec * 100, prec: prec * 100 }));
  return (
    <div>
      <ChartBox height={300} label="Precision-recall curve of the held-out test set">
        <LineChart data={data} margin={{ top: 10, right: 16, left: 6, bottom: 6 }}>
          <CartesianGrid stroke={colors.muted} strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="rec"
            domain={[0, 100]}
            tick={AXIS}
            stroke={colors.axis}
            tickLine={false}
            axisLine={false}
            label={{ value: "Recall (%)", position: "insideBottom", offset: -4, fill: colors.axis, fontSize: 11 }}
          />
          <YAxis
            type="number"
            dataKey="prec"
            domain={[0, 100]}
            tick={AXIS}
            stroke={colors.axis}
            tickLine={false}
            axisLine={false}
            width={44}
            label={{ value: "Precision %", angle: -90, position: "insideLeft", fill: colors.axis, fontSize: 11 }}
          />
          <Line
            type="linear"
            dataKey="prec"
            name={`PR (AP ${averagePrecision})`}
            stroke={colors.violet}
            strokeWidth={2.2}
            dot={false}
            isAnimationActive={false}
          />
          <ChartTooltip
            formatter={(v, name, entry) =>
              name.startsWith("PR")
                ? `Precision ${Number(v).toFixed(2)}% · Recall ${Number(
                    entry?.payload?.rec ?? 0
                  ).toFixed(2)}%`
                : `${v}`
            }
            labelFormatter={() => "Held-out test set"}
          />
        </LineChart>
      </ChartBox>
      <p className="mt-2 text-center font-mono text-[11px] text-faint">
        Average precision computed from real test-set probabilities
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. Session prediction confidence distribution                               */
/* -------------------------------------------------------------------------- */

export function ConfidenceHistogram({ entries }) {
  const colors = useChartColors();
  const buckets = Array.from({ length: 10 }, (_, i) => ({
    band: `${i * 10}–${i * 10 + 10}`,
    ham: 0,
    spam: 0,
  }));
  entries.forEach((e) => {
    const conf = Number(e.confidence);
    if (!Number.isFinite(conf)) return;
    const idx = Math.min(9, Math.max(0, Math.floor(conf * 10)));
    if (e.label === "spam") buckets[idx].spam += 1;
    else buckets[idx].ham += 1;
  });
  const data = buckets.map((b) => ({
    ...b,
    label: b.band.replace("–", "-"),
  }));
  return (
    <ChartBox height={280} label="Histogram of session prediction confidence by class">
      <BarChart data={data} margin={{ top: 10, right: 10, left: 6, bottom: 4 }}>
        <CartesianGrid stroke={colors.muted} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tick={{ ...AXIS, fontSize: 10 }} stroke={colors.axis} tickLine={false} axisLine={false} interval={0} />
        <YAxis allowDecimals={false} tick={AXIS} stroke={colors.axis} tickLine={false} axisLine={false} width={34} />
        <ChartTooltip formatter={(v) => `${v} prediction${v === 1 ? "" : "s"}`} />
        <Legend
          formatter={(value) => (
            <span style={{ color: colors.axis, fontSize: 12, fontWeight: 600 }}>
              {value === "ham" ? "Ham confidence" : "Spam confidence"}
            </span>
          )}
        />
        <Bar dataKey="ham" name="ham" stackId="c" fill={colors.ham} radius={[0, 0, 0, 0]} />
        <Bar dataKey="spam" name="spam" stackId="c" fill={colors.spam} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ChartBox>
  );
}

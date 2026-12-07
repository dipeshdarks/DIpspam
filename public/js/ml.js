/* DIPSPAM AI — ML performance charts (ml page): confusion matrix, ROC, PR */
"use strict";

(function () {
  const CHART_DEFAULTS = {
    color: "#94a3b8",
  };

  function setErr(msg) {
    document.querySelectorAll(".chart-loading").forEach((el) => {
      el.textContent = msg;
    });
  }

  function fillMetrics(m, per, cm) {
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    set("m-acc", (m.accuracy * 100).toFixed(2) + "%");
    set("m-prec", (m.precision * 100).toFixed(2) + "%");
    set("m-rec", (m.recall * 100).toFixed(2) + "%");
    set("m-f1", (m.f1 * 100).toFixed(2) + "%");
    set("m-auc", m.roc_auc.toFixed(4));
    set("m-ap", m.pr_auc.toFixed(4));

    set("cm-tn", Dipspam.fmtInt(cm.tn));
    set("cm-fp", Dipspam.fmtInt(cm.fp));
    set("cm-fn", Dipspam.fmtInt(cm.fn));
    set("cm-tp", Dipspam.fmtInt(cm.tp));

    const t = document.getElementById("class-table-body");
    if (t && per) {
      t.textContent = "";
      ["spam", "ham"].forEach((label) => {
        const row = per[label];
        const tr = document.createElement("tr");
        const tdL = document.createElement("td");
        const tag = document.createElement("span");
        tag.className = "tag " + label;
        tag.textContent = label.toUpperCase();
        tdL.appendChild(tag);
        tr.appendChild(tdL);
        [
          row.precision.toFixed(4),
          row.recall.toFixed(4),
          row.f1.toFixed(4),
          Dipspam.fmtInt(row.support),
        ].forEach((v) => {
          const td = document.createElement("td");
          td.className = "mono";
          td.textContent = v;
          tr.appendChild(td);
        });
        t.appendChild(tr);
      });
    }
  }

  function renderCharts(data) {
    const roc = data.roc_curve || { points: [], auc: 0 };
    const pr = data.pr_curve || { points: [], average_precision: 0 };

    const rocPts = (roc.points || []).map((p) => ({ x: p[0], y: p[1] }));
    const prPts = (pr.points || []).map((p) => ({ x: p[0], y: p[1] }));

    const rocCanvas = document.getElementById("chart-roc");
    if (rocCanvas) {
      new Chart(rocCanvas, {
        type: "scatter",
        data: {
          datasets: [
            {
              label: "ROC (AUC " + roc.auc.toFixed(4) + ")",
              data: rocPts,
              showLine: true,
              borderColor: "#3b82f6",
              backgroundColor: "rgba(59,130,246,0.12)",
              borderWidth: 2,
              pointRadius: 0,
              tension: 0.15,
              fill: false,
            },
            {
              label: "Random baseline",
              data: [
                { x: 0, y: 0 },
                { x: 1, y: 1 },
              ],
              showLine: true,
              borderColor: "#475569",
              borderWidth: 1,
              borderDash: [6, 6],
              pointRadius: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: CHART_DEFAULTS.color, usePointStyle: true, padding: 12 } },
          },
          scales: {
            x: {
              type: "linear",
              min: 0,
              max: 1,
              title: { display: true, text: "False positive rate", color: CHART_DEFAULTS.color },
              ticks: { color: CHART_DEFAULTS.color },
              grid: { color: "rgba(31,41,55,0.5)" },
            },
            y: {
              type: "linear",
              min: 0,
              max: 1,
              title: { display: true, text: "True positive rate", color: CHART_DEFAULTS.color },
              ticks: { color: CHART_DEFAULTS.color },
              grid: { color: "rgba(31,41,55,0.5)" },
            },
          },
        },
      });
    }

    const prCanvas = document.getElementById("chart-pr");
    if (prCanvas) {
      new Chart(prCanvas, {
        type: "scatter",
        data: {
          datasets: [
            {
              label: "Precision–Recall (AP " + pr.average_precision.toFixed(4) + ")",
              data: prPts,
              showLine: true,
              borderColor: "#8b5cf6",
              backgroundColor: "rgba(139,92,246,0.14)",
              borderWidth: 2,
              pointRadius: 0,
              tension: 0.15,
              fill: false,
            },
            {
              label: "Spam base rate",
              data: [
                { x: 0, y: data.per_class ? data.per_class.spam.support / (data.dataset.test || 1) : 0.275 },
                { x: 1, y: data.per_class ? data.per_class.spam.support / (data.dataset.test || 1) : 0.275 },
              ],
              showLine: true,
              borderColor: "#475569",
              borderWidth: 1,
              borderDash: [6, 6],
              pointRadius: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: CHART_DEFAULTS.color, usePointStyle: true, padding: 12 } },
          },
          scales: {
            x: {
              type: "linear",
              min: 0,
              max: 1,
              title: { display: true, text: "Recall", color: CHART_DEFAULTS.color },
              ticks: { color: CHART_DEFAULTS.color },
              grid: { color: "rgba(31,41,55,0.5)" },
            },
            y: {
              type: "linear",
              min: 0,
              max: 1,
              title: { display: true, text: "Precision", color: CHART_DEFAULTS.color },
              ticks: { color: CHART_DEFAULTS.color },
              grid: { color: "rgba(31,41,55,0.5)" },
            },
          },
        },
      });
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    Dipspam.initCommon("ml");
    try {
      const res = await fetch("/api/metrics");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      fillMetrics(data.overall, data.per_class, data.confusion_matrix);
      renderCharts(data);
      const src = document.getElementById("ml-source");
      if (src && data.source) src.textContent = data.source;
      const note = document.getElementById("ml-note");
      if (note && data.threshold != null) {
        note.textContent =
          "Confusion matrix and curves computed at threshold " +
          data.threshold +
          " on " +
          Dipspam.fmtInt(data.dataset.test) +
          " held-out test messages.";
      }
    } catch (err) {
      setErr("Failed to load metrics: " + err.message);
    }
  });
})();

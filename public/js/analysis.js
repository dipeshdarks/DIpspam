/* DIPSPAM AI — dataset analysis charts (analysis page) */
"use strict";

(function () {
  const CHART_DEFAULTS = {
    color: "#94a3b8",
    borderColor: "#1f2937",
    font: { family: "Inter, system-ui, sans-serif" },
  };

  function setErr(msg) {
    document.querySelectorAll(".chart-loading").forEach((el) => {
      el.textContent = msg;
    });
  }

  function makeChart(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas) return null;
    return new Chart(canvas, config);
  }

  function render(data) {
    const ds = data.dataset || {};
    const ham = ds.ham || 0;
    const spam = ds.spam || 0;
    const total = ds.total || ham + spam;
    const hamPct = ds.ham_pct != null ? ds.ham_pct : (100 * ham) / total;
    const spamPct = ds.spam_pct != null ? ds.spam_pct : (100 * spam) / total;

    const overview = [
      ["d-total", Dipspam.fmtInt(total), "messages"],
      ["d-ham", Dipspam.fmtInt(ham), hamPct.toFixed(2) + "%"],
      ["d-spam", Dipspam.fmtInt(spam), spamPct.toFixed(2) + "%"],
      ["d-train", Dipspam.fmtInt(ds.train || 0), "train rows"],
      ["d-test", Dipspam.fmtInt(ds.test || 0), "test rows"],
      ["d-ratio", (ham / Math.max(spam, 1)).toFixed(2) + ":1", "ham : spam"],
    ];
    overview.forEach(([id, val, sub]) => {
      const v = document.getElementById(id);
      const s = v && v.parentElement.querySelector(".stat-sub");
      if (v) v.textContent = val;
      if (s) s.textContent = sub;
    });

    makeChart("chart-doughnut", {
      type: "doughnut",
      data: {
        labels: ["Ham (legitimate)", "Spam"],
        datasets: [
          {
            data: [ham, spam],
            backgroundColor: ["rgba(16,185,129,0.85)", "rgba(244,63,94,0.85)"],
            borderColor: ["#0b0f19", "#0b0f19"],
            borderWidth: 3,
            hoverOffset: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: { position: "bottom", labels: { color: CHART_DEFAULTS.color, padding: 14, usePointStyle: true } },
          tooltip: {
            callbacks: {
              label: (ctx) => " " + ctx.label + ": " + Dipspam.fmtInt(ctx.parsed) + " (" + ((100 * ctx.parsed) / total).toFixed(2) + "%)",
            },
          },
        },
      },
    });

    makeChart("chart-pie", {
      type: "pie",
      data: {
        labels: ["Ham", "Spam"],
        datasets: [
          {
            data: [hamPct, spamPct],
            backgroundColor: ["rgba(16,185,129,0.9)", "rgba(244,63,94,0.9)"],
            borderColor: "#0b0f19",
            borderWidth: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { color: CHART_DEFAULTS.color, padding: 14, usePointStyle: true } },
          tooltip: { callbacks: { label: (ctx) => " " + ctx.label + ": " + ctx.parsed.toFixed(2) + "%" } },
        },
      },
    });

    makeChart("chart-bar-counts", {
      type: "bar",
      data: {
        labels: ["Ham", "Spam", "Train", "Test"],
        datasets: [
          {
            label: "Rows",
            data: [ham, spam, ds.train || 0, ds.test || 0],
            backgroundColor: [
              "rgba(16,185,129,0.8)",
              "rgba(244,63,94,0.8)",
              "rgba(59,130,246,0.75)",
              "rgba(139,92,246,0.75)",
            ],
            borderRadius: 8,
            maxBarThickness: 52,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: CHART_DEFAULTS.color }, grid: { color: "rgba(31,41,55,0.5)" } },
          y: {
            ticks: { color: CHART_DEFAULTS.color, callback: (v) => Dipspam.fmtInt(v) },
            grid: { color: "rgba(31,41,55,0.5)" },
          },
        },
      },
    });

    makeChart("chart-percent", {
      type: "bar",
      data: {
        labels: ["Ham", "Spam"],
        datasets: [
          {
            label: "% of dataset",
            data: [hamPct, spamPct],
            backgroundColor: ["rgba(16,185,129,0.85)", "rgba(244,63,94,0.85)"],
            borderRadius: 8,
            maxBarThickness: 40,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => " " + ctx.parsed.x.toFixed(2) + "%" } },
        },
        scales: {
          x: {
            min: 0,
            max: 100,
            ticks: { color: CHART_DEFAULTS.color, callback: (v) => v + "%" },
            grid: { color: "rgba(31,41,55,0.5)" },
          },
          y: { ticks: { color: CHART_DEFAULTS.color }, grid: { display: false } },
        },
      },
    });

    const srcEl = document.getElementById("analysis-source");
    if (srcEl && data.source) srcEl.textContent = data.source;
  }

  document.addEventListener("DOMContentLoaded", async () => {
    Dipspam.initCommon("analysis");
    try {
      const res = await fetch("/api/metrics");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      render(data);
    } catch (err) {
      setErr("Failed to load metrics: " + err.message);
    }
  });
})();

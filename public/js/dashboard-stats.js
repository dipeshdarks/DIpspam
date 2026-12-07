/* DIPSPAM AI — dashboard top stat strip (dataset + metrics from /api/metrics) */
"use strict";

(function () {
  document.addEventListener("DOMContentLoaded", async () => {
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    try {
      const res = await fetch("/api/metrics");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const ds = data.dataset || {};
      const ov = data.overall || {};
      set("d-total", Dipspam.fmtInt(ds.total || 0));
      set("d-ham", Dipspam.fmtInt(ds.ham || 0));
      set("d-spam", Dipspam.fmtInt(ds.spam || 0));
      set("d-acc", ov.accuracy != null ? (ov.accuracy * 100).toFixed(2) + "%" : "—");
      set("d-auc", ov.roc_auc != null ? ov.roc_auc.toFixed(4) : "—");
    } catch (_) {
      /* stats already show —; health path handles errors */
    }
  });
})();

/* DIPSPAM AI — shared helpers: health pills, history store, number utils */
"use strict";

const Dipspam = {
  HISTORY_KEY: "dipspam_history",
  HISTORY_MAX: 500,

  $(id) {
    return document.getElementById(id);
  },

  pct(x, digits = 1) {
    return (x * 100).toFixed(digits) + "%";
  },

  fmtInt(n) {
    return Number(n).toLocaleString();
  },

  truncate(s, n) {
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  },

  setPill(which, state, text) {
    const pill = Dipspam.$(which + "-pill");
    const label = Dipspam.$(which + "-pill-text");
    if (!pill || !label) return;
    pill.dataset.state = state;
    label.textContent = text;
  },

  async loadHealth() {
    try {
      const res = await fetch("/api/health");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const h = await res.json();
      Dipspam.setPill("api", "ok", "API online");
      if (h.model_loaded) {
        Dipspam.setPill("model", "ok", "Model loaded");
      } else {
        Dipspam.setPill("model", "bad", "Model unavailable");
      }
      return h;
    } catch (err) {
      Dipspam.setPill("api", "bad", "API offline");
      Dipspam.setPill("model", "bad", "Model unknown");
      return null;
    }
  },

  /* ---- browser-local prediction history (clearly not server-persistent) ---- */

  loadHistory() {
    try {
      const raw = localStorage.getItem(Dipspam.HISTORY_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  },

  saveHistory(entries) {
    try {
      localStorage.setItem(Dipspam.HISTORY_KEY, JSON.stringify(entries));
    } catch (_) {
      /* quota exceeded — drop oldest */
      const trimmed = entries.slice(0, Math.floor(Dipspam.HISTORY_MAX / 2));
      try {
        localStorage.setItem(Dipspam.HISTORY_KEY, JSON.stringify(trimmed));
      } catch (_) {
        /* give up silently */
      }
    }
  },

  pushHistory(entry) {
    const entries = Dipspam.loadHistory();
    entries.unshift(entry);
    if (entries.length > Dipspam.HISTORY_MAX) entries.length = Dipspam.HISTORY_MAX;
    Dipspam.saveHistory(entries);
    return entries;
  },

  clearHistory() {
    try {
      localStorage.removeItem(Dipspam.HISTORY_KEY);
    } catch (_) {
      /* ignore */
    }
  },

  historyStats(entries) {
    const list = entries || Dipspam.loadHistory();
    let spam = 0;
    let ham = 0;
    let lat = 0;
    list.forEach((e) => {
      if (e.is_spam) spam += 1;
      else ham += 1;
      lat += e.latency_ms || 0;
    });
    return {
      total: list.length,
      spam,
      ham,
      avgLatency: list.length ? lat / list.length : 0,
    };
  },

  markActiveNav(page) {
    document.querySelectorAll(".nav a[data-nav]").forEach((a) => {
      a.classList.toggle("active", a.dataset.nav === page);
    });
  },

  initCommon(page) {
    Dipspam.markActiveNav(page);
    Dipspam.loadHealth();
  },
};

window.Dipspam = Dipspam;

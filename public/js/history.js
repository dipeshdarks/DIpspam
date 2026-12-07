/* DIPSPAM AI — prediction history page (browser-local storage) */
"use strict";

(function () {
  let entries = [];
  let filter = "all";
  let query = "";

  function $(id) {
    return document.getElementById(id);
  }

  function filtered() {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter === "spam" && !e.is_spam) return false;
      if (filter === "ham" && e.is_spam) return false;
      if (q && !(e.message || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderStats() {
    const s = Dipspam.historyStats(entries);
    const set = (id, v) => {
      const el = $(id);
      if (el) el.textContent = v;
    };
    set("h-total", Dipspam.fmtInt(s.total));
    set("h-spam", Dipspam.fmtInt(s.spam));
    set("h-ham", Dipspam.fmtInt(s.ham));
    set("h-avg", s.total ? s.avgLatency.toFixed(1) + " ms" : "—");
  }

  function renderTable() {
    const tbody = $("history-body");
    const empty = $("history-empty");
    if (!tbody) return;
    tbody.textContent = "";
    const list = filtered();

    if (empty) empty.hidden = list.length > 0;

    list.forEach((e) => {
      const tr = document.createElement("tr");

      const tdTime = document.createElement("td");
      tdTime.className = "mono";
      tdTime.textContent = formatTs(e.ts);
      tr.appendChild(tdTime);

      const tdLabel = document.createElement("td");
      const tag = document.createElement("span");
      tag.className = "tag " + (e.is_spam ? "spam" : "ham");
      tag.textContent = e.is_spam ? "SPAM" : "HAM";
      tdLabel.appendChild(tag);
      tr.appendChild(tdLabel);

      const tdConf = document.createElement("td");
      tdConf.className = "mono";
      tdConf.textContent = ((e.confidence || 0) * 100).toFixed(1) + "%";
      tr.appendChild(tdConf);

      const tdThr = document.createElement("td");
      tdThr.className = "mono";
      tdThr.textContent = (e.threshold != null ? e.threshold : 0.5).toFixed(2);
      tr.appendChild(tdThr);

      const tdLat = document.createElement("td");
      tdLat.className = "mono";
      tdLat.textContent = (e.latency_ms != null ? e.latency_ms : "—") + "";
      tr.appendChild(tdLat);

      const tdMsg = document.createElement("td");
      tdMsg.textContent = Dipspam.truncate(e.message || "", 90);
      tdMsg.title = e.message || "";
      tr.appendChild(tdMsg);

      tbody.appendChild(tr);
    });

    const count = $("history-count");
    if (count) {
      count.textContent = list.length === entries.length
        ? Dipspam.fmtInt(entries.length) + " entries"
        : Dipspam.fmtInt(list.length) + " of " + Dipspam.fmtInt(entries.length) + " entries";
    }
  }

  function formatTs(iso) {
    if (!iso) return "—";
    try {
      const d = new Date(iso);
      return d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch (_) {
      return iso;
    }
  }

  function exportCsv() {
    const list = filtered();
    const header = ["timestamp", "label", "confidence", "p_spam", "p_ham", "threshold", "latency_ms", "message"];
    const rows = [header.join(",")];
    list.forEach((e) => {
      const msg = '"' + String(e.message || "").replace(/"/g, '""') + '"';
      rows.push(
        [
          e.ts || "",
          e.is_spam ? "spam" : "ham",
          e.confidence,
          e.p_spam,
          e.p_ham,
          e.threshold,
          e.latency_ms,
          msg,
        ].join(",")
      );
    });
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dipspam-history.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function wire() {
    const search = $("history-search");
    if (search) {
      search.addEventListener("input", () => {
        query = search.value;
        renderTable();
      });
    }

    document.querySelectorAll(".filter-btn[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        filter = btn.dataset.filter;
        document.querySelectorAll(".filter-btn[data-filter]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        renderTable();
      });
    });

    const clearBtn = $("history-clear");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        if (!entries.length) return;
        if (confirm("Clear all browser-local prediction history? This cannot be undone.")) {
          Dipspam.clearHistory();
          entries = [];
          renderStats();
          renderTable();
        }
      });
    }

    const exportBtn = $("history-export");
    if (exportBtn) exportBtn.addEventListener("click", exportCsv);
  }

  document.addEventListener("DOMContentLoaded", () => {
    Dipspam.initCommon("history");
    entries = Dipspam.loadHistory();
    wire();
    renderStats();
    renderTable();
  });
})();

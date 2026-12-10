/* DIPSPAM AI — message classifier workspace (index page) */
"use strict";

(function () {
  const SAMPLES = {
    prize:
      "WINNER!! You have been selected to receive a 900 pound prize reward. Call 09061701461 now. Claim code KL341. Valid 12 hours only.",
    phish:
      "URGENT! Your account has been suspended. Verify your details at http://secure-bank-login.co now or lose access.",
    dinner:
      "Hey, are we still on for dinner tonight? I'll be about 20 minutes late, start without me.",
    notes:
      "Can you send me the notes from yesterday's lecture? I missed the last half hour.",
  };

  const els = {};
  let lastResult = null;
  let inFlight = false;
  // True only once /api/health confirms the model is loaded — the classify
  // button must never be enabled while the model is unavailable.
  let modelReady = false;
  const session = { scanned: 0, spam: 0, ham: 0, latencySum: 0, log: [] };

  function $(id) {
    return document.getElementById(id);
  }

  function pct(x) {
    return (x * 100).toFixed(1) + "%";
  }

  function truncate(s, n) {
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  }

  function showError(msg) {
    els.errorBanner.textContent = msg;
    els.errorBanner.hidden = false;
  }

  function clearError() {
    els.errorBanner.hidden = true;
    els.errorBanner.textContent = "";
  }

  function detailFrom(body) {
    if (!body) return "Unknown error";
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail)) {
      return body.detail
        .map((d) => (d.msg ? d.msg + (d.loc ? " (" + d.loc.join(".") + ")" : "") : String(d)))
        .join("; ");
    }
    return "Unexpected server response";
  }

  function updateMeta() {
    const text = els.input.value;
    const letters = (text.match(/[A-Za-z]/g) || []).length;
    const upper = (text.match(/[A-Z]/g) || []).length;
    const links = (text.match(/https?:\/\/\S+|www\.\S+/g) || []).length;
    const digits = (text.match(/\d/g) || []).length;
    const caps = letters ? Math.round((100 * upper) / letters) : 0;

    els.mChars.textContent = String(text.length);
    els.mWords.textContent = String(text.trim() ? text.trim().split(/\s+/).length : 0);
    els.mLinks.textContent = String(links);
    els.mLinks.classList.toggle("hot", links >= 1);
    els.mDigits.textContent = String(digits);
    els.mDigits.classList.toggle("hot", digits >= 8);
    els.mCaps.textContent = caps + "%";
    els.mCaps.classList.toggle("hot", caps >= 40);
  }

  function renderModelStats(h) {
    const m = h.metrics || {};
    if (els.sAcc && m.test_accuracy != null) els.sAcc.textContent = (m.test_accuracy * 100).toFixed(2) + "%";
    if (els.sTest && m.test_rows != null) els.sTest.textContent = m.test_rows.toLocaleString();
    if (els.sData && m.dataset_rows != null) els.sData.textContent = m.dataset_rows.toLocaleString();
    if (els.sSplit && m.dataset_spam != null && m.dataset_ham != null) {
      els.sSplit.textContent = m.dataset_spam.toLocaleString() + " / " + m.dataset_ham.toLocaleString();
    }
    if (els.modelNote && m.source) els.modelNote.textContent = m.source + " — held-out metrics, not live accuracy.";
  }

  async function loadHealth() {
    try {
      const res = await fetch("/api/health");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const h = await res.json();
      Dipspam.setPill("api", "ok", "API online");
      if (h.model_loaded) {
        modelReady = true;
        Dipspam.setPill("model", "ok", "Model loaded");
        els.classifyBtn.disabled = false;
        renderModelStats(h);
      } else {
        modelReady = false;
        Dipspam.setPill("model", "bad", "Model unavailable");
        els.classifyBtn.disabled = true;
        showError("Model unavailable on the server: " + (h.error || "unknown error"));
      }
    } catch (err) {
      modelReady = false;
      Dipspam.setPill("api", "bad", "API offline");
      Dipspam.setPill("model", "bad", "Model unknown");
      els.classifyBtn.disabled = true;
      showError("Cannot reach the API (" + err.message + "). Is the server running?");
    }
  }

  async function classify() {
    if (inFlight) return;
    if (!modelReady) {
      showError(
        "The model is not ready yet — classification is disabled until the server reports it loaded."
      );
      return;
    }
    const message = els.input.value.trim();
    if (!message) {
      showError("Empty input — type or paste a message first.");
      return;
    }

    inFlight = true;
    clearError();
    els.classifyBtn.disabled = true;
    els.classifyBtn.classList.add("loading");
    els.classifyBtn.setAttribute("aria-busy", "true");
    els.classifyBtnText.textContent = "Analyzing…";

    try {
      const res = await fetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message,
          threshold: parseFloat(els.threshold.value),
          explain: true,
        }),
      });

      let body = null;
      try {
        body = await res.json();
      } catch (_) {
        /* non-JSON */
      }

      if (!res.ok) {
        showError("Request failed (HTTP " + res.status + "): " + detailFrom(body));
        return;
      }

      lastResult = body;
      renderResult(body, message, true);
      bumpSession(body, message);
      persistHistory(body, message);
    } catch (err) {
      showError("Network error: " + err.message);
    } finally {
      inFlight = false;
      // Never re-enable while the model is unavailable — only the health
      // check may turn the button back on.
      els.classifyBtn.disabled = !modelReady;
      els.classifyBtn.classList.remove("loading");
      els.classifyBtn.setAttribute("aria-busy", "false");
      els.classifyBtnText.textContent = "Classify";
    }
  }

  function persistHistory(result, message) {
    Dipspam.pushHistory({
      id: Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      ts: new Date().toISOString(),
      message: message.slice(0, 500),
      is_spam: result.is_spam,
      label: result.label,
      confidence: result.confidence,
      p_spam: result.probabilities.spam,
      p_ham: result.probabilities.ham,
      threshold: result.threshold,
      latency_ms: result.latency_ms,
    });
  }

  function renderResult(result, message, animate) {
    els.resultEmpty.hidden = true;
    els.resultBody.hidden = false;
    if (animate) {
      els.resultBody.style.animation = "none";
      void els.resultBody.offsetHeight;
      els.resultBody.style.animation = "";
    }
    renderVerdict(result);
    renderSignals(result.signals);
    renderHeat(message, result.signals);
  }

  function renderVerdict(result) {
    const thr = parseFloat(els.threshold.value);
    const pSpam = result.probabilities.spam;
    const isSpam = pSpam >= thr;
    const confidence = isSpam ? pSpam : 1 - pSpam;

    els.verdictCard.classList.toggle("is-spam", isSpam);
    els.verdictCard.classList.toggle("is-ham", !isSpam);
    els.verdictWord.textContent = isSpam ? "SPAM" : "NOT SPAM";
    els.verdictSub.textContent = isSpam ? "Flagged — at or above threshold" : "Clear — below threshold";
    els.confBig.textContent = pct(confidence);

    els.barHam.style.width = pct(1 - pSpam);
    els.barSpam.style.width = pct(pSpam);
    els.pctHam.textContent = pct(1 - pSpam);
    els.pctSpam.textContent = pct(pSpam);
    els.barTick.style.left = thr * 100 + "%";

    els.metaLatency.textContent = String(result.latency_ms);
    els.metaThreshold.textContent = thr.toFixed(2);
    els.metaModel.textContent = result.model;
  }

  function renderSignals(signals) {
    if (!signals || (!signals.spam.length && !signals.ham.length)) {
      els.signals.hidden = true;
      return;
    }
    els.signals.hidden = false;
    fillChips(els.sigSpam, signals.spam, "spam");
    fillChips(els.sigHam, signals.ham, "ham");
  }

  function fillChips(container, items, kind) {
    container.textContent = "";
    if (!items.length) {
      const none = document.createElement("span");
      none.className = "sig-none";
      none.textContent = "none";
      container.appendChild(none);
      return;
    }
    items.forEach(([token, value]) => {
      const chip = document.createElement("span");
      chip.className = "sig-chip " + kind;
      const t = document.createElement("span");
      t.textContent = token;
      const v = document.createElement("i");
      v.textContent = (value > 0 ? "+" : "") + Number(value).toFixed(2);
      chip.appendChild(t);
      chip.appendChild(v);
      container.appendChild(chip);
    });
  }

  function renderHeat(message, signals) {
    const map = new Map();
    if (signals) {
      [...signals.spam, ...signals.ham].forEach(([token, value]) => {
        if (!/\s/.test(token)) map.set(token.toLowerCase(), value);
      });
    }
    if (!map.size) {
      els.heatBlock.hidden = true;
      return;
    }
    const maxAbs = Math.max(...[...map.values()].map(Math.abs), 1e-9);
    els.heatBlock.hidden = false;
    els.heatMsg.textContent = "";

    const shown = message.length > 700 ? message.slice(0, 700) + "…" : message;
    const parts = shown.split(/(\w+)/);
    parts.forEach((part) => {
      const value = map.get(part.toLowerCase());
      if (value === undefined || !part) {
        els.heatMsg.appendChild(document.createTextNode(part));
        return;
      }
      const span = document.createElement("span");
      span.className = "hl " + (value > 0 ? "hl-spam" : "hl-ham");
      const alpha = 0.14 + 0.46 * Math.min(Math.abs(value) / maxAbs, 1);
      span.style.backgroundColor =
        value > 0
          ? "rgba(244,63,94," + alpha.toFixed(2) + ")"
          : "rgba(16,185,129," + alpha.toFixed(2) + ")";
      span.textContent = part;
      els.heatMsg.appendChild(span);
    });
  }

  function bumpSession(result, message) {
    session.scanned += 1;
    if (result.is_spam) session.spam += 1;
    else session.ham += 1;
    session.latencySum += result.latency_ms;

    session.log.unshift({
      tag: result.is_spam ? "SPAM" : "HAM",
      kind: result.is_spam ? "spam" : "ham",
      pct: Math.round(result.confidence * 100),
      text: message,
    });
    session.log.length = Math.min(session.log.length, 5);

    els.sScanned.textContent = String(session.scanned);
    els.sSpam.textContent = String(session.spam);
    els.sHam.textContent = String(session.ham);
    els.sAvg.textContent = (session.latencySum / session.scanned).toFixed(1) + " ms";

    els.sessionLog.textContent = "";
    session.log.forEach((entry) => {
      const li = document.createElement("li");
      const tag = document.createElement("span");
      tag.className = "tag " + entry.kind;
      tag.textContent = entry.tag;
      const p = document.createElement("span");
      p.className = "pct";
      p.textContent = entry.pct + "%";
      const txt = document.createElement("span");
      txt.className = "txt";
      txt.textContent = truncate(entry.text, 60);
      txt.title = entry.text;
      li.appendChild(tag);
      li.appendChild(p);
      li.appendChild(txt);
      els.sessionLog.appendChild(li);
    });
  }

  function clearAll() {
    els.input.value = "";
    lastResult = null;
    els.resultBody.hidden = true;
    els.resultEmpty.hidden = false;
    clearError();
    updateMeta();
    els.input.focus();
  }

  function wire() {
    els.input = $("message-input");
    els.threshold = $("threshold");
    els.thresholdVal = $("threshold-val");
    els.classifyBtn = $("classify-btn");
    els.classifyBtnText = $("classify-btn-text");
    els.clearBtn = $("clear-btn");
    els.errorBanner = $("error-banner");
    els.resultEmpty = $("result-empty");
    els.resultBody = $("result-body");
    els.verdictCard = $("verdict-card");
    els.verdictWord = $("verdict-word");
    els.verdictSub = $("verdict-sub");
    els.confBig = $("conf-big");
    els.barHam = $("bar-ham");
    els.barSpam = $("bar-spam");
    els.barTick = $("bar-tick");
    els.pctHam = $("pct-ham");
    els.pctSpam = $("pct-spam");
    els.metaLatency = $("meta-latency");
    els.metaThreshold = $("meta-threshold");
    els.metaModel = $("meta-model");
    els.signals = $("signals");
    els.sigSpam = $("sig-spam");
    els.sigHam = $("sig-ham");
    els.heatBlock = $("heat-block");
    els.heatMsg = $("heat-msg");
    els.mChars = $("m-chars");
    els.mWords = $("m-words");
    els.mLinks = $("m-links");
    els.mDigits = $("m-digits");
    els.mCaps = $("m-caps");
    els.sAcc = $("s-acc");
    els.sTest = $("s-test");
    els.sData = $("s-data");
    els.sSplit = $("s-split");
    els.modelNote = $("model-note");
    els.sScanned = $("s-scanned");
    els.sSpam = $("s-spam");
    els.sHam = $("s-ham");
    els.sAvg = $("s-avg");
    els.sessionLog = $("session-log");

    els.input.addEventListener("input", updateMeta);
    els.classifyBtn.addEventListener("click", classify);
    els.clearBtn.addEventListener("click", clearAll);

    els.input.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") classify();
    });

    els.threshold.addEventListener("input", () => {
      const v = parseFloat(els.threshold.value);
      els.thresholdVal.textContent = v.toFixed(2);
      if (lastResult) renderVerdict(lastResult);
    });

    document.querySelectorAll(".chip[data-sample]").forEach((chip) => {
      chip.addEventListener("click", () => {
        els.input.value = SAMPLES[chip.dataset.sample] || "";
        updateMeta();
        clearError();
        classify();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    // markActiveNav only — the health check below is this page's own
    // (initCommon would fetch /api/health a second time).
    Dipspam.markActiveNav("home");
    wire();
    updateMeta();
    loadHealth();
  });
})();

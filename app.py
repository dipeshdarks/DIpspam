# DIPSPAM // real-time message classifier -- Backland UI
# Run AFTER `dipspam` (your trained sklearn pipeline) exists in the notebook.

import html as _h
import math
import re
import time
from datetime import datetime

import numpy as np
import ipywidgets as widgets
from IPython.display import display, HTML

try:
    dipspam
except NameError:
    raise NameError("`dipspam` not found. Train or load the model first, then run this cell.")

ACID, CYAN = "#E8FF3C", "#4de8ff"

# ------------------------------------------------------------------ CSS
CSS = """
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700;800&display=swap');
.dip{--acid:#E8FF3C;--cy:#4de8ff;--line:#232323;--dim:#7d7d7d;
  font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  color:#e8e8e8;background:#0a0a0a;border:1px solid #232323;width:100%;max-width:900px;box-sizing:border-box}
.dip *{box-sizing:border-box}
.dip .widget-html-content,.dip .widget-label,.dip .widget-readout{font-family:inherit !important;color:inherit;line-height:1.4}
.dip .widget-label,.dip .widget-readout{color:#7d7d7d !important;font-size:10px !important;letter-spacing:.18em;text-transform:uppercase}
.dip .widget-readout{color:#E8FF3C !important;font-weight:700}
.dip .lab{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:#7d7d7d}

/* header */
.dip .hd{display:flex;align-items:center;gap:16px;padding:14px 18px;border-bottom:1px solid #232323;flex-wrap:wrap}
.dip .logo{font-weight:800;font-size:16px;letter-spacing:.22em;display:flex;align-items:center;gap:10px}
.dip .sq{width:9px;height:9px;background:#E8FF3C;display:inline-block;animation:dippulse 1.8s ease-in-out infinite}
@keyframes dippulse{0%,100%{opacity:1}50%{opacity:.25}}
.dip .sub{font-size:10px;letter-spacing:.22em;color:#7d7d7d;flex:1}
.dip .chipm{font-size:10px;letter-spacing:.14em;color:#4de8ff;border:1px solid #1d4a52;padding:4px 9px}

/* sections */
.dip .dip-sec{padding:16px 18px;border-bottom:1px solid #232323}
.dip .dip-row{display:flex;flex-direction:row;flex-wrap:wrap;gap:8px;align-items:center}

/* textarea */
.dip textarea{background:#080808 !important;color:#e8e8e8 !important;border:1px solid #2a2a2a !important;border-radius:0 !important;
  font-family:inherit !important;font-size:13px !important;line-height:1.65 !important;padding:12px !important;caret-color:#E8FF3C;resize:vertical}
.dip textarea::placeholder{color:#444}
.dip textarea:focus{border-color:#E8FF3C !important;outline:none !important;box-shadow:none !important}

/* buttons */
.dip button{border-radius:0 !important;font-family:inherit !important;text-transform:uppercase;letter-spacing:.14em;font-size:11px !important;
  font-weight:700 !important;box-shadow:none !important;border:1px solid #2e2e2e !important;background:#0f0f0f !important;color:#cfcfcf !important;
  transition:border-color .12s,color .12s,background .12s}
.dip button:hover{border-color:#E8FF3C !important;color:#E8FF3C !important}
.dip .dip-primary{background:#E8FF3C !important;color:#000 !important;border-color:#E8FF3C !important}
.dip .dip-primary:hover{background:#f4ff8a !important;color:#000 !important}
.dip .dip-live.mod-active,.dip .dip-live.mod-active:hover{background:#4de8ff !important;color:#000 !important;border-color:#4de8ff !important}
.dip .dip-chip{background:transparent !important;border:1px dashed #333 !important;color:#8a8a8a !important;font-size:10px !important;letter-spacing:.12em}
.dip .dip-chip:hover{border-style:solid !important;border-color:#4de8ff !important;color:#4de8ff !important}

/* slider */
.dip .ui-slider,.dip .noUi-target{background:#1c1c1c !important;border:0 !important;border-radius:0 !important;box-shadow:none !important}
.dip .ui-slider-handle,.dip .noUi-handle{background:#E8FF3C !important;border:0 !important;border-radius:0 !important;box-shadow:none !important}
.dip .ui-slider-range,.dip .noUi-connect{background:#E8FF3C !important}

/* meta strip under input */
.dip .meta{display:flex;gap:18px;flex-wrap:wrap;font-size:10px;letter-spacing:.16em;color:#5f5f5f;padding:8px 2px 2px}
.dip .meta b{color:#bdbdbd;font-weight:700;margin-left:6px}
.dip .meta b.hot{color:#E8FF3C}

/* result */
.dip .empty{padding:34px 18px;color:#5a5a5a;font-size:11px;letter-spacing:.2em;text-transform:uppercase;border-bottom:1px solid #232323}
.dip .empty:after{content:"_";color:#E8FF3C;animation:dipblink 1s steps(1) infinite}
@keyframes dipblink{50%{opacity:0}}
.dip .warn{padding:22px 18px;color:#E8FF3C;font-size:11px;letter-spacing:.16em;text-transform:uppercase;border-bottom:1px solid #232323}
.dip .res{padding:18px;border-bottom:1px solid #232323}
.dip .v{display:flex;justify-content:space-between;align-items:stretch;gap:16px;border:1px solid #232323;border-left:4px solid var(--c);padding:16px 20px;background:#0d0d0d;flex-wrap:wrap}
.dip .vt{font-size:54px;font-weight:800;letter-spacing:-.02em;line-height:1;color:var(--c);margin:8px 0 8px}
.dip .vs{font-size:10px;letter-spacing:.2em;color:#8a8a8a}
.dip .vr{text-align:right;display:flex;flex-direction:column;justify-content:flex-end}
.dip .big{font-size:40px;font-weight:700;line-height:1;color:#e8e8e8}
.dip .big small{font-size:16px;color:#7d7d7d;margin-left:2px}
.dip .anim .vt{animation:dipin .45s cubic-bezier(.2,.8,.2,1)}
@keyframes dipin{0%{opacity:0;transform:translateX(-10px)}100%{opacity:1;transform:none}}

.dip .bars{margin:18px 0 4px}
.dip .brow{display:grid;grid-template-columns:54px 1fr 64px;gap:12px;align-items:center;margin-bottom:10px}
.dip .brow .lab{color:#9a9a9a}
.dip .track{position:relative;height:10px;background:#161616;border:1px solid #232323}
.dip .fill{height:100%}
.dip .anim .fill{animation:dipgrow .8s cubic-bezier(.2,.8,.2,1)}
@keyframes dipgrow{from{width:0}}
.dip .tick{position:absolute;top:-5px;bottom:-5px;width:2px;background:#fff}
.dip .tick:after{content:"T";position:absolute;top:-13px;left:-3px;font-size:8px;color:#fff;letter-spacing:0}
.dip .pct{text-align:right;font-size:12px;font-weight:700}

.dip .cells{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;background:#232323;border:1px solid #232323;margin:16px 0}
.dip .cell{background:#0a0a0a;padding:10px 14px}
.dip .cell .n{font-size:15px;font-weight:700;margin-top:4px}

.dip .sec{margin-top:18px}
.dip .sigrow{display:flex;gap:14px;align-items:flex-start;margin-top:10px}
.dip .sigl{min-width:64px;font-size:10px;letter-spacing:.18em;font-weight:800;color:var(--c);padding-top:5px}
.dip .chip{display:inline-flex;gap:8px;border:1px solid var(--c);padding:3px 9px;margin:0 6px 6px 0;font-size:11px}
.dip .chip i{font-style:normal;color:var(--c);font-weight:700}
.dip .none{color:#4a4a4a;font-size:11px;padding-top:4px;display:inline-block}
.dip .msg{margin-top:10px;padding:14px;border:1px solid #232323;background:#080808;font-size:13px;line-height:1.9;color:#cfcfcf;word-break:break-word}
.dip .hl{padding:2px 3px;color:#fff}

/* stats + log */
.dip .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:#232323;border:1px solid #232323}
.dip .stat{background:#0a0a0a;padding:10px 14px}
.dip .stat .n{font-size:20px;font-weight:700;margin-top:4px}
.dip .loghd{margin:18px 0 6px}
.dip .hrow{display:grid;grid-template-columns:68px 54px 56px 1fr;gap:10px;font-size:11px;padding:8px 0;border-bottom:1px solid #1a1a1a;align-items:center}
.dip .hrow .t{color:#5f5f5f}
.dip .hrow .tag{font-weight:800;letter-spacing:.12em}
.dip .hrow .x{color:#9a9a9a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dip .nolog{color:#4a4a4a;font-size:11px;letter-spacing:.12em;padding:8px 0}

.dip .ft{display:flex;justify-content:space-between;padding:10px 18px;font-size:10px;letter-spacing:.2em;color:#4a4a4a;flex-wrap:wrap;gap:8px}
@media(max-width:560px){.dip .vt{font-size:40px}.dip .stats{grid-template-columns:repeat(2,1fr)}.dip .cells{grid-template-columns:1fr}}
"""

# ------------------------------------------------------------------ model adapters
def _get_classes():
    c = getattr(dipspam, "classes_", None)
    if c is None:
        c = dipspam[-1].classes_
    return list(c)


CLASSES = _get_classes()
SPAM_IDX = next((i for i, c in enumerate(CLASSES) if str(c).lower() in ("spam", "1", "true")), len(CLASSES) - 1)
HAM_IDX = 1 - SPAM_IDX if len(CLASSES) == 2 else 0


def _p_spam(text):
    if hasattr(dipspam, "predict_proba"):
        return float(dipspam.predict_proba([text])[0][SPAM_IDX])
    d = float(dipspam.decision_function([text])[0])  # fallback for margin-only models
    p1 = 1 / (1 + math.exp(-d))
    return p1 if SPAM_IDX == 1 else 1 - p1


def _explain(text):
    """Per-token log-odds contribution toward SPAM. Works for linear / NB pipelines; returns None otherwise."""
    try:
        final, pre = dipspam[-1], dipspam[:-1]
        X = pre.transform([text])
        if not hasattr(X, "tocoo"):
            return None
        X = X.tocoo()
        try:
            names = pre.get_feature_names_out()
        except Exception:
            names = None
            for _, step in reversed(pre.steps):
                if hasattr(step, "get_feature_names_out"):
                    names = step.get_feature_names_out()
                    break
        if names is None:
            return None
        if hasattr(final, "coef_"):
            coef = np.asarray(final.coef_)
            w = (coef[0] if SPAM_IDX == 1 else -coef[0]) if coef.shape[0] == 1 else coef[SPAM_IDX]
        elif hasattr(final, "feature_log_prob_"):
            lp = np.asarray(final.feature_log_prob_)
            w = lp[SPAM_IDX] - lp[HAM_IDX]
        else:
            return None
        out = {}
        for j, v in zip(X.col, X.data):
            out[str(names[j])] = out.get(str(names[j]), 0.0) + float(v) * float(w[j])
        items = [(n, c) for n, c in out.items() if abs(c) > 1e-9]
        items.sort(key=lambda kv: -abs(kv[1]))
        return items
    except Exception:
        return None


def _analyze(text):
    t0 = time.perf_counter()
    p = _p_spam(text)
    contribs = _explain(text)
    return {"text": text, "p": p, "ms": (time.perf_counter() - t0) * 1000, "contribs": contribs}


# ------------------------------------------------------------------ renderers
def _signals_html(contribs):
    if not contribs:
        return ""
    sp = [(n, c) for n, c in contribs if c > 0][:6]
    hm = [(n, c) for n, c in contribs if c < 0][:6]

    def chips(items, col):
        return "".join(
            f"<span class='chip' style='--c:{col}'>{_h.escape(n)}<i>{c:+.2f}</i></span>" for n, c in items
        ) or "<span class='none'>none</span>"

    return (
        "<div class='sec'><div class='lab'>TOP SIGNALS // LOG-ODDS CONTRIBUTION</div>"
        f"<div class='sigrow'><div class='sigl' style='--c:{ACID}'>SPAM &uarr;</div><div>{chips(sp, ACID)}</div></div>"
        f"<div class='sigrow'><div class='sigl' style='--c:{CYAN}'>HAM &uarr;</div><div>{chips(hm, CYAN)}</div></div></div>"
    )


def _highlight_html(text, contribs):
    if not contribs:
        return ""
    m = {n.lower(): c for n, c in contribs if " " not in n}
    if not m:
        return ""
    mx = max(abs(c) for c in m.values()) or 1.0
    shown = text[:700] + ("..." if len(text) > 700 else "")
    out = []
    for part in re.split(r"(\w+)", shown):
        e = _h.escape(part).replace("\n", "<br>")
        c = m.get(part.lower()) if re.fullmatch(r"\w+", part or "") else None
        if c is not None:
            col = "232,255,60" if c > 0 else "77,232,255"
            a = 0.14 + 0.46 * min(abs(c) / mx, 1.0)
            e = f"<span class='hl' style='background:rgba({col},{a:.2f})'>{e}</span>"
        out.append(e)
    return (
        "<div class='sec'><div class='lab'>MESSAGE // TOKEN HEAT</div>"
        f"<div class='msg'>{''.join(out)}</div></div>"
    )


def _result_html(r, thr, animate):
    p = r["p"]
    spam = p >= thr
    col = ACID if spam else CYAN
    word = "SPAM" if spam else "HAM"
    sub = "FLAGGED // ABOVE THRESHOLD" if spam else "CLEAR // BELOW THRESHOLD"
    ham_w, spam_w = max((1 - p) * 100, 0.4), max(p * 100, 0.4)
    return f"""
<div class='res {"anim" if animate else ""}'>
  <div class='v' style='--c:{col}'>
    <div><div class='lab'>VERDICT</div><div class='vt'>{word}</div><div class='vs'>{sub}</div></div>
    <div class='vr'><div class='big'>{p*100:.1f}<small>%</small></div><div class='lab' style='margin-top:6px'>P(SPAM)</div></div>
  </div>
  <div class='bars'>
    <div class='brow'><span class='lab'>HAM</span><div class='track'><div class='fill' style='width:{ham_w:.1f}%;background:{CYAN}'></div></div><span class='pct' style='color:{CYAN}'>{(1-p)*100:.1f}%</span></div>
    <div class='brow'><span class='lab'>SPAM</span><div class='track'><div class='fill' style='width:{spam_w:.1f}%;background:{ACID}'></div><div class='tick' style='left:{thr*100:.1f}%'></div></div><span class='pct' style='color:{ACID}'>{p*100:.1f}%</span></div>
  </div>
  <div class='cells'>
    <div class='cell'><div class='lab'>THRESHOLD</div><div class='n'>{thr:.2f}</div></div>
    <div class='cell'><div class='lab'>MARGIN</div><div class='n' style='color:{col}'>{(p-thr)*100:+.1f} pts</div></div>
    <div class='cell'><div class='lab'>LATENCY</div><div class='n'>{r["ms"]:.1f} ms</div></div>
  </div>
  {_signals_html(r["contribs"])}
  {_highlight_html(r["text"], r["contribs"])}
</div>"""


def _counter_html(text):
    words = len(text.split())
    links = len(re.findall(r"https?://\S+|www\.\S+", text))
    digits = sum(ch.isdigit() for ch in text)
    letters = [ch for ch in text if ch.isalpha()]
    caps = (100 * sum(ch.isupper() for ch in letters) / len(letters)) if letters else 0
    hot = lambda v, lim: "hot" if v >= lim else ""
    return (
        "<div class='meta'>"
        f"<span>CHARS<b>{len(text)}</b></span><span>WORDS<b>{words}</b></span>"
        f"<span>LINKS<b class='{hot(links, 1)}'>{links}</b></span>"
        f"<span>DIGITS<b class='{hot(digits, 8)}'>{digits}</b></span>"
        f"<span>CAPS<b class='{hot(caps, 40)}'>{caps:.0f}%</b></span></div>"
    )


# ------------------------------------------------------------------ state
log, tally, _last = [], {"n": 0, "spam": 0, "ham": 0, "ms": 0.0}, {"r": None}


def _side_html():
    avg = tally["ms"] / tally["n"] if tally["n"] else 0
    rows = ""
    for e in log:
        c = ACID if e["spam"] else CYAN
        rows += (
            f"<div class='hrow'><span class='t'>{e['t']}</span>"
            f"<span class='tag' style='color:{c}'>{'SPAM' if e['spam'] else 'HAM'}</span>"
            f"<span style='color:{c}'>{e['p']*100:.0f}%</span>"
            f"<span class='x'>{_h.escape(e['text'][:90])}</span></div>"
        )
    rows = rows or "<div class='nolog'>NO ENTRIES</div>"
    return (
        "<div class='stats'>"
        f"<div class='stat'><div class='lab'>SCANNED</div><div class='n'>{tally['n']}</div></div>"
        f"<div class='stat'><div class='lab'>SPAM</div><div class='n' style='color:{ACID}'>{tally['spam']}</div></div>"
        f"<div class='stat'><div class='lab'>HAM</div><div class='n' style='color:{CYAN}'>{tally['ham']}</div></div>"
        f"<div class='stat'><div class='lab'>AVG LATENCY</div><div class='n'>{avg:.1f}<span style='font-size:11px;color:#7d7d7d'> ms</span></div></div>"
        "</div>"
        f"<div class='loghd lab'>SESSION LOG // LAST {len(log)}</div>{rows}"
    )


EMPTY = "<div class='empty'>Awaiting input</div>"

# ------------------------------------------------------------------ widgets
try:
    _mname = type(dipspam[-1]).__name__
except Exception:
    _mname = type(dipspam).__name__

header = widgets.HTML(
    f"<div class='hd'><div class='logo'><span class='sq'></span>DIPSPAM</div>"
    f"<div class='sub'>REAL-TIME MESSAGE CLASSIFIER</div>"
    f"<div class='chipm'>MODEL // {_h.escape(_mname.upper())}</div></div>"
)

in_label = widgets.HTML("<div class='lab' style='margin-bottom:8px'>INPUT // MESSAGE</div>")
entry = widgets.Textarea(
    placeholder="Type or paste a message...",
    continuous_update=True,
    layout=widgets.Layout(width="100%", height="120px"),
)
counter = widgets.HTML(_counter_html(""))

run_btn = widgets.Button(description="CLASSIFY", layout=widgets.Layout(width="130px", height="36px"))
run_btn.add_class("dip-primary")
run_btn.style.button_color, run_btn.style.text_color = ACID, "#000000"
clear_btn = widgets.Button(description="CLEAR", layout=widgets.Layout(width="90px", height="36px"))
live = widgets.ToggleButton(value=False, description="LIVE OFF", layout=widgets.Layout(width="110px", height="36px"))
live.add_class("dip-live")

SAMPLES = {
    "PRIZE SCAM": "WINNER!! You have been selected to receive a 900 pound prize reward. Call 09061701461 now. Claim code KL341. Valid 12 hours only.",
    "PHISHING": "URGENT! Your account has been suspended. Verify your details at http://secure-bank-login.co now or lose access.",
    "DINNER": "Hey, are we still on for dinner tonight? I'll be about 20 minutes late, start without me.",
    "NOTES": "Can you send me the notes from yesterday's lecture? I missed the last half hour.",
}
sample_btns = []
for _name, _txt in SAMPLES.items():
    b = widgets.Button(description=_name, layout=widgets.Layout(width="auto", height="28px"))
    b.add_class("dip-chip")
    b._dip_text = _txt
    sample_btns.append(b)

thr = widgets.FloatSlider(
    value=0.5, min=0.05, max=0.95, step=0.01, description="THRESHOLD",
    readout_format=".2f", continuous_update=False,
    style={"description_width": "100px"}, layout=widgets.Layout(width="100%"),
)
thr_hint = widgets.HTML("<div class='lab' style='margin-top:4px'>P(SPAM) &ge; THRESHOLD &rarr; SPAM</div>")

result = widgets.HTML(EMPTY, layout=widgets.Layout(width="100%"))
side = widgets.HTML(_side_html())
reset_btn = widgets.Button(description="RESET LOG", layout=widgets.Layout(width="120px", height="30px"))
footer = widgets.HTML("<div class='ft'><span>DIPSPAM // DIPDARKS</span><span>CLASSIFY / EXPLAIN / LOG</span></div>")


# ------------------------------------------------------------------ handlers
def run(_=None, log_it=True, animate=True):
    text = entry.value.strip()
    if not text:
        _last["r"] = None
        result.value = "<div class='warn'>Empty input // type or paste a message</div>"
        return
    try:
        r = _analyze(text)
    except Exception as e:
        result.value = f"<div class='warn'>Model error // {_h.escape(type(e).__name__)}: {_h.escape(str(e))}</div>"
        return
    _last["r"] = r
    result.value = _result_html(r, thr.value, animate)
    if log_it:
        spam = r["p"] >= thr.value
        log.insert(0, {"t": datetime.now().strftime("%H:%M:%S"), "spam": spam, "p": r["p"], "text": text})
        del log[6:]
        tally["n"] += 1
        tally["spam" if spam else "ham"] += 1
        tally["ms"] += r["ms"]
        side.value = _side_html()


def on_text(change):
    counter.value = _counter_html(change["new"])
    if live.value:
        run(log_it=False, animate=False)


def on_live(change):
    live.description = "LIVE ON" if change["new"] else "LIVE OFF"
    if change["new"] and entry.value.strip():
        run(log_it=False, animate=False)


def on_thr(change):
    if _last["r"] is not None:
        result.value = _result_html(_last["r"], change["new"], False)


def on_clear(_):
    entry.value = ""
    _last["r"] = None
    result.value = EMPTY


def on_reset(_):
    log.clear()
    tally.update(n=0, spam=0, ham=0, ms=0.0)
    side.value = _side_html()


def on_sample(btn):
    entry.value = btn._dip_text
    run()


entry.observe(on_text, names="value")
live.observe(on_live, names="value")
thr.observe(on_thr, names="value")
run_btn.on_click(run)
clear_btn.on_click(on_clear)
reset_btn.on_click(on_reset)
for _b in sample_btns:
    _b.on_click(on_sample)

# ------------------------------------------------------------------ layout
def _sec(children):
    box = widgets.VBox(children, layout=widgets.Layout(width="100%"))
    box.add_class("dip-sec")
    return box


def _row(children):
    box = widgets.HBox(children)
    box.add_class("dip-row")
    return box


samples_lab = widgets.HTML("<div class='lab' style='margin:14px 0 8px'>SAMPLES</div>")

ui = widgets.VBox(
    [
        header,
        _sec([in_label, entry, counter, _row([run_btn, clear_btn, live]), samples_lab, _row(sample_btns)]),
        _sec([thr, thr_hint]),
        result,
        _sec([side, widgets.HTML("<div style='height:10px'></div>"), reset_btn]),
        footer,
    ],
    layout=widgets.Layout(width="100%"),
)
ui.add_class("dip")

display(HTML(f"<style>{CSS}</style>"))
display(ui)
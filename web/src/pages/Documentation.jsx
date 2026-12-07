import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Check, Github, Menu, X } from "lucide-react";
import useSeo, { SITE } from "../lib/seo.js";
import { DATASET, MODEL, REPO } from "../lib/constants.js";
import { formatInt } from "../lib/format.js";
import CodeBlock from "../components/CodeBlock.jsx";
import { Callout, PageHeader } from "../components/Ui.jsx";

const SECTIONS = [
  ["overview", "1. Project Overview"],
  ["features", "2. Features"],
  ["stack", "3. Technology Stack"],
  ["architecture", "4. Project Architecture"],
  ["dataset", "5. Dataset Information"],
  ["preprocessing", "6. Data Preprocessing"],
  ["tfidf", "7. TF-IDF Vectorization"],
  ["nb", "8. Multinomial Naive Bayes"],
  ["evaluation", "9. Model Evaluation"],
  ["fastapi", "10. FastAPI Backend"],
  ["node", "11. Node.js Integration"],
  ["react", "12. React.js Frontend"],
  ["api", "13. API Endpoints"],
  ["install", "14. Local Installation"],
  ["deploy", "15. Deployment"],
  ["github", "16. GitHub Repository"],
];

const SNIPPETS = {
  health: `curl http://127.0.0.1:8000/api/health

{
  "status": "ok",
  "model_loaded": true,
  "classes": ["ham", "spam"],
  "default_threshold": 0.5,
  "load_ms": 1234.5
}`,
  predict: `curl -X POST http://127.0.0.1:3001/api/predict \\
  -H "Content-Type: application/json" \\
  -d '{"message": "Congratulations! You won a free prize.",
       "threshold": 0.5, "explain": true}'

{
  "prediction": "Spam",
  "label": "spam",
  "confidence": 0.9893,
  "probabilities": { "ham": 0.0107, "spam": 0.9893 },
  "is_spam": true,
  "threshold": 0.5,
  "latency_ms": 4.2,
  "signals": { "spam": [["winner", 3.12], ["prize", 2.41]],
               "ham": [["dinner", -1.08]] },
  "model": "MultinomialNB+TF-IDF"
}`,
  metrics: `curl http://127.0.0.1:8000/api/metrics
# → ml/model/evaluation.json (confusion matrix, ROC, PR curves)`,
  setup: `# 1. Python ML service (Python 3.10+)
python -m venv .venv
.venv\\Scripts\\activate          # Windows
# source .venv/bin/activate       # macOS / Linux
pip install -r ml/requirements.txt

# 2. Node integration layer + React frontend
npm --prefix web install

# 3. run everything (ml : 8000, api : 3001, web : 5173)
npm install && npm run dev`,
  dev: `# terminals, if you prefer them separate
npm run dev:ml      # uvicorn index:app --port 8000 --app-dir ml
npm run dev:api     # Express integration layer on :3001
npm run dev:web     # Vite dev server on :5173 (proxies /api → :3001)`,
  build: `npm run build      # web/ → web/dist
npm run lint       # eslint
node scripts/test-api.mjs   # end-to-end API tests`,
  vercel: `# Vercel Services layout (vercel.json)
services:
  web:  root: web/   → React build + Express /api/*
  ml:   root: ml/    → FastAPI + dipspam_model.joblib

# deploy
vercel login
vercel --prod --yes`,
  tree: `DIpspam/
├── ml/
│   ├── index.py                    # FastAPI: /api/health /api/predict /api/metrics
│   ├── requirements.txt
│   └── model/
│       ├── dipspam_model.joblib     # trained pipeline (unchanged)
│       └── evaluation.json          # real test-set evaluation artifacts
├── web/
│   ├── api/                         # Vercel Node function entries
│   ├── server/                      # Express integration layer (BFF)
│   ├── src/                         # React app (pages, components, lib)
│   ├── public/                      # static SEO assets
│   └── vite.config.js
├── scripts/
│   ├── generate_evaluation.py       # builds evaluation.json
│   └── test-api.mjs                 # end-to-end API tests
├── Dipspam.ipynb                    # original training notebook
├── app.py                           # original notebook UI (reference)
├── vercel.json                      # web + ml services, headers, rewrites
└── package.json                     # workspace scripts`,
  react: `// web/src/lib/api.js — every request goes through the Node layer
export const api = axios.create({
  baseURL: "/api",
  timeout: 15000,
  validateStatus: (s) => s >= 200 && s < 300,
});

export async function predict(payload, { signal } = {}) {
  try {
    const res = await api.post("/predict", payload, { signal });
    return res.data;
  } catch (err) {
    throw toApiError(err);   // never fabricates a result
  }
}`,
  express: `// web/server/app.js — validate → rate-limit → forward
app.post(["/api/predict", "/predict"], predictLimiter, async (req, res) => {
  const checked = validate(req);
  if (checked.errors) return detail(res, 422, checked.errors);

  try {
    const upstream = await axios.post(mlUrl("api/predict"), checked.value, {
      timeout: PREDICT_TIMEOUT_MS,
      validateStatus: () => true,
    });
    return res.status(upstream.status).json(upstream.data);
  } catch (err) {
    return detail(res, 503, "Model unavailable — could not reach the ML service.");
  }
});`,
};

function Section({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-24 border-b border-border pb-8 last:border-0">
      <h2 className="text-lg font-extrabold sm:text-xl">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-dim">{children}</div>
    </section>
  );
}

function Toc({ active, onNavigate }) {
  return (
    <nav aria-label="Documentation sections" className="surface panel-pad">
      <p className="label mb-3">On this page</p>
      <ul className="space-y-1">
        {SECTIONS.map(([id, label]) => (
          <li key={id}>
            <a
              href={`#${id}`}
              onClick={onNavigate}
              className={`block rounded-md px-2 py-1.5 text-xs transition ${
                active === id
                  ? "bg-blue/15 font-semibold text-blue"
                  : "text-dim hover:bg-panel-2 hover:text-text"
              }`}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Documentation() {
  useSeo({
    title: "Project Documentation — Architecture, API & Deployment",
    description:
      "Complete DIPSPAM technical documentation: features, architecture, dataset, TF-IDF, Naive Bayes, FastAPI and Node.js APIs, local installation and deployment.",
    path: "/documentation",
    keywords: [
      "Python spam detection project",
      "spam detection using machine learning",
      "TF-IDF text classification",
      "Multinomial Naive Bayes",
    ],
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      name: "DIPSPAM Project Documentation",
      author: { "@type": "Person", name: "dipdarks" },
      description: SITE.description,
      url: `${SITE.url}/documentation`,
    },
  });

  const [active, setActive] = useState("overview");
  const [tocOpen, setTocOpen] = useState(false);

  return (
    <div>
      <PageHeader
        eyebrow="Technical documentation"
        title="DIPSPAM project documentation"
        description="Everything needed to understand, run, extend and deploy the platform — from the training notebook to the Vercel Services topology."
        actions={
          <>
            <a href={REPO.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              <Github className="h-4 w-4" /> GitHub repo
            </a>
            <a href={REPO.readme} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <BookOpen className="h-4 w-4" /> README
            </a>
          </>
        }
      />

      {/* Mobile TOC toggle */}
      <div className="mb-4 lg:hidden">
        <button
          type="button"
          className="btn btn-ghost w-full"
          onClick={() => setTocOpen((v) => !v)}
          aria-expanded={tocOpen}
        >
          {tocOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          {tocOpen ? "Hide contents" : "Show contents"}
        </button>
        {tocOpen ? (
          <div className="mt-3">
            <Toc active={active} onNavigate={() => setTocOpen(false)} />
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <div className="hidden lg:block">
          <div className="sticky top-6">
            <Toc active={active} onNavigate={() => setActive(active)} />
          </div>
        </div>

        <article className="grid gap-8">
          <SectionSpy onActive={setActive} />

          <Section id="overview" title="1. Project Overview">
            <p>
              DIPSPAM is a full-stack, AI-powered spam detection platform. It classifies
              messages as <strong>Ham</strong> (legitimate) or <strong>Spam</strong> (unsolicited)
              using a real scikit-learn pipeline — <strong>TF-IDF + Multinomial Naive Bayes</strong>{" "}
              — trained on <strong>{formatInt(DATASET.total)} messages</strong> and evaluated at{" "}
              <strong>{MODEL.accuracy}% accuracy</strong> on a held-out test set.
            </p>
            <p>
              The Python model is the single source of truth for predictions. Node.js acts purely
              as an application/API integration layer (validation, rate limiting, timeouts), and
              React renders the dashboard, classifier, analytics and documentation.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { k: "Live site", v: SITE.url },
                { k: "Repository", v: REPO.url },
                { k: "Hugging Face Space", v: REPO.space },
              ].map((l) => (
                <a
                  key={l.k}
                  href={l.v}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-border bg-panel-2 p-3 text-xs transition hover:border-blue/50"
                >
                  <span className="label">{l.k}</span>
                  <span className="mt-1 block break-all text-blue">{l.v}</span>
                </a>
              ))}
            </div>
          </Section>

          <Section id="features" title="2. Features">
            <ul className="grid gap-2 sm:grid-cols-2">
              {[
                "Real-time Ham/Spam classification with confidence and probabilities",
                "Token-level prediction explanations from model coefficients",
                "Adjustable classification threshold (0.05–0.95)",
                "Analytics dashboard with 9 interactive charts",
                "Real confusion matrix, ROC and precision-recall curves",
                "Session prediction history with search, filter and CSV export",
                "Live API health and model load status",
                "Light/dark mode, responsive sidebar, mobile drawer",
                "Per-route SEO metadata, sitemap and structured data",
                "Rate-limited, validated and timeout-protected API",
              ].map((f) => (
                <li key={f} className="flex gap-2 rounded-lg border border-border bg-panel-2 p-3 text-xs">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ham" aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
          </Section>

          <Section id="stack" title="3. Technology Stack">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  t: "Frontend",
                  items: ["React 18 (JavaScript ES6+)", "Vite", "Tailwind CSS", "Framer Motion", "Lucide React", "Recharts", "React Router"],
                },
                {
                  t: "Backend / integration",
                  items: ["Node.js 20+", "Express.js", "Axios", "express-rate-limit", "serverless-http", "Environment variables"],
                },
                {
                  t: "Machine learning",
                  items: ["Python 3.10+", "FastAPI", "NumPy / Pandas", "scikit-learn", "TF-IDF vectoriser", "MultinomialNB", "Joblib"],
                },
              ].map((col) => (
                <div key={col.t} className="rounded-lg border border-border bg-panel-2 p-4">
                  <p className="label">{col.t}</p>
                  <ul className="mt-2 space-y-1 text-xs text-dim">
                    {col.items.map((i) => (
                      <li key={i}>• {i}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>

          <Section id="architecture" title="4. Project Architecture">
            <p>
              Three processes in local development, two serverless services in production:
            </p>
            <CodeBlock code={SNIPPETS.tree} language="text" filename="project structure" />
            <p>
              <strong>Request flow:</strong> React → <code>POST /api/predict</code> → Express
              (validate → rate-limit → timeout) → FastAPI → <code>predict_proba</code> on{" "}
              <code>dipspam_model.joblib</code> → JSON verdict → React renders it. On Vercel the
              Express layer runs as the <code>web</code> service function and reaches FastAPI over
              a private service binding (<code>ML_BACKEND_URL</code>).
            </p>
            <Callout tone="info" title="The model is never rewritten in JavaScript">
              Node.js only forwards and shapes requests. All probabilities, confidences and token
              signals are produced by the original Python pipeline.
            </Callout>
          </Section>

          <Section id="dataset" title="5. Dataset Information">
            <ul className="space-y-1.5">
              <li>• Total messages: <strong>{formatInt(DATASET.total)}</strong></li>
              <li>• Ham: <strong>{formatInt(DATASET.ham)}</strong> ({DATASET.hamPct}%)</li>
              <li>• Spam: <strong>{formatInt(DATASET.spam)}</strong> ({DATASET.spamPct}%)</li>
              <li>• Training: <strong>{formatInt(DATASET.train)}</strong> messages</li>
              <li>• Testing: <strong>{formatInt(DATASET.test)}</strong> messages</li>
              <li>• Split: {DATASET.split}, stratified, random_state {DATASET.randomState}</li>
            </ul>
            <p>
              The CSV (<code>dataset_v3_for_deberta.csv</code>, ~68 MB) is git-ignored and never
              deployed. Only aggregate statistics and the trained model ship with the repo.
            </p>
          </Section>

          <Section id="preprocessing" title="6. Data Preprocessing">
            <p>The training notebook applies, in order:</p>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li>Select the <code>message</code> and <code>label</code> columns.</li>
              <li>Fill missing values, strip whitespace, normalise labels to lowercase.</li>
              <li>Map aliases: <code>1 → spam</code>, <code>0 → ham</code>, <code>malicious → spam</code>, <code>benign → ham</code>.</li>
              <li>Drop empty messages and unknown labels.</li>
              <li>Drop duplicate <code>(message, label)</code> pairs.</li>
            </ol>
            <p>
              Inside the fitted pipeline, <code>TfidfVectorizer</code> lowercases and strips
              unicode accents at inference time, so live messages receive identical treatment.
            </p>
          </Section>

          <Section id="tfidf" title="7. TF-IDF Vectorization">
            <CodeBlock
              code={`TfidfVectorizer(
    lowercase=True,
    strip_accents="unicode",
    ngram_range=(1, 2),   # unigrams + bigrams
    min_df=2,             # ignore terms in < 2 documents
    max_df=0.98,          # ignore terms in > 98% of documents
)   # → ${formatInt(MODEL.vocabulary)} features`}
              language="python"
              filename="vectorizer"
            />
            <p>
              Each message becomes a sparse vector of TF-IDF weights. Bigrams let the model learn
              phrases such as “free prize” or “claim now” as single features.
            </p>
          </Section>

          <Section id="nb" title="8. Multinomial Naive Bayes">
            <p>
              <code>MultinomialNB()</code> estimates token likelihoods per class from the training
              counts (with Laplace smoothing, alpha = 1.0) and combines them with class priors:
            </p>
            <CodeBlock
              code={`P(class | message) ∝ P(class) × Π P(tokenᵢ | class)

verdict = SPAM if P(spam | message) ≥ threshold (default 0.5)
confidence = max(P(ham), P(spam))`}
              language="text"
              filename="decision rule"
            />
            <p>
              The spam probability is taken from <code>predict_proba</code> at the index of the{" "}
              <code>spam</code> class — never recalculated in the frontend.
            </p>
          </Section>

          <Section id="evaluation" title="9. Model Evaluation">
            <p>
              <code>scripts/generate_evaluation.py</code> reproduces the notebook split exactly
              and writes <code>ml/model/evaluation.json</code>, which <code>GET /api/metrics</code>{" "}
              serves to the charts:
            </p>
            <CodeBlock code={SNIPPETS.metrics} language="bash" filename="evaluation" />
            <ul className="space-y-1.5">
              <li>• Accuracy: <strong>{MODEL.accuracy}%</strong></li>
              <li>• Spam: precision {MODEL.spamPrecision} · recall {MODEL.spamRecall} · F1 {MODEL.spamF1}</li>
              <li>• Ham: precision {MODEL.hamPrecision} · recall {MODEL.hamRecall} · F1 {MODEL.hamF1}</li>
              <li>• ROC AUC 0.9926 · average precision 0.9815</li>
              <li>• Confusion matrix: TN 37,923 · FP 978 · FN 743 · TP 14,024</li>
            </ul>
            <Callout tone="warn" title="Offline evaluation">
              These are held-out test metrics from training time — not live production accuracy.
              The UI labels them accordingly.
            </Callout>
          </Section>

          <Section id="fastapi" title="10. FastAPI Backend">
            <p>
              <code>ml/index.py</code> loads the joblib pipeline once at startup and exposes three
              routes. Failure to load never crashes the process — <code>/api/health</code>{" "}
              reports <code>model_loaded: false</code> and <code>/api/predict</code> answers 503.
            </p>
            <CodeBlock code={SNIPPETS.predict} language="bash" filename="POST /api/predict" />
          </Section>

          <Section id="node" title="11. Node.js Integration">
            <p>
              The Express layer owns the public contract. It validates input (message length,
              threshold bounds), rate-limits predictions, applies request timeouts, caches health
              and metrics responses, and never logs message bodies.
            </p>
            <CodeBlock code={SNIPPETS.express} language="javascript" filename="web/server/app.js" />
          </Section>

          <Section id="react" title="12. React.js Frontend">
            <p>
              Vite + React 18 with route-level code splitting, a shared layout (responsive sidebar
              + mobile drawer), Recharts for visualisation, and a single API client that converts
              every failure into a visible error — never a fake success.
            </p>
            <CodeBlock code={SNIPPETS.react} language="javascript" filename="web/src/lib/api.js" />
          </Section>

          <Section id="api" title="13. API Endpoints">
            <div className="overflow-x-auto">
              <table className="table-dip">
                <thead>
                  <tr>
                    <th>Method</th>
                    <th>Path</th>
                    <th>Purpose</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-mono text-ham">GET</td>
                    <td className="font-mono">/api/health</td>
                    <td>Model status, classes, load time, metrics summary</td>
                    <td>cached 15s</td>
                  </tr>
                  <tr>
                    <td className="font-mono text-ham">GET</td>
                    <td className="font-mono">/api/metrics</td>
                    <td>Confusion matrix, ROC, PR curves, per-class scores</td>
                    <td>cached 10 min</td>
                  </tr>
                  <tr>
                    <td className="font-mono text-blue">POST</td>
                    <td className="font-mono">/api/predict</td>
                    <td>Classify a message (threshold + explain)</td>
                    <td>rate-limited 60/min</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <CodeBlock code={SNIPPETS.health} language="bash" filename="GET /api/health" />
            <p className="text-xs text-faint">
              Errors: 422 invalid input · 503 model unavailable · 504 upstream timeout · 429 rate
              limit.
            </p>
          </Section>

          <Section id="install" title="14. Local Installation">
            <CodeBlock code={SNIPPETS.setup} language="bash" filename="install" />
            <CodeBlock code={SNIPPETS.dev} language="bash" filename="development" />
            <CodeBlock code={SNIPPETS.build} language="bash" filename="verify" />
          </Section>

          <Section id="deploy" title="15. Deployment">
            <p>
              Production runs on <strong>Vercel Services</strong>: the <code>web</code> service
              builds the React app and serves the Express <code>/api/*</code> function; the{" "}
              <code>ml</code> service runs FastAPI with the model file. A service binding passes
              the ML URL to Node through <code>ML_BACKEND_URL</code>.
            </p>
            <CodeBlock code={SNIPPETS.vercel} language="bash" filename="deploy" />
            <p>
              Security headers (nosniff, frame deny, referrer policy, CSP) are set in{" "}
              <code>vercel.json</code>; secrets stay in environment variables and are never
              exposed to the client.
            </p>
          </Section>

          <Section id="github" title="16. GitHub Repository">
            <div className="rounded-lg border border-border bg-panel-2 p-4">
              <p className="text-sm font-bold">{REPO.url}</p>
              <p className="mt-1 text-xs text-dim">
                Source code, training notebook, FastAPI service, React frontend and deployment
                configuration. Repository statistics (stars, forks, contributors) are intentionally
                not reproduced here — see GitHub for live numbers.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={REPO.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                  <Github className="h-4 w-4" /> Repository
                </a>
                <a href={REPO.readme} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                  Read documentation
                </a>
                <a
                  href={`${REPO.url}/tree/main`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost"
                >
                  View source code
                </a>
              </div>
            </div>
            <p>
              Prefer a guided tour? The <Link to="/about" className="underline">About page</Link>{" "}
              summarises the project, or jump straight to the{" "}
              <Link to="/classifier" className="underline">live classifier</Link>.
            </p>
          </Section>
        </article>
      </div>
    </div>
  );
}

/** Highlights the TOC entry for the section currently in view. */
function SectionSpy({ onActive }) {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const ids = SECTIONS.map(([id]) => id);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) onActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -70% 0px", threshold: 0 }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [onActive]);
  return null;
}

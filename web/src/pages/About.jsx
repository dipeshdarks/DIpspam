import { Link } from "react-router-dom";
import {
  BookOpen,
  CheckCircle2,
  Github,
  GitPullRequest,
  Heart,
  Layers,
  Rocket,
  Server,
  Sparkles,
  Terminal,
} from "lucide-react";
import useSeo, { SITE } from "../lib/seo.js";
import { DATASET, MODEL, REPO } from "../lib/constants.js";
import { formatInt } from "../lib/format.js";
import { Callout, Card, PageHeader, Stat } from "../components/Ui.jsx";

const STACK = [
  {
    group: "Frontend",
    techs: ["React 18", "JavaScript ES6+", "Vite", "Tailwind CSS", "Framer Motion", "Lucide React", "Recharts", "React Router"],
  },
  {
    group: "Backend / API",
    techs: ["Node.js", "Express.js", "REST API", "Axios", "express-rate-limit", "Environment variables"],
  },
  {
    group: "Machine learning",
    techs: ["Python", "FastAPI", "NumPy", "Pandas", "scikit-learn", "TF-IDF", "Multinomial Naive Bayes", "Joblib"],
  },
];

const INSTALL_STEPS = [
  { t: "Clone the repository", c: `git clone ${REPO.url}.git\ncd DIpspam` },
  { t: "Install the ML service", c: `python -m venv .venv\n.venv\\Scripts\\activate\npip install -r ml/requirements.txt` },
  { t: "Install the web app", c: `npm --prefix web install` },
  { t: "Run everything", c: `npm install\nnpm run dev   # ml :8000 · api :3001 · web :5173` },
];

export default function About() {
  useSeo({
    title: "About DIPSPAM — Open Source AI Spam Detection Project",
    description:
      "About DIPSPAM: an open-source AI spam detection platform built with React, Node.js, FastAPI and scikit-learn. Repository links, tech stack, installation and deployment guide.",
    path: "/about",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "AboutPage",
      name: "About DIPSPAM",
      url: `${SITE.url}/about`,
      description: SITE.description,
      mainEntity: {
        "@type": "SoftwareSourceCode",
        codeRepository: REPO.url,
        programmingLanguage: ["JavaScript", "Python"],
        author: { "@type": "Person", name: "dipdarks" },
      },
    },
  });

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="About the project"
        title="DIPSPAM — a real ML spam detector, end to end"
        description="DIPSPAM began as a Jupyter notebook trained on 268,340 messages and grew into a full platform: a FastAPI model service, a Node.js integration layer and a React analytics dashboard, all open source."
        actions={
          <>
            <a href={REPO.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              <Github className="h-4 w-4" /> GitHub repository
            </a>
            <Link to="/classifier" className="btn btn-ghost">
              <Sparkles className="h-4 w-4" /> Try the classifier
            </Link>
          </>
        }
      />

      {/* GitHub project section */}
      <section className="surface panel-pad">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-violet">
              GitHub integration
            </p>
            <h2 className="mt-2 text-xl font-extrabold">Open-source project on GitHub</h2>
            <p className="mt-2 text-sm text-dim">
              Source code, training notebook (<code>Dipspam.ipynb</code>), FastAPI service,
              React frontend, evaluation script and Vercel configuration are all public at{" "}
              <a
                href={REPO.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                github.com/dipeshdarks/DIpspam
              </a>
              . Live repository statistics are not reproduced here —{" "}
              <strong>check GitHub for current stars, forks and contributors</strong>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={REPO.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              <Github className="h-4 w-4" /> Repository
            </a>
            <a href={REPO.readme} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <BookOpen className="h-4 w-4" /> Read documentation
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

        <div className="mt-5 grid gap-4 border-t border-border pt-5 md:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Terminal, t: "Installation", b: "venv + pip + npm, three commands to a running stack." },
            { icon: Layers, t: "Architecture", b: "React → Express → FastAPI → trained sklearn pipeline." },
            { icon: Server, t: "API documentation", b: "/api/health, /api/metrics, /api/predict with examples." },
            { icon: Rocket, t: "Deployment", b: "Vercel Services (web + ml) driven by vercel.json." },
          ].map((item) => (
            <div key={item.t} className="rounded-lg border border-border bg-panel-2 p-4">
              <item.icon className="h-4 w-4 text-blue" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold">{item.t}</p>
              <p className="mt-1 text-xs text-dim">{item.b}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-4 border-t border-border pt-4 text-xs text-faint">
          <span className="inline-flex items-center gap-1.5">
            <GitPullRequest className="h-3.5 w-3.5" aria-hidden="true" /> Issues & pull requests
            welcome on the repository
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Heart className="h-3.5 w-3.5" aria-hidden="true" /> Originally migrated from Hugging
            Face Space <a href={REPO.space} className="underline">dipdarks/dipspam</a>
          </span>
        </div>
      </section>

      {/* Tech stack */}
      <div className="grid gap-6 lg:grid-cols-3">
        {STACK.map((col) => (
          <Card key={col.group} title={col.group} delay={0}>
            <div className="flex flex-wrap gap-2">
              {col.techs.map((t) => (
                <span key={t} className="badge">
                  {t}
                </span>
              ))}
            </div>
          </Card>
        ))}
      </div>

      {/* Model facts */}
      <Card
        title="The model at a glance"
        subtitle="Trained once in Jupyter, served unchanged everywhere else."
        badge={<span className="badge">offline evaluation</span>}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Dataset" value={`${formatInt(DATASET.total)} messages`} />
          <Stat label="Accuracy" value={`${MODEL.accuracy}%`} tone="text-ham" />
          <Stat label="Algorithm" value="TF-IDF + MultinomialNB" tone="text-blue" />
          <Stat label="Features" value={formatInt(MODEL.vocabulary)} tone="text-violet" />
        </div>
        <div className="mt-4">
          <Stat label="Training / test" value={`${formatInt(DATASET.train)} / ${formatInt(DATASET.test)}`} />
          <Stat label="Split" value={`${DATASET.split} stratified · random_state ${DATASET.randomState}`} />
          <Stat label="Model file" value={MODEL.file} />
          <Stat label="scikit-learn" value={MODEL.sklearnVersion} />
        </div>
      </Card>

      {/* Installation */}
      <Card
        title="Installation"
        subtitle="Four steps to the complete local stack."
        badge={<span className="badge">Windows · macOS · Linux</span>}
        delay={0.05}
      >
        <ol className="grid gap-3 md:grid-cols-2">
          {INSTALL_STEPS.map((step, i) => (
            <li key={step.t} className="rounded-lg border border-border bg-panel-2 p-4">
              <p className="flex items-center gap-2 text-sm font-bold">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue/15 font-mono text-[11px] text-blue">
                  {i + 1}
                </span>
                {step.t}
              </p>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono text-xs text-dim">
                {step.c}
              </pre>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-faint">
          Full instructions, API examples and troubleshooting live in the{" "}
          <Link to="/documentation" className="underline">
            documentation
          </Link>{" "}
          and the <a href={REPO.readme} className="underline">README</a>.
        </p>
      </Card>

      {/* Deployment */}
      <Card
        title="Deployment"
        subtitle="GitHub → Vercel Services → production."
        delay={0.1}
        actions={<span className="badge">vercel.json</span>}
      >
        <div className="grid gap-3 md:grid-cols-3">
          {[
            { t: "1 · Push to GitHub", b: "Repository dipeshdarks/DIpspam holds the whole stack. The 68 MB dataset stays git-ignored." },
            { t: "2 · Import to Vercel", b: "vercel.json defines the web service (React + Express) and the ml service (FastAPI + model) with a private binding." },
            { t: "3 · Verify production", b: "GET /api/health, then POST /api/predict from the live classifier." },
          ].map((s) => (
            <div key={s.t} className="rounded-lg border border-border bg-panel-2 p-4">
              <p className="text-sm font-bold">{s.t}</p>
              <p className="mt-1 text-xs text-dim">{s.b}</p>
            </div>
          ))}
        </div>
        <CodeSnippet />
      </Card>

      <Callout tone="ham" title="Honest statistics policy">
        Model metrics come from the notebook's held-out test set and are labelled as offline
        evaluation. Session statistics are counted in your browser only. No accuracy, usage or
        repository numbers are invented anywhere in this app.
      </Callout>

      <div className="surface panel-pad flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-dim">
          <CheckCircle2 className="h-4 w-4 text-ham" aria-hidden="true" />
          Built by dipdarks · MIT-style open source on GitHub
        </p>
        <div className="flex flex-wrap gap-2">
          <Link to="/documentation" className="btn btn-ghost">
            <BookOpen className="h-4 w-4" /> Documentation
          </Link>
          <Link to="/" className="btn btn-primary">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}

function CodeSnippet() {
  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-border bg-[var(--code-bg)]">
      <pre className="overflow-x-auto px-4 py-3 text-xs leading-relaxed text-[#cbd5e1]">
        <code>{`vercel login
vercel --prod --yes

curl https://dipspam.vercel.app/api/health
curl -X POST https://dipspam.vercel.app/api/predict \\
  -H "Content-Type: application/json" \\
  -d '{"message": "Congratulations! You won a free prize."}'`}</code>
      </pre>
    </div>
  );
}

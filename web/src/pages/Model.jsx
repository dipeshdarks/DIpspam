import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  GitBranch,
  Layers,
  Target,
} from "lucide-react";
import useSeo from "../lib/seo.js";
import { DATASET, MODEL, PIPELINE, REPO } from "../lib/constants.js";
import { useMetrics } from "../lib/hooks.js";
import { formatInt, formatPct } from "../lib/format.js";
import CodeBlock from "../components/CodeBlock.jsx";
import { Callout, Card, PageHeader, Stat } from "../components/Ui.jsx";

const TRAINING_SNIPPET = `# Dipspam.ipynb — the exact pipeline shipped in dipspam_model.joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.model_selection import train_test_split

X_train, X_test, y_train, y_test = train_test_split(
    df["message"], df["label"],
    test_size=0.20,        # 80:20 stratified split
    random_state=42,
    stratify=df["label"],
)

model = Pipeline([
    ("tfidf", TfidfVectorizer(
        lowercase=True,
        strip_accents="unicode",
        ngram_range=(1, 2),      # unigrams + bigrams
        min_df=2,
        max_df=0.98,
    )),
    ("classifier", MultinomialNB()),
])

model.fit(X_train, y_train)`;

const PREDICT_SNIPPET = `# ml/index.py — prediction logic (unchanged from the original app)
prob = pipeline.predict_proba([message])[0]
p_spam = float(prob[spam_index])          # real model probability
p_ham  = 1.0 - p_spam
is_spam = p_spam >= threshold             # default 0.5
confidence = p_spam if is_spam else p_ham`;

const EVAL_SNIPPET = `# scripts/generate_evaluation.py — where the charts come from
p_spam = pipeline.predict_proba(X_test)[:, spam_idx]
y_pred = np.where(p_spam >= 0.5, "spam", "ham")

confusion_matrix(y_true, y_pred)   # → ml/model/evaluation.json
roc_curve(y_true, p_spam)
precision_recall_curve(y_true, p_spam)`;

function PipelineVisual() {
  return (
    <ol className="grid gap-3 md:grid-cols-5">
      {PIPELINE.map((step) => (
        <li key={step.step} className="relative rounded-xl border border-border bg-panel-2 p-4">
          <span className="font-mono text-[11px] font-bold text-blue">STEP {step.step}</span>
          <p className="mt-1.5 text-sm font-bold">{step.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-dim">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

export default function Model() {
  useSeo({
    title: "Machine Learning Model — TF-IDF + Multinomial Naive Bayes",
    description:
      "How the DIPSPAM spam detector works: text preprocessing, TF-IDF vectorisation, Multinomial Naive Bayes, dataset splits, hyperparameters and evaluation metrics.",
    path: "/model",
    keywords: [
      "TF-IDF text classification",
      "Multinomial Naive Bayes",
      "machine learning spam detection",
      "Python spam detection project",
    ],
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "ScholarlyArticle",
      name: "DIPSPAM: TF-IDF + Multinomial Naive Bayes spam classification",
      author: { "@type": "Person", name: "dipdarks" },
      description:
        "Technical description of the DIPSPAM spam classification pipeline trained on 268,340 messages.",
    },
  });

  const metrics = useMetrics();
  const overall = metrics.data?.overall;
  const perClass = metrics.data?.per_class;
  const cm = metrics.data?.confusion_matrix;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Machine learning model"
        title="Inside the DIPSPAM classifier"
        description="A single scikit-learn Pipeline — TF-IDF vectoriser feeding a Multinomial Naive Bayes classifier — trained on 268,340 labelled messages and served unchanged by FastAPI."
        actions={
          <>
            <Link to="/classifier" className="btn btn-primary">
              <Target className="h-4 w-4" /> Test the model
            </Link>
            <a href={REPO.readme} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <BookOpen className="h-4 w-4" /> README
            </a>
          </>
        }
      />

      {/* Pipeline */}
      <Card
        title="Prediction pipeline"
        subtitle="Raw message → preprocessing → TF-IDF → Multinomial Naive Bayes → Ham/Spam prediction."
        badge={<span className="badge">{MODEL.file}</span>}
      >
        <PipelineVisual />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Dataset facts */}
        <Card
          title="Dataset & training split"
          subtitle="Recorded by Dipspam.ipynb and reported by GET /api/health."
          badge={<span className="badge">offline</span>}
        >
          <Stat label="Dataset size" value={`${formatInt(DATASET.total)} messages`} />
          <Stat label="Training data" value={`${formatInt(DATASET.train)} messages`} tone="text-ham" />
          <Stat label="Testing data" value={`${formatInt(DATASET.test)} messages`} tone="text-violet" />
          <Stat label="Split ratio" value={DATASET.split} />
          <Stat label="Random state" value={String(DATASET.randomState)} />
          <Stat label="Split strategy" value={DATASET.stratified ? "Stratified" : "Random"} />
          <Stat label="Ham / Spam" value={`${formatInt(DATASET.ham)} / ${formatInt(DATASET.spam)}`} />
          <Stat label="Spam share" value={formatPct(DATASET.spamPct)} tone="text-spam" />
        </Card>

        {/* Hyperparameters */}
        <Card
          title="Hyperparameters"
          subtitle="The exact configuration stored inside the trained pipeline."
          badge={<span className="badge">scikit-learn {MODEL.sklearnVersion}</span>}
        >
          <p className="label mb-2">TfidfVectorizer</p>
          <div className="rounded-lg border border-border bg-panel-2 p-3 font-mono text-xs text-dim">
            <p>lowercase = True</p>
            <p>strip_accents = "unicode"</p>
            <p>
              ngram_range = {MODEL.ngramRange}{" "}
              <span className="text-faint"># unigrams + bigrams</span>
            </p>
            <p>min_df = 2</p>
            <p>max_df = 0.98</p>
            <p className="text-blue">
              vocabulary features = {formatInt(MODEL.vocabulary)}
            </p>
          </div>
          <p className="label mb-2 mt-4">Classifier</p>
          <div className="rounded-lg border border-border bg-panel-2 p-3 font-mono text-xs text-dim">
            <p>MultinomialNB()</p>
            <p>classes_ = ["ham", "spam"]</p>
            <p>alpha = 1.0 (Laplace smoothing, sklearn default)</p>
          </div>
        </Card>
      </div>

      {/* Evaluation */}
      <Card
        title="Model evaluation"
        subtitle="Held-out test results — offline evaluation, not live production accuracy."
        badge={<span className="badge">offline evaluation</span>}
        loading={metrics.loading && !metrics.data}
        error={metrics.error && !metrics.data ? metrics.error : null}
        onRetry={metrics.refetch}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Accuracy", value: formatPct(overall?.accuracy ?? MODEL.accuracy / 100), tone: "text-ham" },
            { label: "Spam precision", value: formatPct(perClass?.spam.precision ?? MODEL.spamPrecision / 100, 1), tone: "text-spam" },
            { label: "Spam recall", value: formatPct(perClass?.spam.recall ?? MODEL.spamRecall / 100, 1), tone: "text-spam" },
            { label: "Spam F1-score", value: formatPct(perClass?.spam.f1 ?? MODEL.spamF1 / 100, 1), tone: "text-spam" },
            { label: "Ham precision", value: formatPct(perClass?.ham.precision ?? MODEL.hamPrecision / 100, 1), tone: "text-ham" },
            { label: "Ham recall", value: formatPct(perClass?.ham.recall ?? MODEL.hamRecall / 100, 1), tone: "text-ham" },
            { label: "Ham F1-score", value: formatPct(perClass?.ham.f1 ?? MODEL.hamF1 / 100, 1), tone: "text-ham" },
            { label: "ROC AUC", value: String(overall?.roc_auc ?? "0.9926"), tone: "text-violet" },
          ].map((m) => (
            <div key={m.label} className="rounded-lg border border-border bg-panel-2 p-3">
              <p className="label">{m.label}</p>
              <p className={`mt-1 font-mono text-xl font-extrabold ${m.tone}`}>{m.value}</p>
            </div>
          ))}
        </div>

        {cm ? (
          <div className="mt-4 rounded-lg border border-border bg-panel-2 p-4">
            <p className="label mb-2">Confusion matrix (real test predictions)</p>
            <div className="grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-4">
              <p className="text-ham">TN {formatInt(cm.tn)}</p>
              <p className="text-spam">FP {formatInt(cm.fp)}</p>
              <p className="text-spam">FN {formatInt(cm.fn)}</p>
              <p className="text-ham">TP {formatInt(cm.tp)}</p>
            </div>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/analytics" className="btn btn-ghost">
            Full charts <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href={`${REPO.url}/blob/main/scripts/generate_evaluation.py`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost"
          >
            <GitBranch className="h-4 w-4" /> Evaluation script
          </a>
        </div>
      </Card>

      {/* Education */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="What is supervised learning?" subtitle="How the model was taught." delay={0}>
          <p className="prose-dip">
            Supervised learning trains a model on <strong>labelled examples</strong> — each
            message arrives with the correct answer (<code>ham</code> or <code>spam</code>). The
            algorithm adjusts its internal parameters until its predictions match the labels,
            then is tested on <strong>unseen</strong> messages it never trained on. DIPSPAM uses{" "}
            <strong>214,672 training messages</strong> and evaluates on{" "}
            <strong>53,668 held-out messages</strong>.
          </p>
          <p className="prose-dip mt-3">
            The task is <strong>binary text classification</strong>: two classes, one document at
            a time, output = class label + probability.
          </p>
        </Card>

        <Card title="What is TF-IDF?" subtitle="Turning text into numbers." delay={0.05}>
          <p className="prose-dip">
            TF-IDF (Term Frequency–Inverse Document Frequency) converts text into a numeric
            vector. <strong>TF</strong> measures how often a term appears in a message;{" "}
            <strong>IDF</strong> down-weights terms that appear everywhere. The product is high
            for words that are <em>distinctive</em> to a message.
          </p>
          <CodeBlock
            className="mt-3"
            language="text"
            filename="intuition"
            code={`tfidf(token) = TF(token in message) × IDF(token across corpus)

"claim"  → high  (frequent in spam, rare in normal chat)
"meeting" → low   (appears in almost every message)`}
          />
          <p className="prose-dip mt-3">
            DIPSPAM uses <strong>unigrams + bigrams</strong> ({MODEL.ngramRange}) over{" "}
            <strong>{formatInt(MODEL.vocabulary)} features</strong>, so phrases like “free prize”
            are modelled as single features.
          </p>
        </Card>

        <Card title="How does Naive Bayes work?" subtitle="Bayes' theorem with a simplifying assumption." delay={0.1}>
          <p className="prose-dip">
            Multinomial Naive Bayes applies Bayes' theorem and{" "}
            <strong>naively assumes tokens are independent</strong> given the class:
          </p>
          <CodeBlock
            className="mt-3"
            language="math"
            filename="bayes"
            code={`P(spam | message) ∝ P(spam) × Π P(tokenᵢ | spam)

verdict = SPAM  if  P(spam | message) ≥ threshold`}
          />
          <p className="prose-dip mt-3">
            It multiplies the prior probability of each class by the probability of every token
            under that class. Despite the “naive” assumption, it works remarkably well on text,
            trains in seconds on {formatInt(DATASET.total)} messages, and outputs calibrated
            probabilities DIPSPAM shows as confidence.
          </p>
        </Card>

        <Card title="How are the metrics calculated?" subtitle="Accuracy, precision, recall, F1." delay={0.15}>
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-panel-2 p-3">
              <p className="text-sm font-bold">Accuracy</p>
              <p className="mt-1 font-mono text-xs text-dim">
                (TP + TN) / (TP + TN + FP + FN) = {(overall?.accuracy ?? 0.9679) * 100}%
              </p>
            </div>
            <div className="rounded-lg border border-border bg-panel-2 p-3">
              <p className="text-sm font-bold">Precision</p>
              <p className="mt-1 font-mono text-xs text-dim">
                TP / (TP + FP) — of the messages flagged spam, how many really were
              </p>
            </div>
            <div className="rounded-lg border border-border bg-panel-2 p-3">
              <p className="text-sm font-bold">Recall</p>
              <p className="mt-1 font-mono text-xs text-dim">
                TP / (TP + FN) — of the real spam, how much was caught
              </p>
            </div>
            <div className="rounded-lg border border-border bg-panel-2 p-3">
              <p className="text-sm font-bold">F1-score</p>
              <p className="mt-1 font-mono text-xs text-dim">
                2 × (precision × recall) / (precision + recall) — harmonic mean of the two
              </p>
            </div>
          </div>
          <p className="prose-dip mt-3">
            Because the dataset is <strong>{formatPct(DATASET.spamPct)} spam</strong>, accuracy
            alone is not enough — that is why DIPSPAM reports precision, recall and F1{" "}
            <strong>per class</strong>.
          </p>
        </Card>
      </div>

      {/* Code */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Training code" subtitle="From the original notebook — unchanged." delay={0}>
          <CodeBlock code={TRAINING_SNIPPET} language="python" filename="training.py" />
        </Card>
        <Card title="Prediction & evaluation code" subtitle="What the API and charts execute." delay={0.05}>
          <div className="grid gap-3">
            <CodeBlock code={PREDICT_SNIPPET} language="python" filename="ml/index.py" />
            <CodeBlock code={EVAL_SNIPPET} language="python" filename="scripts/generate_evaluation.py" />
          </div>
        </Card>
      </div>

      <Callout tone="info" title="Honest metrics policy">
        Model metrics come from the held-out test set of the training notebook and are labelled
        as <strong>offline evaluation</strong> everywhere in the UI. Session statistics are
        counted in your browser. DIPSPAM never publishes invented accuracy, usage or performance
        numbers.
      </Callout>

      <div className="surface panel-pad flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BrainCircuit className="h-5 w-5 text-violet" aria-hidden="true" />
          <p className="text-sm text-dim">
            Model file: <span className="font-mono text-text">{MODEL.file}</span> · served by
            FastAPI · never modified in the browser
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/documentation" className="btn btn-ghost">
            <Layers className="h-4 w-4" /> Full documentation
          </Link>
          <Link to="/classifier" className="btn btn-primary">
            Classify a message <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Offline constants: dataset + model facts recorded by the training notebook
 * (Dipspam.ipynb) and mirrored by GET /api/health. Live values from the API
 * always win when available — these are the labelled fallbacks.
 */
export const DATASET = {
  total: 268340,
  ham: 194504,
  spam: 73836,
  hamPct: 72.48,
  spamPct: 27.52,
  train: 214672,
  test: 53668,
  split: "80:20",
  randomState: 42,
  stratified: true,
};

export const MODEL = {
  name: "Multinomial Naive Bayes",
  featureExtraction: "TF-IDF",
  ngramRange: "(1, 2)",
  vocabulary: 394768,
  accuracy: 96.79,
  spamPrecision: 93,
  spamRecall: 95,
  spamF1: 94,
  hamPrecision: 98,
  hamRecall: 97,
  hamF1: 98,
  sklearnVersion: "1.6.1",
  file: "dipspam_model.joblib",
};

export const REPO = {
  url: "https://github.com/dipeshdarks/DIpspam",
  readme: "https://github.com/dipeshdarks/DIpspam/blob/main/README.md",
  space: "https://huggingface.co/spaces/dipdarks/dipspam",
  live: "https://dipspam.vercel.app/",
};

export const SAMPLES = {
  ham: "Hey, are we still on for dinner tonight? I booked the table for 7pm.",
  spam: "Congratulations! You won a free prize. Click the link now to claim your reward before it expires.",
};

/** Pipeline stages shown on the home + model pages. */
export const PIPELINE = [
  {
    step: "1",
    title: "Raw message",
    body: "Any SMS, email or chat text up to 10,000 characters.",
  },
  {
    step: "2",
    title: "Preprocessing",
    body: "Lowercasing, unicode accent stripping and whitespace normalisation inside the fitted pipeline.",
  },
  {
    step: "3",
    title: "TF-IDF vectorisation",
    body: "Unigrams + bigrams weighted by term frequency–inverse document frequency (394,768 features).",
  },
  {
    step: "4",
    title: "Multinomial Naive Bayes",
    body: "Learns per-class token probabilities and returns P(ham) and P(spam).",
  },
  {
    step: "5",
    title: "Verdict",
    body: "P(spam) ≥ threshold → SPAM, otherwise HAM, with the real probability as confidence.",
  },
];

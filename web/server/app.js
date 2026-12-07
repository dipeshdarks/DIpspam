/**
 * DIPSPAM AI — Node.js / Express integration layer (BFF).
 *
 * Public contract (unchanged from the original FastAPI app):
 *   GET  /api/health
 *   POST /api/predict
 *   GET  /api/metrics
 *
 * Node never classifies anything itself. It validates, rate-limits, times out
 * and forwards every request to the real Python model over the private
 * `ML_BACKEND_URL` service binding (Vercel Services) or a local uvicorn
 * instance during development.
 *
 * Message bodies are never written to logs.
 */
import express from "express";
import rateLimit from "express-rate-limit";
import axios from "axios";

/* -------------------------------------------------------------------------- */
/* Configuration                                                              */
/* -------------------------------------------------------------------------- */

const ML_BASE = (process.env.ML_BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const PREDICT_TIMEOUT_MS = Number(process.env.PREDICT_TIMEOUT_MS || 15000);
const HEALTH_TIMEOUT_MS = Number(process.env.HEALTH_TIMEOUT_MS || 8000);
const HEALTH_CACHE_MS = Number(process.env.HEALTH_CACHE_MS || 15000);
const METRICS_CACHE_MS = Number(process.env.METRICS_CACHE_MS || 600000);
const RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 60000);
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 60);

const MAX_MESSAGE = 10000;
const MIN_THRESHOLD = 0.05;
const MAX_THRESHOLD = 0.95;

/* -------------------------------------------------------------------------- */
/* App                                                                        */
/* -------------------------------------------------------------------------- */

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // exactly one hop: Vercel's edge router
app.use(express.json({ limit: "100kb" }));

/** Resolve a path on the ML service, tolerating binding URLs with/without "/". */
function mlUrl(path) {
  return `${ML_BASE}/${String(path).replace(/^\/+/, "")}`;
}

/** Log method, path, status and duration — never the body. */
function log(req, res, started) {
  const ms = Math.round(performance.now() - started);
  
  console.log(`${req.method} ${req.path} ${res.statusCode} ${ms}ms`);
}

function detail(res, status, payload) {
  res.status(status).json({ detail: payload });
}

/* -------------------------------------------------------------------------- */
/* GET /api/health — proxied, 15s cached, degraded (not failed) if ML is down  */
/* -------------------------------------------------------------------------- */

let healthCache = { at: 0, body: null };

app.get(["/api/health", "/health"], async (req, res) => {
  const started = performance.now();
  res.on("finish", () => log(req, res, started));
  try {
    if (healthCache.body && performance.now() - healthCache.at < HEALTH_CACHE_MS) {
      return res.json(healthCache.body);
    }
    const upstream = await axios.get(mlUrl("api/health"), {
      timeout: HEALTH_TIMEOUT_MS,
      validateStatus: () => true,
    });
    const body =
      upstream.status === 200 && upstream.data
        ? { ...upstream.data, gateway: { status: "ok", forwarded_to: "ml" } }
        : {
            status: "degraded",
            model_loaded: false,
            error: `ML service responded HTTP ${upstream.status}`,
            gateway: { status: "ok", forwarded_to: "ml" },
          };
    healthCache = { at: performance.now(), body };
    return res.json(body);
  } catch (err) {
    const body = {
      status: "degraded",
      model_loaded: false,
      error: `ML service unreachable (${err.code || err.message})`,
      gateway: { status: "ok", forwarded_to: "ml" },
    };
    healthCache = { at: performance.now(), body };
    return res.json(body);
  }
});

/* -------------------------------------------------------------------------- */
/* GET /api/metrics — real held-out evaluation artifacts, 10 min cached        */
/* -------------------------------------------------------------------------- */

let metricsCache = { at: 0, status: 0, body: null };

app.get(["/api/metrics", "/metrics"], async (req, res) => {
  const started = performance.now();
  res.on("finish", () => log(req, res, started));
  try {
    if (metricsCache.body && performance.now() - metricsCache.at < METRICS_CACHE_MS) {
      return res.status(metricsCache.status).json(metricsCache.body);
    }
    const upstream = await axios.get(mlUrl("api/metrics"), {
      timeout: HEALTH_TIMEOUT_MS,
      validateStatus: () => true,
    });
    const status = upstream.status;
    const body = upstream.data;
    if (status === 200) metricsCache = { at: performance.now(), status, body };
    return res.status(status).json(body);
  } catch {
    return detail(res, 503, "Evaluation metrics are not available right now.");
  }
});

/* -------------------------------------------------------------------------- */
/* POST /api/predict — validate → rate-limit → forward to the real model       */
/* -------------------------------------------------------------------------- */

const predictLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    detail: `Rate limit exceeded — at most ${RATE_LIMIT_MAX} predictions per ${Math.round(
      RATE_LIMIT_WINDOW_MS / 1000
    )}s per client. Try again shortly.`,
  },
});

function validate(req) {
  const raw = req.body ?? {};
  const errors = [];

  const hasMessage = Object.prototype.hasOwnProperty.call(raw, "message");
  const message = typeof raw.message === "string" ? raw.message.trim() : raw.message;

  if (!hasMessage || typeof message !== "string" || message.length === 0) {
    errors.push({
      loc: ["body", "message"],
      msg: "Field required — message must be a non-empty string",
      type: "value_error",
    });
  } else if (message.length > MAX_MESSAGE) {
    errors.push({
      loc: ["body", "message"],
      msg: `String should have at most ${MAX_MESSAGE} characters`,
      type: "string_too_long",
    });
  }

  let threshold = 0.5;
  if (raw.threshold !== undefined && raw.threshold !== null) {
    threshold = Number(raw.threshold);
    if (!Number.isFinite(threshold) || threshold < MIN_THRESHOLD || threshold > MAX_THRESHOLD) {
      errors.push({
        loc: ["body", "threshold"],
        msg: `Ensure this value is between ${MIN_THRESHOLD} and ${MAX_THRESHOLD}`,
        type: "greater_than_equal",
      });
      threshold = 0.5;
    }
  }

  const explain = raw.explain === undefined ? true : Boolean(raw.explain);

  if (errors.length) return { errors };
  return { value: { message, threshold, explain } };
}

app.post(["/api/predict", "/predict"], predictLimiter, async (req, res) => {
  const started = performance.now();
  res.on("finish", () => log(req, res, started));

  const checked = validate(req);
  if (checked.errors) return detail(res, 422, checked.errors);

  try {
    const upstream = await axios.post(mlUrl("api/predict"), checked.value, {
      timeout: PREDICT_TIMEOUT_MS,
      headers: { "content-type": "application/json" },
      validateStatus: () => true,
      maxBodyLength: 64 * 1024,
    });
    return res.status(upstream.status).json(upstream.data);
  } catch (err) {
    if (err.code === "ECONNABORTED" || err.code === "ETIMEDOUT") {
      return detail(res, 504, `Model timed out after ${PREDICT_TIMEOUT_MS}ms`);
    }
    if (err.response) return res.status(err.response.status).json(err.response.data);
    return detail(res, 503, "Model unavailable — could not reach the ML service.");
  }
});

/* -------------------------------------------------------------------------- */
/* Diagnostics (development only)                                             */
/* -------------------------------------------------------------------------- */

if (process.env.NODE_ENV !== "production") {
  app.get(["/api/__debug", "/__debug"], (req, res) => {
    res.json({
      method: req.method,
      path: req.path,
      url: req.url,
      originalUrl: req.originalUrl,
      baseUrl: req.baseUrl,
      ml_base: ML_BASE,
    });
  });
}

/* -------------------------------------------------------------------------- */
/* 404 + error shaping                                                         */
/* -------------------------------------------------------------------------- */

app.use((req, res) => {
  res.status(404).json({ detail: `Not Found: ${req.method} ${req.path}` });
});
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(422).json({
      detail: [{ loc: ["body"], msg: "Invalid JSON body", type: "json_decode" }],
    });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ detail: "Request body too large" });
  }
  
  console.error("Unhandled error:", err?.message || err);
  return res.status(500).json({ detail: "Internal server error" });
});

export default app;

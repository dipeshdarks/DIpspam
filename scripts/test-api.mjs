/**
 * End-to-end DIPSPAM test suite.
 *
 *   node scripts/test-api.mjs
 *
 * Starts the Python ML service and the Node integration layer when they are
 * not already running, then exercises every public API contract plus the
 * built frontend (web/dist, when present).
 *
 * Environment:
 *   ML_URL   default http://127.0.0.1:8000
 *   API_URL  default http://127.0.0.1:3001
 *   SKIP_SERVICES=1   do not spawn anything (test whatever is already up)
 *   RATE_TEST=1       also verify the /api/predict rate limiter
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const ML_URL = process.env.ML_URL || "http://127.0.0.1:8000";
const API_URL = process.env.API_URL || "http://127.0.0.1:3001";
const SPA_PORT = Number(process.env.SPA_PORT || 4173);
const SPA_URL = `http://127.0.0.1:${SPA_PORT}`;

const SPAM_SAMPLE =
  "Congratulations! You won a free prize. Click the link now to claim your reward before it expires.";
const HAM_SAMPLE =
  "Hey, are we still on for dinner tonight? I booked the table for 7pm.";

const children = [];
let failures = 0;
let passed = 0;

/* -------------------------------------------------------------------------- */
/* Tiny test harness                                                          */
/* -------------------------------------------------------------------------- */

function ok(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  \x1b[32mPASS\x1b[0m ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures += 1;
    console.log(`  \x1b[31mFAIL\x1b[0m ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function section(title) {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(url, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.status < 500) return true;
    } catch {
      /* not up yet */
    }
    await sleep(400);
  }
  return false;
}

/* -------------------------------------------------------------------------- */
/* Service bootstrap                                                          */
/* -------------------------------------------------------------------------- */

function pythonBin() {
  const venvWin = join(ROOT, ".venv", "Scripts", "python.exe");
  const venvPosix = join(ROOT, ".venv", "bin", "python");
  if (existsSync(venvWin)) return venvWin;
  if (existsSync(venvPosix)) return venvPosix;
  return process.platform === "win32" ? "python" : "python3";
}

async function ensureServices() {
  if (process.env.SKIP_SERVICES === "1") return;

  if (!(await waitFor(`${ML_URL}/api/health`, 1500))) {
    console.log("• starting Python ML service (uvicorn, port 8000)…");
    const child = spawn(pythonBin(), [
      "-m",
      "uvicorn",
      "index:app",
      "--host",
      "127.0.0.1",
      "--port",
      "8000",
      "--app-dir",
      "ml",
    ], { cwd: ROOT, stdio: "ignore", detached: false });
    children.push(child);
    if (!(await waitFor(`${ML_URL}/api/health`))) {
      throw new Error("ML service did not become healthy");
    }
  }

  if (!(await waitFor(`${API_URL}/api/health`, 8000))) {
    console.log("• starting Node integration layer (port 3001)…");
    const child = spawn(process.execPath, ["web/server/listen.js"], {
      cwd: ROOT,
      env: { ...process.env, ML_BACKEND_URL: ML_URL },
      stdio: "ignore",
      detached: false,
    });
    children.push(child);
    if (!(await waitFor(`${API_URL}/api/health`))) {
      throw new Error("Node integration layer did not become healthy");
    }
  }
}

/* -------------------------------------------------------------------------- */
/* HTTP helpers                                                               */
/* -------------------------------------------------------------------------- */

async function get(base, path) {
  const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(20000) });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers, text };
}

async function post(base, path, payload, rawBody) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: rawBody ?? JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

/* -------------------------------------------------------------------------- */
/* API contract tests                                                         */
/* -------------------------------------------------------------------------- */

async function testHealth(base, label) {
  await section(`${label} — GET /api/health`);
  const { status, body } = await get(base, "/api/health");
  ok("HTTP 200", status === 200, `got ${status}`);
  ok("model_loaded is true", body?.model_loaded === true, String(body?.model_loaded));
  ok("classes are ham, spam", JSON.stringify(body?.classes) === '["ham","spam"]', JSON.stringify(body?.classes));
  ok("default_threshold is 0.5", body?.default_threshold === 0.5);
  ok("reports dataset rows", body?.metrics?.dataset_rows === 268340, String(body?.metrics?.dataset_rows));
  ok("reports accuracy", Math.abs((body?.metrics?.test_accuracy ?? 0) - 0.9679) < 1e-6);
}

async function testMetrics(base, label) {
  await section(`${label} — GET /api/metrics`);
  const { status, body } = await get(base, "/api/metrics");
  ok("HTTP 200", status === 200, `got ${status}`);
  const cm = body?.confusion_matrix;
  ok(
    "confusion matrix has real counts",
    cm && [cm.tn, cm.fp, cm.fn, cm.tp].every((n) => Number.isInteger(n) && n > 0),
    JSON.stringify(cm)
  );
  ok(
    "confusion matrix sums to the test set",
    cm && cm.tn + cm.fp + cm.fn + cm.tp === 53668,
    cm ? String(cm.tn + cm.fp + cm.fn + cm.tp) : "n/a"
  );
  ok("ROC curve has points", (body?.roc_curve?.points?.length ?? 0) > 10);
  ok("ROC AUC present", typeof body?.roc_curve?.auc === "number");
  ok("PR curve has points", (body?.pr_curve?.points?.length ?? 0) > 10);
  ok("average precision present", typeof body?.pr_curve?.average_precision === "number");
  ok(
    "per-class metrics present",
    typeof body?.per_class?.spam?.precision === "number" &&
      typeof body?.per_class?.ham?.recall === "number"
  );
}

async function testPredict(base, label) {
  await section(`${label} — POST /api/predict`);

  const spam = await post(base, "/api/predict", {
    message: SPAM_SAMPLE,
    threshold: 0.5,
    explain: true,
  });
  ok("spam sample → HTTP 200", spam.status === 200, `got ${spam.status}`);
  ok("spam sample → is_spam true", spam.body?.is_spam === true, JSON.stringify(spam.body?.label));
  ok("spam sample → label spam", spam.body?.label === "spam");
  ok(
    "probabilities sum to 1",
    Math.abs((spam.body?.probabilities?.ham ?? 0) + (spam.body?.probabilities?.spam ?? 0) - 1) < 1e-3
  );
  ok(
    "confidence equals max class probability",
    Math.abs((spam.body?.confidence ?? 0) - Math.max(spam.body?.probabilities?.ham ?? 0, spam.body?.probabilities?.spam ?? 0)) < 1e-4,
    String(spam.body?.confidence)
  );
  ok("latency is a number", typeof spam.body?.latency_ms === "number");
  ok("model name returned", spam.body?.model === "MultinomialNB+TF-IDF");
  ok(
    "token signals returned",
    Array.isArray(spam.body?.signals?.spam) && spam.body.signals.spam.length > 0,
    JSON.stringify(spam.body?.signals?.spam?.slice(0, 3))
  );

  const ham = await post(base, "/api/predict", { message: HAM_SAMPLE, explain: true });
  ok("ham sample → HTTP 200", ham.status === 200, `got ${ham.status}`);
  ok("ham sample → is_spam false", ham.body?.is_spam === false);
  ok("ham sample → label ham", ham.body?.label === "ham");

  const noExplain = await post(base, "/api/predict", {
    message: SPAM_SAMPLE,
    explain: false,
  });
  ok("explain:false → signals omitted", noExplain.body?.signals === null);

  const thresholded = await post(base, "/api/predict", {
    message: SPAM_SAMPLE,
    threshold: 0.5,
    explain: false,
  });
  const p = thresholded.body?.probabilities?.spam ?? 0;
  ok(
    "verdict matches threshold rule",
    thresholded.body?.is_spam === p >= thresholded.body?.threshold,
    `p_spam=${p} threshold=${thresholded.body?.threshold}`
  );
}

async function testValidation(base, label) {
  await section(`${label} — validation & errors`);

  const empty = await post(base, "/api/predict", { message: "   " });
  ok("empty message → 422", empty.status === 422, `got ${empty.status}`);

  const long = await post(base, "/api/predict", { message: "a".repeat(10001) });
  ok("10,001 chars → 422", long.status === 422, `got ${long.status}`);

  const badThreshold = await post(base, "/api/predict", {
    message: "hello",
    threshold: 0.99,
  });
  ok("threshold 0.99 → 422", badThreshold.status === 422, `got ${badThreshold.status}`);

  const badJson = await post(base, "/api/predict", null, '{"message": ');
  ok("malformed JSON → 422", badJson.status === 422, `got ${badJson.status}`);

  const missing = await get(base, "/api/does-not-exist");
  ok("unknown route → 404", missing.status === 404, `got ${missing.status}`);
}

async function testRateLimit() {
  if (process.env.RATE_TEST !== "1") return;
  await section("Node layer — rate limiting (RATE_TEST=1)");
  let limited = 0;
  for (let i = 0; i < 70; i += 1) {
    const res = await fetch(`${API_URL}/api/predict`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "ping test", explain: false }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 429) limited += 1;
  }
  ok("429 after the limit", limited > 0, `${limited} rate-limited responses`);
}

/* -------------------------------------------------------------------------- */
/* Frontend (built SPA) tests                                                 */
/* -------------------------------------------------------------------------- */

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json",
};

function serveDist(distDir) {
  const server = createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const safe = normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
    let file = join(distDir, safe);
    if (!existsSync(file) || statSync(file).isDirectory()) {
      file = join(distDir, "index.html"); // SPA fallback
    }
    try {
      const data = readFileSync(file);
      res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
      res.end(data);
    } catch {
      res.writeHead(500).end("error");
    }
  });
  return new Promise((res) => server.listen(SPA_PORT, "127.0.0.1", () => res(server)));
}

async function testFrontend() {
  const distDir = join(ROOT, "web", "dist");
  if (!existsSync(join(distDir, "index.html"))) {
    await section("Frontend — SKIPPED (run `npm run build` first)");
    return;
  }

  await section("Frontend — built SPA (web/dist)");
  const server = await serveDist(distDir);
  try {
    const routes = ["/", "/dashboard", "/classifier", "/analytics", "/model", "/documentation", "/about"];
    for (const route of routes) {
      const res = await fetch(`${SPA_URL}${route}`, { signal: AbortSignal.timeout(10000) });
      const html = await res.text();
      ok(`${route} → 200`, res.status === 200, `got ${res.status}`);
      ok(`${route} has #root`, html.includes('id="root"'));
      ok(`${route} has a <title>`, /<title>[^<]{10,}<\/title>/.test(html));
    }

    const home = await (await fetch(`${SPA_URL}/`)).text();
    ok("canonical tag present", home.includes('rel="canonical"'));
    ok("Open Graph title present", home.includes('property="og:title"'));
    ok("Twitter card present", home.includes('name="twitter:card"'));
    ok("structured data present", home.includes("application/ld+json"));
    ok(
      "SEO title matches spec",
      home.includes("DIPSPAM") && home.includes("Free AI Spam Message Detector")
    );

    for (const asset of ["/robots.txt", "/sitemap.xml", "/assets/og-image.png", "/assets/logo.svg"]) {
      const res = await fetch(`${SPA_URL}${asset}`, { signal: AbortSignal.timeout(10000) });
      ok(`${asset} → 200`, res.status === 200, `got ${res.status}`);
    }

    const sitemap = await (await fetch(`${SPA_URL}/sitemap.xml`)).text();
    ok("sitemap lists /classifier", sitemap.includes("/classifier"));
    ok("sitemap excludes /history", !sitemap.includes("/history"));
  } finally {
    server.close();
  }
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

async function main() {
  console.log("DIPSPAM end-to-end tests");
  console.log(`  ML   : ${ML_URL}`);
  console.log(`  Node : ${API_URL}`);

  await ensureServices();

  await testHealth(ML_URL, "ML service");
  await testPredict(ML_URL, "ML service");
  await testMetrics(ML_URL, "ML service");

  await testHealth(API_URL, "Node integration layer");
  await testPredict(API_URL, "Node integration layer");
  await testMetrics(API_URL, "Node integration layer");
  await testValidation(API_URL, "Node integration layer");
  await testRateLimit();

  await testFrontend();

  console.log(
    `\n\x1b[1m${passed} passed, ${failures} failed\x1b[0m`
  );
  process.exitCode = failures ? 1 : 0;
}

main()
  .catch((err) => {
    console.error("\n\x1b[31mTest run crashed:\x1b[0m", err?.message || err);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const child of children) {
      try {
        child.kill();
      } catch {
        /* already gone */
      }
    }
  });

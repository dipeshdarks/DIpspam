/**
 * DIPSPAM API client.
 *
 * Everything goes through the Node.js integration layer at /api/*; the Node
 * layer talks to the real Python model over a private service binding. Nothing
 * here ever guesses a result — a failed request is always surfaced as an error.
 */
import axios from "axios";

export const api = axios.create({
  baseURL: "/api",
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
  // Only 2xx/3xx resolve; 4xx/5xx come back as errors with the payload attached.
  validateStatus: (status) => status >= 200 && status < 300,
});

/** Convert any axios failure into an Error with a human-readable message. */
export function toApiError(err) {
  if (err?.isApiError) return err;

  if (err?.response) {
    const detail = err.response.data?.detail;
    let message;
    if (Array.isArray(detail)) {
      message = detail
        .map((d) => (d && typeof d === "object" ? d.msg || JSON.stringify(d) : String(d)))
        .join("; ");
    } else if (typeof detail === "string") {
      message = detail;
    } else {
      message = `Request failed (HTTP ${err.response.status}).`;
    }
    const wrapped = new Error(message);
    wrapped.status = err.response.status;
    wrapped.code = `http_${err.response.status}`;
    wrapped.isApiError = true;
    return wrapped;
  }

  if (err?.code === "ECONNABORTED" || err?.code === "ETIMEDOUT") {
    const wrapped = new Error("The request timed out. Please try again.");
    wrapped.code = "timeout";
    wrapped.isApiError = true;
    return wrapped;
  }

  const wrapped = new Error(
    "Cannot reach the DIPSPAM API right now. Check your connection and try again."
  );
  wrapped.code = "network";
  wrapped.isApiError = true;
  return wrapped;
}

export async function getHealth({ signal } = {}) {
  try {
    const res = await api.get("/health", { signal, timeout: 8000 });
    return res.data;
  } catch (err) {
    throw toApiError(err);
  }
}

export async function getMetrics({ signal } = {}) {
  try {
    const res = await api.get("/metrics", { signal });
    return res.data;
  } catch (err) {
    throw toApiError(err);
  }
}

/**
 * Classify a message with the real model.
 * @param {{message: string, threshold?: number, explain?: boolean}} payload
 */
export async function predict({ message, threshold = 0.5, explain = true }, { signal } = {}) {
  try {
    const res = await api.post(
      "/predict",
      { message, threshold, explain },
      { signal }
    );
    return res.data;
  } catch (err) {
    throw toApiError(err);
  }
}

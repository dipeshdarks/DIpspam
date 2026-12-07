import serverless from "serverless-http";
import app from "./app.js";

/**
 * Vercel Node function handler. The same Express instance is reused by every
 * `api/*.js` entry file so that path handling is identical regardless of which
 * route file Vercel resolves for a given request.
 */
const handler = serverless(app);

export default handler;

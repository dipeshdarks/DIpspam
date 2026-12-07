/** Standalone Express server for local development (not used on Vercel). */
import app from "./app.js";

const port = Number(process.env.API_PORT || 3001);

app.listen(port, "127.0.0.1", () => {
  console.log(`[dipspam] integration layer → http://127.0.0.1:${port}`);
  console.log(
    `[dipspam] ML backend         → ${process.env.ML_BACKEND_URL || "http://127.0.0.1:8000"}`
  );
});

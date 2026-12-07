/**
 * Per-route SEO: unique title, description, canonical, Open Graph and
 * Twitter Card tags plus optional JSON-LD — all applied client-side after the
 * SPA route resolves. The static tags in index.html remain the crawlable
 * baseline for the home page.
 */
import { useEffect } from "react";

export const SITE = {
  name: "DIPSPAM",
  title: "DIPSPAM – Free AI Spam Message Detector | Ham & Spam Classifier",
  description:
    "Detect spam messages online with DIPSPAM, an AI-powered machine learning spam detector. Classify messages as Ham or Spam using TF-IDF and Naive Bayes.",
  url: "https://dipspam.vercel.app",
  repo: "https://github.com/dipeshdarks/DIpspam",
  readme: "https://github.com/dipeshdarks/DIpspam/blob/main/README.md",
  keywords: [
    "free spam message detector",
    "AI spam detector",
    "ham or spam checker",
    "SMS spam classifier",
    "online spam checker",
    "machine learning spam detection",
    "Python spam detection project",
    "TF-IDF text classification",
    "Multinomial Naive Bayes",
    "spam detection using machine learning",
  ],
};

function upsertMeta(attr, key, content) {
  if (!content) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel, href) {
  if (!href) return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function upsertJsonLd(id, data) {
  let el = document.getElementById(id);
  if (!data) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("script");
    el.type = "application/ld+json";
    el.id = id;
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

/**
 * @param {{title?: string, description?: string, path?: string,
 *          keywords?: string[], noindex?: boolean, jsonLd?: object}} opts
 */
export function useSeo(opts = {}) {
  const {
    title,
    description = SITE.description,
    path = "/",
    keywords = SITE.keywords,
    noindex = false,
    jsonLd,
  } = opts;

  useEffect(() => {
    const fullTitle = title ? `${title} | ${SITE.name}` : SITE.title;
    const canonical = `${SITE.url}${path === "/" ? "/" : path}`;

    document.title = fullTitle;
    upsertMeta("name", "description", description);
    upsertMeta("name", "keywords", keywords.join(", "));
    upsertMeta("name", "robots", noindex ? "noindex, nofollow" : "index, follow");
    upsertLink("canonical", canonical);

    upsertMeta("property", "og:title", fullTitle);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:url", canonical);
    upsertMeta("property", "og:type", "website");

    upsertMeta("name", "twitter:title", fullTitle);
    upsertMeta("name", "twitter:description", description);

    upsertJsonLd("route-jsonld", jsonLd ?? null);

    return () => upsertJsonLd("route-jsonld", null);
  }, [title, description, path, keywords, noindex, jsonLd]);
}

export default useSeo;

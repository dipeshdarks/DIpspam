/** @type {import('tailwindcss').Config} */

/** Colours are exposed as RGB channels so Tailwind can apply opacity modifiers
 *  (bg-blue/15, border-spam/40 …) while plain CSS keeps using var(--blue). */
const channel = (name) => `rgb(var(--${name}-rgb) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: channel("bg"),
        "bg-deep": channel("bg-deep"),
        panel: channel("panel"),
        "panel-2": channel("panel-2"),
        border: channel("border"),
        "border-soft": channel("border-soft"),
        text: channel("text"),
        dim: channel("text-dim"),
        faint: channel("text-faint"),
        blue: channel("blue"),
        violet: channel("violet"),
        cyan: channel("cyan"),
        ham: channel("ham"),
        spam: channel("spam"),
        "ham-soft": "var(--ham-soft)",
        "spam-soft": "var(--spam-soft)",
      },
      fontFamily: {
        sans: ['"Inter"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      maxWidth: {
        site: "1200px",
      },
      borderRadius: {
        card: "14px",
      },
    },
  },
  plugins: [],
};

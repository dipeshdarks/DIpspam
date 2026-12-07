import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Code snippet with a copy button (used across the documentation pages). */
export default function CodeBlock({ code, language = "bash", filename, className = "" }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={`overflow-hidden rounded-lg border border-border bg-[var(--code-bg)] ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-faint">
          {filename || language}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-[11px] font-semibold text-dim transition hover:border-blue/60 hover:text-blue"
          aria-label={copied ? "Copied" : "Copy code"}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3 text-xs leading-relaxed text-[#cbd5e1]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

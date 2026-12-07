import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  Github,
  History,
  Home,
  Info,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "../lib/theme.jsx";

const GROUPS = [
  {
    label: "Analyse",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: ShieldCheck, end: true },
      { to: "/analytics", label: "Ham vs Spam", icon: BarChart3 },
      { to: "/classifier", label: "Classifier", icon: Sparkles },
      { to: "/history", label: "History", icon: History },
    ],
  },
  {
    label: "Learn",
    items: [
      { to: "/model", label: "ML Model", icon: Home },
      { to: "/documentation", label: "Documentation", icon: BookOpen },
      { to: "/about", label: "About", icon: Info },
    ],
  },
];

function NavItems({ onNavigate, variant = "side" }) {
  return (
    <>
      <NavLink
        to="/"
        end
        onClick={onNavigate}
        className={({ isActive }) =>
          `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
            isActive
              ? "bg-blue/15 text-blue"
              : variant === "side"
                ? "text-dim hover:bg-panel-2 hover:text-text"
                : "text-dim hover:text-text"
          }`
        }
      >
        <Home className="h-4 w-4" aria-hidden="true" />
        Home
      </NavLink>

      {GROUPS.map((group) => (
        <div key={group.label} className="mt-5">
          <p className="px-3 text-[11px] font-bold uppercase tracking-[0.16em] text-faint">
            {group.label}
          </p>
          <div className="mt-1.5 space-y-0.5">
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-blue/15 text-blue"
                      : variant === "side"
                        ? "text-dim hover:bg-panel-2 hover:text-text"
                        : "text-dim hover:text-text"
                  }`
                }
              >
                <item.icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function ThemeToggle({ className = "" }) {
  const { theme, toggle } = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-dim transition hover:border-blue/60 hover:text-blue ${className}`}
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <img src="/assets/logo.svg" alt="DIPSPAM logo" width="30" height="30" />
      <span className="text-base font-extrabold tracking-tight">
        DIPSPAM <span className="text-blue">AI</span>
      </span>
    </Link>
  );
}

/** App shell: fixed sidebar on desktop, slide-over drawer on mobile. */
export default function Layout({ children }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-panel/80 backdrop-blur lg:flex">
        <div className="px-4 py-5">
          <Brand />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Primary">
          <NavItems />
        </nav>
        <div className="border-t border-border px-3 py-4">
          <a
            href="https://github.com/dipeshdarks/DIpspam"
            target="_blank"
            rel="noopener noreferrer"
            className="mb-3 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-dim transition hover:text-text"
          >
            <Github className="h-4 w-4" aria-hidden="true" />
            GitHub repo
          </a>
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="font-mono text-[11px] text-faint">v1.0.0</span>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-border bg-panel/85 px-4 py-3 backdrop-blur lg:hidden">
        <Brand />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-dim"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {open ? (
          <>
            <motion.div
              key="scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 lg:hidden"
            />
            <motion.aside
              key="drawer"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.22 }}
              className="fixed inset-y-0 right-0 z-50 flex w-72 max-w-[85vw] flex-col border-l border-border bg-panel lg:hidden"
            >
              <div className="flex items-center justify-between px-4 py-4">
                <Brand />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close navigation"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-dim"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto px-3 pb-6" aria-label="Mobile">
                <NavItems onNavigate={() => setOpen(false)} variant="drawer" />
              </nav>
              <div className="border-t border-border px-4 py-4">
                <a
                  href="https://github.com/dipeshdarks/DIpspam"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 text-sm font-medium text-dim"
                >
                  <Github className="h-4 w-4" aria-hidden="true" />
                  GitHub repo
                </a>
              </div>
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <div className="lg:pl-60">
        <main className="mx-auto w-full max-w-site px-4 py-7 sm:px-6 lg:py-10">
          {children}
        </main>
        <footer className="border-t border-border px-4 py-6 sm:px-6">
          <div className="mx-auto flex max-w-site flex-col items-center justify-between gap-3 text-xs text-faint sm:flex-row">
            <p>
              DIPSPAM AI · Real TF-IDF + Multinomial Naive Bayes model · Session data stays in
              your browser.
            </p>
            <nav className="flex gap-4" aria-label="Footer">
              <Link className="hover:text-text" to="/documentation">
                Docs
              </Link>
              <Link className="hover:text-text" to="/model">
                Model
              </Link>
              <a
                className="hover:text-text"
                href="https://github.com/dipeshdarks/DIpspam"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub
              </a>
            </nav>
          </div>
        </footer>
      </div>
    </div>
  );
}

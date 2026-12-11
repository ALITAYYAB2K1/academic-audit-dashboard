"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Lock,
  Mail,
  Moon,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { ApiError } from "@/lib/api";
import { BuCrest } from "@/components/ui/bu-crest";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";

const LIFECYCLE_STEPS = [
  {
    step: "01",
    title: "Cycle Planning & Templates",
    desc: "Clone NCEAC / NBEAC / PEC / HEC checklists with weighted criteria",
  },
  {
    step: "02",
    title: "Versioned Evidence Vault",
    desc: "Program-tagged v1/v2 artifacts with Auditor accept/revise review",
  },
  {
    step: "03",
    title: "Self-Assessment vs. Audit",
    desc: "Side-by-side readiness gap calculation against the 80% HEC target",
  },
  {
    step: "04",
    title: "Findings & NC Logging",
    desc: "Classify Major NC, Minor NC, and OFIs with cycle carry-forward",
  },
  {
    step: "05",
    title: "CAP & Remediation Proof",
    desc: "Root-cause analysis, target dates & mandatory Major NC proof files",
  },
  {
    step: "06",
    title: "Auditor Verification Gate",
    desc: "Independent effectiveness review with remarks-gated reopen loop",
  },
  {
    step: "07",
    title: "Verifiable PDF & ZIP Dossier",
    desc: "SHA-256 signed executive report & streaming departmental ZIP archive",
  },
];

const DEMO_ACCOUNTS = [
  {
    role: "Rector / Director QA",
    code: "SUPER_ADMIN",
    scope: "All 14 Campuses · Head Office",
    email: "rector@bu-qa.edu.pk",
    badgeStyle:
      "bg-[var(--brand-sky-soft)] text-[var(--brand-navy)] dark:text-[var(--brand-sky)] border-[color-mix(in_srgb,var(--brand-sky)_35%,transparent)]",
  },
  {
    role: "E-8 Campus Admin",
    code: "CAMPUS_ADMIN",
    scope: "Manages E-8 Depts, Degrees & Staff",
    email: "admin.isbe8@bu-qa.edu.pk",
    badgeStyle:
      "bg-[var(--brand-gold-soft)] text-[var(--brand-gold)] border-[color-mix(in_srgb,var(--brand-gold)_38%,transparent)]",
  },
  {
    role: "Internal Auditor",
    code: "AUDITOR",
    scope: "Rates Criteria, Reviews Evidence & CAPs",
    email: "auditor@bu-qa.edu.pk",
    badgeStyle:
      "bg-[var(--status-warn-soft)] text-[var(--status-warn)] border-[color-mix(in_srgb,var(--status-warn)_35%,transparent)]",
  },
  {
    role: "CS Dept. Focal",
    code: "DEPT_FOCAL",
    scope: "Self-Assesses, Uploads Evidence & CAPs",
    email: "focal.cs@bu-qa.edu.pk",
    badgeStyle:
      "bg-[var(--status-ok-soft)] text-[var(--status-ok)] border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)]",
  },
];

const DEMO_PASSWORD = "Password123!";

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activeDemoEmail, setActiveDemoEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isAuthenticated, isLoading, router]);

  async function executeLogin(targetEmail: string, targetPassword: string) {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const signedInUser = await login(targetEmail, targetPassword);
      toast.success(`Signed in as ${signedInUser.fullName}`);
      router.replace("/dashboard");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Unable to sign in. Verify the NestJS API is running on port 4000.";
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
      setActiveDemoEmail(null);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMsg("Please enter both your institutional email and password.");
      return;
    }
    void executeLogin(email.trim(), password);
  }

  function handleDemoSignIn(demoEmail: string) {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setActiveDemoEmail(demoEmail);
    void executeLogin(demoEmail, DEMO_PASSWORD);
  }

  return (
    <main className="grid min-h-screen grid-cols-1 lg:grid-cols-[45%_55%]">
      {/* Left Maritime Glass Blueprint Panel (45%) */}
      <section
        className="bg-blueprint-grid relative flex flex-col justify-between overflow-hidden px-7 py-8 text-[#F4EFE4] lg:px-10 lg:py-10"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 85% 12%, rgba(46, 107, 181, 0.24) 0%, transparent 62%), linear-gradient(160deg, #10274D 0%, #091831 100%)",
          borderRight: "1px solid rgba(255,255,255,0.09)",
        }}
      >
        <div className="relative z-10">
          {/* Crest & Institutional Identity */}
          <div className="flex items-center gap-3.5">
            <BuCrest size={48} />
            <div>
              <div className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[#E2AE36]">
                Bahria University · 14 Campuses
              </div>
              <div className="mt-0.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#F4EFE4]/85">
                Quality Assurance Directorate
              </div>
            </div>
          </div>

          <div className="mt-7 border-l-2 border-[#E2AE36] pl-4">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#F4EFE4]/70">
              Module 01 · Institutional Governance
            </div>
            <h1 className="mt-1.5 font-serif text-[30px] font-semibold leading-[1.14] tracking-[-0.02em] text-[#FAF6EE] xl:text-[35px]">
              Academic Mock Audit Portal
            </h1>
            <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-[#D7E2F1]/80">
              Multi-campus compliance ledger for HEC, NCEAC, NBEAC & PEC mock
              audit readiness, versioned evidence review, and proof-backed CAP
              closure.
            </p>
          </div>

          {/* Vertical 7-Node SVG Lifecycle Flowchart */}
          <div className="mt-8">
            <div className="mb-3.5 flex items-center justify-between border-b border-white/12 pb-2">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#E2AE36]">
                7-Stage Audit Lifecycle
              </span>
              <span className="font-mono text-[10.5px] text-[#F4EFE4]/60 tabular-nums">
                HEC · 80.0% TARGET
              </span>
            </div>

            <ol className="relative space-y-0">
              {LIFECYCLE_STEPS.map((item, idx) => (
                <li
                  key={item.step}
                  className="relative flex items-start gap-3.5 pb-3.5 last:pb-0"
                >
                  {idx < LIFECYCLE_STEPS.length - 1 && (
                    <svg
                      className="pointer-events-none absolute left-[13px] top-[28px] h-[calc(100%-22px)] w-[2px]"
                      aria-hidden="true"
                    >
                      <line
                        x1="1"
                        y1="0"
                        x2="1"
                        y2="100%"
                        stroke="rgba(226, 174, 54, 0.45)"
                        strokeWidth="1.5"
                      />
                    </svg>
                  )}
                  <span className="relative z-10 flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-lg border border-[#E2AE36]/50 bg-white/[0.08] font-mono text-[10.5px] font-semibold text-[#F7DF9C] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] tabular-nums">
                    {item.step}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <div className="text-[12.5px] font-semibold leading-tight text-[#FAF6EE]">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-[#C9D6E8]/75">
                      {item.desc}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Footer Rule */}
        <div className="relative z-10 mt-8 flex items-center justify-between border-t border-white/12 pt-4 font-mono text-[10.5px] text-[#F4EFE4]/55">
          <span>BU-QAD · ISO / HEC ALIGNED</span>
          <span>PORTAL v2.0</span>
        </div>
      </section>

      {/* Right Frosted Sign-In Canvas (55%) */}
      <section className="relative flex flex-col items-center justify-center px-5 py-10 sm:px-10 lg:px-14">
        {/* Top-right Theme Toggle */}
        <div className="absolute right-5 top-5">
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            className="rounded-full px-3"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[var(--brand-gold)]" />
                Light
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[var(--brand-navy)]" />
                Dark
              </>
            )}
          </Button>
        </div>

        <div className="w-full max-w-[500px] animate-glass-enter">
          {/* Frosted Glass Sign-In Card */}
          <GlassCard variant="elevated" className="overflow-hidden">
            <div className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-6 py-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-[22px] font-semibold leading-tight text-[var(--ink-primary)]">
                    Directorate Sign In
                  </h2>
                  <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">
                    Authenticate with your Bahria University QA credentials.
                  </p>
                </div>
                <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
                  JWT AUTH
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 px-6 py-6">
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--status-danger)_40%,transparent)] bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--status-danger)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-[12px] font-semibold text-[var(--ink-primary)]"
                >
                  Institutional Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@bu-qa.edu.pk"
                    className="tactile-input w-full py-2.5 pl-9 pr-3 text-[13.5px]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-[12px] font-semibold text-[var(--ink-primary)]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="tactile-input w-full py-2.5 pl-9 pr-3 text-[13.5px]"
                  />
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={submitting && !activeDemoEmail}
                disabled={submitting}
                className="w-full"
              >
                {submitting && !activeDemoEmail
                  ? "Authenticating..."
                  : "Sign In to Audit Portal"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </GlassCard>

          {/* 2x2 One-Click Demo Role Cards */}
          <GlassCard className="mt-5 p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border-glass)] pb-2.5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                <KeyRound className="h-3.5 w-3.5 text-[var(--brand-gold)]" />
                One-Click Role Access
              </div>
              <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                Pass: Password123!
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acct) => {
                const isBusy = submitting && activeDemoEmail === acct.email;
                return (
                  <button
                    key={acct.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoSignIn(acct.email)}
                    className="group flex flex-col items-start rounded-xl border border-[var(--border-glass)] bg-[var(--glass-elevated)] p-3 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--brand-sky)] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[var(--ink-primary)]">
                        {isBusy ? "Signing in..." : acct.role}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold ${acct.badgeStyle}`}
                      >
                        {acct.code}
                      </span>
                    </div>
                    <span className="mt-1 font-mono text-[11px] text-[var(--ink-secondary)]">
                      {acct.email}
                    </span>
                    <span className="mt-1 text-[11px] text-[var(--ink-muted)]">
                      {acct.scope}
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassCard>
        </div>
      </section>
    </main>
  );
}

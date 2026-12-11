"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, KeyRound, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/api";
import { BuCrest } from "@/components/ui/bu-crest";

const LIFECYCLE_STEPS = [
  {
    step: "01",
    title: "Cycle Planning & Scope",
    desc: "Configure academic term, HEC criteria & auditor assignments",
  },
  {
    step: "02",
    title: "Evidence Submission",
    desc: "Department focal persons upload verifiable academic artifacts",
  },
  {
    step: "03",
    title: "Criterion Rating",
    desc: "Auditors evaluate compliance against institutional benchmarks",
  },
  {
    step: "04",
    title: "Findings & NC Logging",
    desc: "Classify Major NC, Minor NC, and Opportunities for Improvement",
  },
  {
    step: "05",
    title: "CAP Submission",
    desc: "Root-cause analysis, corrective action & target closure dates",
  },
  {
    step: "06",
    title: "Auditor Verification",
    desc: "Independent effectiveness check with remarks-gated reopen loop",
  },
  {
    step: "07",
    title: "Verified Closure & HEC Pack",
    desc: "Executive PDF summary & RFC-4180 CSV governance ledger",
  },
];

const DEMO_ACCOUNTS = [
  {
    role: "Rector / Director QA",
    code: "SUPER_ADMIN",
    scope: "All 14 Campuses · Head Office",
    email: "rector@bu-qa.edu.pk",
    badgeClass: "bg-[#0D213D] text-[#F4F0E6] border-[#163156]",
  },
  {
    role: "E-8 Campus Admin",
    code: "CAMPUS_ADMIN",
    scope: "Manages E-8 Depts, Degrees & Staff",
    email: "admin.isbe8@bu-qa.edu.pk",
    badgeClass: "bg-[#163156] text-[#EFE5C8] border-[#B8860B]/50",
  },
  {
    role: "Internal Auditor",
    code: "AUDITOR",
    scope: "Rates Criteria & Verifies CAPs",
    email: "auditor@bu-qa.edu.pk",
    badgeClass: "bg-[#EFE5C8] text-[#7A5907] border-[#B8860B]/40",
  },
  {
    role: "CS Dept. Focal",
    code: "DEPT_FOCAL",
    scope: "Uploads Evidence & CAPs (ISB-E8)",
    email: "focal.cs@bu-qa.edu.pk",
    badgeClass: "bg-[#DCE8E0] text-[#284436] border-[#3E6250]/35",
  },
];

const DEMO_PASSWORD = "Password123!";

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();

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
    <main className="grid min-h-screen grid-cols-1 bg-[#E8E2D5] lg:grid-cols-[45%_55%]">
      {/* Left Institutional Ink Navy Panel (45%) */}
      <section className="navy-blueprint-grid relative flex flex-col justify-between border-b border-[#163156] bg-[#0D213D] px-7 py-8 text-[#F4F0E6] lg:border-b-0 lg:border-r lg:px-10 lg:py-10">
        <div>
          {/* Crest & Institutional Identity */}
          <div className="flex items-center gap-3.5">
            <BuCrest size={48} />
            <div>
              <div className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[#D4A017]">
                Bahria University · Islamabad E-8
              </div>
              <div className="mt-0.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#EFE5C8]/90">
                Quality Assurance Directorate
              </div>
            </div>
          </div>

          <div className="mt-7 border-l-2 border-[#B8860B] pl-4">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#EFE5C8]/75">
              Module 01 · Institutional Governance
            </div>
            <h1 className="mt-1.5 font-serif text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#F4F0E6] xl:text-[34px]">
              Academic Mock Audit Portal
            </h1>
            <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-[#F4F0E6]/75">
              End-to-end compliance ledger for HEC mock audit readiness,
              evidence verification, non-conformity tracking, and corrective
              action closure.
            </p>
          </div>

          {/* Vertical 7-Node Architectural Lifecycle Flowchart */}
          <div className="mt-8">
            <div className="mb-3.5 flex items-center justify-between border-b border-[#F4F0E6]/12 pb-2">
              <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-[#D4A017]">
                7-Stage Audit Lifecycle
              </span>
              <span className="font-mono text-[10.5px] text-[#F4F0E6]/50 tabular-nums">
                HEC · 80.0% TARGET
              </span>
            </div>

            <ol className="relative space-y-0">
              {LIFECYCLE_STEPS.map((item, idx) => (
                <li
                  key={item.step}
                  className="relative flex items-start gap-3.5 pb-3.5 last:pb-0"
                >
                  {/* Vertical SVG Connector Line */}
                  {idx < LIFECYCLE_STEPS.length - 1 && (
                    <span
                      className="absolute left-[13px] top-[24px] h-[calc(100%-16px)] w-[1.5px] bg-[#B8860B]/45"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded border border-[#B8860B]/65 bg-[#163156] font-mono text-[10.5px] font-medium text-[#EFE5C8] tabular-nums">
                    {item.step}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <div className="text-[12.5px] font-semibold leading-tight text-[#F4F0E6]">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-[#F4F0E6]/65">
                      {item.desc}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Footer Rule */}
        <div className="mt-8 flex items-center justify-between border-t border-[#F4F0E6]/12 pt-4 font-mono text-[10.5px] text-[#F4F0E6]/55">
          <span>BU-QAD · ISO / HEC ALIGNED</span>
          <span>PORTAL v1.0</span>
        </div>
      </section>

      {/* Right Warm Parchment Sign-In Canvas (55%) */}
      <section className="flex flex-col items-center justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-[490px]">
          {/* Matte Ivory Sign-In Card */}
          <div className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-6 py-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-[22px] font-semibold leading-tight text-[#182230]">
                    Directorate Sign In
                  </h2>
                  <p className="mt-1 text-[12.5px] text-[#4F5B6B]">
                    Authenticate with your Bahria University QA credentials.
                  </p>
                </div>
                <span className="rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2 py-1 font-mono text-[10.5px] font-medium text-[#4F5B6B]">
                  JWT AUTH
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 px-6 py-6">
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded border border-[#A63232]/45 bg-[#F0DADA] px-3.5 py-2.5 text-[12.5px] text-[#8B2626]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-[12px] font-semibold text-[#182230]"
                >
                  Institutional Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4F5B6B]" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@bu-qa.edu.pk"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] py-2.5 pl-9 pr-3 text-[13.5px] text-[#182230] placeholder:text-[#4F5B6B]/65 transition-colors duration-150 focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-[12px] font-semibold text-[#182230]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4F5B6B]" />
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] py-2.5 pl-9 pr-3 text-[13.5px] text-[#182230] placeholder:text-[#4F5B6B]/65 transition-colors duration-150 focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded bg-[#0D213D] px-4 py-2.5 text-[13.5px] font-semibold text-[#F4F0E6] transition-colors duration-150 hover:bg-[#163156] disabled:cursor-not-allowed disabled:opacity-65 cursor-pointer"
              >
                {submitting && !activeDemoEmail
                  ? "Authenticating..."
                  : "Sign In to Audit Portal"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* 2x2 One-Click Demo Role Cards */}
          <div className="mt-5 rounded-md border border-[#CFC6B4] bg-[#F4F0E6] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[#CFC6B4] pb-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                <KeyRound className="h-3.5 w-3.5 text-[#B8860B]" />
                One-Click Role Access
              </div>
              <span className="font-mono text-[10.5px] text-[#4F5B6B]">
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
                    className="group flex flex-col items-start rounded border border-[#CFC6B4] bg-[#EFEAE0]/75 p-3 text-left transition-colors duration-150 hover:border-[#0D213D] hover:bg-[#EFE5C8]/45 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[#182230] group-hover:text-[#0D213D]">
                        {isBusy ? "Signing in..." : acct.role}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium ${acct.badgeClass}`}
                      >
                        {acct.code}
                      </span>
                    </div>
                    <span className="mt-1 font-mono text-[11px] text-[#4F5B6B]">
                      {acct.email}
                    </span>
                    <span className="mt-1 text-[11px] text-[#4F5B6B]/85">
                      {acct.scope}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

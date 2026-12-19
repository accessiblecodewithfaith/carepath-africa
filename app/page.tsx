"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Loader2,
  MapPin,
  ShieldAlert,
  Stethoscope,
} from "lucide-react";
import lgaCentroids from "@/data/lga-centroids.json";
import BrushHighlight from "@/components/BrushHighlight";

type Urgency = "emergency" | "urgent" | "routine";
type CareLevel = "primary" | "secondary" | "tertiary";

interface RedFlags {
  emergency: boolean;
  matched: string[];
}

interface Assessment {
  urgency: Urgency;
  careLevel: CareLevel;
  servicesNeeded: string[];
  reasoning: string[];
  uncertainties: string[];
}

interface FacilityResult {
  id: string;
  name: string | null;
  level: CareLevel | null;
  type: string | null;
  ownership: string | null;
  lga: string | null;
  lat: number;
  lng: number;
  source: string;
  sourceRecordId: string | null;
  distanceKm: number;
  whyItFits: string;
  unknowns: string[];
}

interface TraceEntry {
  step: string;
  model: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

interface RunResult {
  redflags: RedFlags;
  assessment: Assessment;
  facilities: FacilityResult[];
  referral: string;
  trace: TraceEntry[];
  totals: {
    ms: number;
    costUsd: number;
    costNgn: number;
  };
}

const EXAMPLES = [
  {
    label: "Emergency pregnancy case",
    text: "Pregnant woman, about 8 months, has a severe headache and blurred vision. Her face and hands are swollen. She is conscious and not bleeding.",
  },
  {
    label: "Urgent child fever case",
    text: "3-year-old child with high fever for 2 days, not drinking well, vomiting once, and very sleepy. No convulsions.",
  },
  {
    label: "Routine case",
    text: "Adult with a mild cough and runny nose for 3 days, no fever, eating and drinking normally, no difficulty breathing.",
  },
];

const STEPS = [
  {
    title: "Danger-sign check",
    body: "Deterministic red-flag rules screen for danger signs before any AI runs.",
    Icon: ShieldAlert,
  },
  {
    title: "Care assessment",
    body: "Fireworks Nexus assesses urgency, care level and services needed, without diagnosing.",
    Icon: Stethoscope,
  },
  {
    title: "Facility match",
    body: "The three closest suitable facilities are ranked by distance from the LGA centre.",
    Icon: MapPin,
  },
  {
    title: "Referral you approve",
    body: "An editable referral note is drafted for you to review, edit and approve.",
    Icon: ClipboardCheck,
  },
];

const STEP_LABELS: Record<string, string> = {
  redflags: "Danger-sign check",
  assess: "Assess case",
  "match-facilities": "Match facilities",
  "explain-matches": "Explain matches",
  "draft-referral": "Draft referral",
};

function formatMs(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${ms} ms`;
}

function formatUsd(usd: number): string {
  return `$${usd.toFixed(6)}`;
}

function formatNgn(ngn: number): string {
  return `\u20a6${ngn.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function urgencyPillClasses(urgency: Urgency): string {
  if (urgency === "emergency") return "bg-clay text-white border-clay";
  if (urgency === "urgent") return "bg-ochre text-ink border-ochreDeep/40";
  return "bg-leaf text-white border-leaf";
}

function levelLabel(level: CareLevel): string {
  if (level === "primary") return "Primary";
  if (level === "secondary") return "Secondary";
  return "Tertiary";
}

function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={className}
      role="img"
      aria-label="CarePath Africa logo"
    >
      <path
        d="M20 3 C12 3 6 9 6 17 C6 27 20 37 20 37 C20 37 34 27 34 17 C34 9 28 3 20 3 Z"
        fill="#F2B705"
      />
      <path
        d="M20 9.5 C13.5 12 13 20.5 20 26.5 C27 20.5 26.5 12 20 9.5 Z"
        fill="#3E8E41"
      />
      <path
        d="M20 12.5 C20 17 20 21 20 25"
        stroke="#FAF6EE"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export default function HomePage() {
  const [caseText, setCaseText] = useState("");
  const [lga, setLga] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [referralDraft, setReferralDraft] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [copyState, setCopyState] = useState<"copied" | "manual" | null>(null);

  async function runAssessment() {
    setLoading(true);
    setError(null);
    setResult(null);
    setReferralDraft("");
    setReviewed(false);
    setCopyState(null);

    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseText, lga }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          payload && typeof payload.error === "string"
            ? payload.error
            : `The request failed (HTTP ${response.status}). Please try again.`;
        throw new Error(message);
      }

      const data = payload as RunResult;
      setResult(data);
      setReferralDraft(data.referral);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while running the assessment."
      );
    } finally {
      setLoading(false);
    }
  }

  async function approveAndCopy() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(referralDraft);
      } else {
        const temp = document.createElement("textarea");
        temp.value = referralDraft;
        temp.style.position = "fixed";
        temp.style.opacity = "0";
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        document.body.removeChild(temp);
      }
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    }
  }

  return (
    <div className="min-h-screen bg-cream font-sans text-ink">
      {/* Top nav */}
      <header className="sticky top-0 z-30 border-b border-sand bg-cream/90 backdrop-blur">
        <nav
          aria-label="Main navigation"
          className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6"
        >
          <a href="#top" className="flex items-center gap-2.5 rounded-md">
            <LogoMark className="h-9 w-9" />
            <span className="font-serif text-xl text-ink">CarePath Africa</span>
          </a>
          <a
            href="#referral-tool"
            className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink/85"
          >
            Start a referral
          </a>
        </nav>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-2 lg:gap-12 lg:pb-20 lg:pt-20">
          <div>
            <h1 className="font-serif text-4xl leading-[1.08] text-ink sm:text-5xl lg:text-6xl">
              The right care, at the{" "}
              <BrushHighlight color="ochre">right place</BrushHighlight>, faster.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-ink/70 sm:text-lg">
              Evidence-backed referral support for community health workers in Lagos. Powered by
              Fireworks Nexus.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href="#referral-tool"
                className="rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-ink/85"
              >
                Start a referral
              </a>
              <a
                href="#how-it-works"
                className="rounded-lg border border-ink px-5 py-3 text-sm font-semibold text-ink transition hover:bg-ink hover:text-white"
              >
                How it works
              </a>
            </div>
          </div>

          <div className="relative mx-auto flex w-full max-w-md items-center justify-center py-8 lg:py-10">
            <div
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ochre sm:h-80 sm:w-80"
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 400 400"
              className="absolute inset-0 h-full w-full"
              fill="none"
            >
              <path
                d="M35 305 C 105 250, 175 355, 295 300"
                stroke="#3E8E41"
                strokeWidth="26"
                strokeLinecap="round"
                opacity="0.85"
              />
              <path
                d="M65 85 C 130 35, 245 55, 335 105"
                stroke="#D98E04"
                strokeWidth="18"
                strokeLinecap="round"
                opacity="0.75"
              />
            </svg>

            <div className="relative z-10 w-full max-w-sm rounded-2xl border border-sand bg-white p-6 shadow-soft sm:p-8">
              <div className="divide-y divide-sand">
                <div className="pb-5">
                  <p className="font-serif text-5xl leading-none text-ink sm:text-6xl">2,798</p>
                  <p className="mt-2 text-sm font-medium text-ink/65">facilities mapped</p>
                </div>
                <div className="py-5">
                  <p className="font-serif text-5xl leading-none text-ink sm:text-6xl">20</p>
                  <p className="mt-2 text-sm font-medium text-ink/65">Lagos LGAs</p>
                </div>
                <div className="pt-5">
                  <p className="font-serif text-4xl leading-none text-ink sm:text-5xl">~seconds</p>
                  <p className="mt-2 text-sm font-medium text-ink/65">per referral</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="scroll-mt-24 border-y border-sand bg-white/50"
        >
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <h2 className="font-serif text-3xl text-ink sm:text-4xl">How it works</h2>
            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step) => (
                <article
                  key={step.title}
                  className="rounded-2xl border border-sand bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-ochre/25 text-ochreDeep">
                    <step.Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink/65">{step.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Referral tool */}
        <section id="referral-tool" className="scroll-mt-24">
          <div className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6 sm:py-16">
            <div>
              <h2 className="font-serif text-3xl text-ink sm:text-4xl">
                Start a <BrushHighlight color="leaf">referral</BrushHighlight>
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-ink/65 sm:text-base">
                Describe the case, choose the LGA, and review the assessment, facility matches and
                referral draft. You make the final decision.
              </p>
            </div>

            <div className="rounded-2xl border border-sand bg-white p-5 shadow-soft sm:p-7">
              <label htmlFor="case-text" className="block text-sm font-semibold text-ink">
                Case description
              </label>
              <textarea
                id="case-text"
                value={caseText}
                onChange={(e) => setCaseText(e.target.value)}
                rows={5}
                placeholder="Describe the patient, symptoms, duration, and any danger signs..."
                className="mt-2 w-full rounded-xl border border-sand bg-cream/60 p-3.5 text-sm text-ink placeholder:text-ink/40 transition focus:border-ochreDeep focus:bg-white"
              />

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                  Examples:
                </span>
                {EXAMPLES.map((example) => (
                  <button
                    key={example.label}
                    type="button"
                    onClick={() => setCaseText(example.text)}
                    className="rounded-full border border-sand bg-cream px-3.5 py-1.5 text-xs font-medium text-ink/75 transition hover:border-ochreDeep hover:bg-ochre/20 hover:text-ink"
                  >
                    {example.label}
                  </button>
                ))}
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label htmlFor="lga" className="block text-sm font-semibold text-ink">
                    Lagos LGA
                  </label>
                  <select
                    id="lga"
                    value={lga}
                    onChange={(e) => setLga(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-sand bg-cream/60 p-3 text-sm text-ink transition focus:border-ochreDeep focus:bg-white"
                  >
                    <option value="">Select an LGA</option>
                    {lgaCentroids.map((item) => (
                      <option key={item.lga} value={item.lga}>
                        {item.lga}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={runAssessment}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-ink px-6 py-3 text-sm font-semibold text-white transition hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {loading ? "Assessing..." : "Assess"}
                </button>
              </div>
            </div>

            {loading && (
              <div
                role="status"
                className="flex items-center gap-3 rounded-2xl border border-sand bg-white p-5 text-sm text-ink/70 shadow-soft"
              >
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-ochreDeep" aria-hidden="true" />
                Running danger-sign check, assessment, facility matching and referral drafting. This
                can take a little while...
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-clay/40 bg-clay/5 p-5"
              >
                <p className="text-sm font-semibold text-clay">Could not complete the assessment</p>
                <p className="mt-1 text-sm text-ink/75">{error}</p>
                <button
                  type="button"
                  onClick={runAssessment}
                  disabled={loading}
                  className="mt-4 rounded-lg border border-ink px-4 py-2 text-sm font-semibold text-ink transition hover:bg-ink hover:text-white disabled:opacity-60"
                >
                  Retry
                </button>
              </div>
            )}

            {result && (
              <div className="animate-fade-in-up space-y-6">
                {result.redflags.emergency && (
                  <section
                    role="alert"
                    className="flex gap-3.5 rounded-2xl bg-clay p-5 text-white shadow-soft sm:p-6"
                  >
                    <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-white" aria-hidden="true" />
                    <div>
                      <p className="text-lg font-bold uppercase tracking-wide text-white">
                        Emergency
                      </p>
                      <p className="mt-1 text-sm text-white/95">
                        Danger signs were detected. Refer urgently and escalate care now.
                      </p>
                      <ul className="mt-3 space-y-1.5 text-sm font-semibold text-white">
                        {result.redflags.matched.map((sign) => (
                          <li key={sign} className="flex items-start gap-2">
                            <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
                            <span>{sign}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </section>
                )}

                <section className="rounded-2xl border border-sand bg-white p-5 shadow-soft sm:p-7">
                  <h2 className="font-serif text-2xl text-ink">Assessment</h2>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${urgencyPillClasses(
                        result.assessment.urgency
                      )}`}
                    >
                      Urgency: {result.assessment.urgency}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-sand bg-cream px-3 py-1 text-xs font-bold uppercase tracking-wide text-ink/75">
                      Care level: {levelLabel(result.assessment.careLevel)}
                    </span>
                  </div>

                  <div className="mt-5">
                    <h3 className="text-sm font-semibold text-ink">Services needed</h3>
                    {result.assessment.servicesNeeded.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {result.assessment.servicesNeeded.map((service) => (
                          <span
                            key={service}
                            className="rounded-full bg-leaf/10 px-3 py-1 text-xs font-medium text-leaf ring-1 ring-leaf/20"
                          >
                            {service}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-ink/50">None listed.</p>
                    )}
                  </div>

                  <div className="mt-6 grid gap-6 sm:grid-cols-2">
                    <div>
                      <h3 className="text-sm font-semibold text-ink">Reasoning</h3>
                      <ul className="mt-2.5 space-y-2 text-sm text-ink/75">
                        {result.assessment.reasoning.map((item, index) => (
                          <li key={`${index}-${item}`} className="flex items-start gap-2.5">
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-leaf"
                              aria-hidden="true"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-ink">Uncertain</h3>
                      <ul className="mt-2.5 space-y-2 text-sm text-ink/75">
                        {result.assessment.uncertainties.length > 0 ? (
                          result.assessment.uncertainties.map((item, index) => (
                            <li key={`${index}-${item}`} className="flex items-start gap-2.5">
                              <AlertCircle
                                className="mt-0.5 h-4 w-4 shrink-0 text-ochreDeep"
                                aria-hidden="true"
                              />
                              <span>{item}</span>
                            </li>
                          ))
                        ) : (
                          <li>None listed.</li>
                        )}
                      </ul>
                    </div>
                  </div>
                </section>

                <section>
                  <h2 className="font-serif text-2xl text-ink">Best-matching facilities</h2>
                  <div className="mt-4 grid gap-4 md:grid-cols-3">
                    {result.facilities.map((facility) => (
                      <article
                        key={facility.id}
                        className="flex h-full flex-col rounded-2xl border border-sand bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <h3 className="font-serif text-xl leading-snug text-ink sm:text-2xl">
                          {facility.name ?? "Unnamed facility"}
                        </h3>
                        <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
                          <span className="rounded-full bg-sand/70 px-2.5 py-0.5 font-medium text-ink/75">
                            {facility.level ? levelLabel(facility.level) : "Level unknown"}
                          </span>
                          <span className="rounded-full bg-sand/70 px-2.5 py-0.5 font-medium text-ink/75">
                            {facility.ownership ?? "Ownership unknown"}
                          </span>
                        </div>

                        <div className="mt-4">
                          <p className="font-serif text-3xl leading-none text-ink">
                            {facility.distanceKm.toFixed(1)}
                            <span className="ml-1 font-sans text-sm font-medium text-ink/60">km</span>
                          </p>
                          <p className="mt-1.5 text-xs text-ink/55">
                            from {facility.lga ?? "Unknown"} LGA centre
                          </p>
                        </div>

                        <p className="mt-3 text-sm leading-relaxed text-ink/70">
                          {facility.whyItFits}
                        </p>

                        <a
                          href={`https://www.google.com/maps?q=${facility.lat},${facility.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-leaf underline decoration-leaf/30 underline-offset-2 transition hover:text-ink"
                        >
                          <MapPin className="h-4 w-4" aria-hidden="true" />
                          Open in Maps
                        </a>

                        <div className="mt-auto pt-5">
                          <p className="break-words text-xs text-ink/50">
                            Source: {facility.source} &middot; record{" "}
                            {facility.sourceRecordId ?? "unknown"}
                          </p>

                          <div className="mt-3 rounded-xl bg-sand/70 p-3.5">
                            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink/65">
                              Unknowns
                            </h4>
                            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-ink/70">
                              {facility.unknowns.map((item, index) => (
                                <li key={`${index}-${item}`}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-sand bg-white p-5 shadow-soft sm:p-7">
                  <h2 className="font-serif text-2xl text-ink">Referral note</h2>
                  <p className="mt-1.5 text-sm text-ink/65">
                    Review and edit this draft before sharing it. You are responsible for the final
                    referral.
                  </p>
                  <textarea
                    aria-label="Editable referral note"
                    value={referralDraft}
                    onChange={(e) => {
                      setReferralDraft(e.target.value);
                      setCopyState(null);
                    }}
                    rows={16}
                    className="paper-lines mt-4 w-full rounded-xl border border-sand p-4 font-mono text-sm text-ink focus:border-ochreDeep"
                  />
                  <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={reviewed}
                      onChange={(e) => {
                        setReviewed(e.target.checked);
                        if (!e.target.checked) setCopyState(null);
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-sand accent-leaf"
                    />
                    <span>I have reviewed and edited this referral</span>
                  </label>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={approveAndCopy}
                      disabled={!reviewed || !referralDraft.trim()}
                      className="rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Approve &amp; Copy
                    </button>
                    {copyState === "copied" && (
                      <span className="text-sm font-semibold text-leaf">Copied ✓</span>
                    )}
                    {copyState === "manual" && (
                      <span className="text-sm text-clay">
                        Approved, but copying failed. Please copy the text manually.
                      </span>
                    )}
                  </div>
                </section>

                <details className="group rounded-2xl border border-sand bg-sand/60 p-5 sm:p-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-md [&::-webkit-details-marker]:hidden">
                    <h2 className="font-serif text-xl text-ink sm:text-2xl">
                      Technical details: how Fireworks Nexus routed this referral
                    </h2>
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-ink/60 transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-2 text-xs text-ink/55">
                    Estimated using default per-token rates.
                  </p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-ink/10 text-xs uppercase tracking-wide text-ink/50">
                          <th className="px-2 py-2.5 pr-4 font-semibold">Step</th>
                          <th className="px-2 py-2.5 pr-4 font-semibold">Model</th>
                          <th className="px-2 py-2.5 pr-4 font-semibold">Time</th>
                          <th className="px-2 py-2.5 pr-4 font-semibold">Tokens</th>
                          <th className="px-2 py-2.5 font-semibold">Est. cost (USD)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.trace.map((entry, index) => (
                          <tr
                            key={`${entry.step}-${index}`}
                            className="border-b border-ink/10 last:border-b-0"
                          >
                            <td className="px-2 py-2.5 pr-4 font-medium text-ink">
                              {STEP_LABELS[entry.step] ?? entry.step}
                            </td>
                            <td className="px-2 py-2.5 pr-4 font-mono text-xs text-ink/70">
                              {entry.model}
                            </td>
                            <td className="px-2 py-2.5 pr-4 text-ink/75">{formatMs(entry.ms)}</td>
                            <td className="px-2 py-2.5 pr-4 text-ink/75">
                              {entry.inputTokens} in / {entry.outputTokens} out
                            </td>
                            <td className="px-2 py-2.5 font-mono text-xs text-ink/75">
                              {formatUsd(entry.costUsd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-ink/20 text-sm font-bold text-ink">
                          <td className="px-2 py-3 pr-4" colSpan={2}>
                            Total
                          </td>
                          <td className="px-2 py-3 pr-4">{formatMs(result.totals.ms)}</td>
                          <td className="px-2 py-3 pr-4" />
                          <td className="px-2 py-3">
                            {formatUsd(result.totals.costUsd)} / {formatNgn(result.totals.costNgn)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </details>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-ink text-cream">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p className="max-w-md text-sm font-medium text-cream">
            Decision support only. Not a diagnosis. The health worker makes the final decision.
          </p>
          <div className="space-y-1 text-sm text-cream/75 md:text-right">
            <p>Facility data: GRID3 NGA Health Facilities</p>
            <p>Built with Fireworks Nexus</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

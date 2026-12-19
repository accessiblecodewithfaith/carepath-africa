"use client";

import { useState } from "react";
import lgaCentroids from "@/data/lga-centroids.json";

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

function urgencyStyles(urgency: Urgency): string {
  if (urgency === "emergency") return "bg-red-100 text-red-800 border-red-300";
  if (urgency === "urgent") return "bg-amber-100 text-amber-800 border-amber-300";
  return "bg-emerald-100 text-emerald-800 border-emerald-300";
}

function levelLabel(level: CareLevel): string {
  if (level === "primary") return "Primary";
  if (level === "secondary") return "Secondary";
  return "Tertiary";
}

export default function HomePage() {
  const [caseText, setCaseText] = useState("");
  const [lga, setLga] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [referralDraft, setReferralDraft] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [approved, setApproved] = useState(false);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  async function runAssessment() {
    setLoading(true);
    setError(null);
    setResult(null);
    setReferralDraft("");
    setReviewed(false);
    setApproved(false);
    setCopyMessage(null);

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
      setApproved(true);
      setCopyMessage("Referral approved and copied to clipboard.");
    } catch {
      setApproved(true);
      setCopyMessage("Referral approved, but copying failed. Please select and copy the text manually.");
    }
  }

  return (
    <div className="min-h-screen pb-24">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-6">
          <h1 className="text-2xl font-bold tracking-tight text-teal-900">CarePath Africa</h1>
          <p className="mt-1 text-sm text-slate-600">
            Referral decision support for health workers in Lagos
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <label htmlFor="case-text" className="block text-sm font-semibold text-slate-800">
            Case description
          </label>
          <textarea
            id="case-text"
            value={caseText}
            onChange={(e) => setCaseText(e.target.value)}
            rows={5}
            placeholder="Describe the patient, symptoms, duration, and any danger signs..."
            className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Examples:
            </span>
            {EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                onClick={() => setCaseText(example.text)}
                className="rounded-full border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800"
              >
                {example.label}
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="lga" className="block text-sm font-semibold text-slate-800">
                Lagos LGA
              </label>
              <select
                id="lga"
                value={lga}
                onChange={(e) => setLga(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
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
              className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Assessing..." : "Assess"}
            </button>
          </div>
        </section>

        {loading && (
          <section className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
            Running danger-sign check, assessment, facility matching and referral drafting. This can
            take a little while...
          </section>
        )}

        {error && (
          <section className="rounded-xl border border-red-300 bg-red-50 p-4">
            <p className="text-sm font-semibold text-red-800">Could not complete the assessment</p>
            <p className="mt-1 text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={runAssessment}
              disabled={loading}
              className="mt-3 rounded-lg border border-red-400 bg-white px-4 py-1.5 text-sm font-semibold text-red-800 transition hover:bg-red-100 disabled:opacity-60"
            >
              Retry
            </button>
          </section>
        )}

        {result && (
          <>
            {result.redflags.emergency && (
              <section
                role="alert"
                className="rounded-xl border-2 border-red-500 bg-red-50 p-5"
              >
                <p className="text-lg font-bold uppercase tracking-wide text-red-700">
                  Emergency
                </p>
                <p className="mt-1 text-sm text-red-800">
                  Danger signs were detected. Refer urgently and escalate care now.
                </p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm font-medium text-red-800">
                  {result.redflags.matched.map((sign) => (
                    <li key={sign}>{sign}</li>
                  ))}
                </ul>
              </section>
            )}

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">Assessment</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${urgencyStyles(
                    result.assessment.urgency
                  )}`}
                >
                  Urgency: {result.assessment.urgency}
                </span>
                <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Care level: {levelLabel(result.assessment.careLevel)}
                </span>
              </div>

              <div className="mt-4">
                <h3 className="text-sm font-semibold text-slate-800">Services needed</h3>
                {result.assessment.servicesNeeded.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {result.assessment.servicesNeeded.map((service) => (
                      <span
                        key={service}
                        className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 ring-1 ring-teal-200"
                      >
                        {service}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">None listed.</p>
                )}
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">Reasoning</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                    {result.assessment.reasoning.map((item, index) => (
                      <li key={`${index}-${item}`}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-amber-800">Uncertain</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
                    {result.assessment.uncertainties.length > 0 ? (
                      result.assessment.uncertainties.map((item, index) => (
                        <li key={`${index}-${item}`}>{item}</li>
                      ))
                    ) : (
                      <li>None listed.</li>
                    )}
                  </ul>
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900">Best-matching facilities</h2>
              <div className="mt-3 grid gap-4 md:grid-cols-3">
                {result.facilities.map((facility) => (
                  <article
                    key={facility.id}
                    className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <h3 className="text-base font-bold text-slate-900">
                      {facility.name ?? "Unnamed facility"}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {facility.level ? levelLabel(facility.level) : "Level unknown"}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {facility.ownership ?? "Ownership unknown"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-700">
                      <span className="font-semibold">{facility.lga ?? "Unknown"} LGA</span>{" "}
                      &middot; {facility.distanceKm.toFixed(1)} km from LGA centre
                    </p>
                    <p className="mt-2 text-sm text-slate-600">{facility.whyItFits}</p>

                    <a
                      href={`https://www.google.com/maps?q=${facility.lat},${facility.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 text-sm font-semibold text-teal-700 underline decoration-teal-300 underline-offset-2 hover:text-teal-900"
                    >
                      Open in Google Maps
                    </a>

                    <p className="mt-3 break-words text-xs text-slate-500">
                      Source: {facility.source} &middot; record{" "}
                      {facility.sourceRecordId ?? "unknown"}
                    </p>

                    <div className="mt-3">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                        Unknowns
                      </h4>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-amber-900">
                        {facility.unknowns.map((item, index) => (
                          <li key={`${index}-${item}`}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">Referral note</h2>
              <p className="mt-1 text-sm text-slate-600">
                Review and edit this draft before sharing it. You are responsible for the final
                referral.
              </p>
              <textarea
                aria-label="Editable referral note"
                value={referralDraft}
                onChange={(e) => {
                  setReferralDraft(e.target.value);
                  setApproved(false);
                  setCopyMessage(null);
                }}
                rows={16}
                className="mt-3 w-full rounded-lg border border-slate-300 p-3 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
              />
              <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(e) => {
                    setReviewed(e.target.checked);
                    if (!e.target.checked) {
                      setApproved(false);
                      setCopyMessage(null);
                    }
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>I have reviewed and edited this referral</span>
              </label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={approveAndCopy}
                  disabled={!reviewed || !referralDraft.trim()}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Approve &amp; Copy
                </button>
                {approved && (
                  <span className="text-sm font-medium text-emerald-700">
                    Approved
                  </span>
                )}
                {copyMessage && <span className="text-sm text-slate-600">{copyMessage}</span>}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Run trace - routed by Fireworks Nexus Auto
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                      <th className="px-2 py-2 pr-4 font-semibold">Step</th>
                      <th className="px-2 py-2 pr-4 font-semibold">Model</th>
                      <th className="px-2 py-2 pr-4 font-semibold">Time</th>
                      <th className="px-2 py-2 pr-4 font-semibold">Tokens</th>
                      <th className="px-2 py-2 font-semibold">Cost (USD)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.trace.map((entry, index) => (
                      <tr key={`${entry.step}-${index}`} className="border-b border-slate-100">
                        <td className="px-2 py-2 pr-4 font-medium text-slate-800">
                          {STEP_LABELS[entry.step] ?? entry.step}
                        </td>
                        <td className="px-2 py-2 pr-4 font-mono text-xs text-slate-700">
                          {entry.model}
                        </td>
                        <td className="px-2 py-2 pr-4 text-slate-700">{formatMs(entry.ms)}</td>
                        <td className="px-2 py-2 pr-4 text-slate-700">
                          {entry.inputTokens} in / {entry.outputTokens} out
                        </td>
                        <td className="px-2 py-2 font-mono text-xs text-slate-700">
                          {formatUsd(entry.costUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="text-sm font-semibold text-slate-900">
                      <td className="px-2 py-2 pr-4" colSpan={2}>
                        Total
                      </td>
                      <td className="px-2 py-2 pr-4">{formatMs(result.totals.ms)}</td>
                      <td className="px-2 py-2 pr-4" />
                      <td className="px-2 py-2">
                        {formatUsd(result.totals.costUsd)} / {formatNgn(result.totals.costNgn)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="fixed bottom-0 left-0 right-0 z-10 border-t border-slate-200 bg-white px-4 py-2.5 text-center text-xs text-slate-600">
        Decision support only. Not a diagnosis. The health worker makes the final decision.
      </footer>
    </div>
  );
}

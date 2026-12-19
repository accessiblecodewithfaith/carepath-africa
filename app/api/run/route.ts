import { NextResponse } from "next/server";
import { z } from "zod";
import facilitiesData from "@/data/facilities.json";
import centroidsData from "@/data/lga-centroids.json";
import { checkRedFlags } from "@/lib/redflags";
import { sendJson, sendMessages, usdToNgn, type ChatMessage } from "@/lib/llm";
import { haversineKm } from "@/lib/geo";

export const runtime = "nodejs";
export const maxDuration = 90;

type Level = "primary" | "secondary" | "tertiary";

interface Facility {
  id: string;
  name: string | null;
  level: Level | null;
  type: string | null;
  ownership: string | null;
  lga: string | null;
  lat: number | null;
  lng: number | null;
  source: string;
  sourceRecordId: string | null;
}

interface Centroid {
  lga: string;
  lat: number;
  lng: number;
}

interface TraceEntry {
  step: string;
  model: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

const facilities = facilitiesData as Facility[];
const centroids = centroidsData as Centroid[];

const assessmentSchema = z.object({
  urgency: z.enum(["emergency", "urgent", "routine"]),
  careLevel: z.enum(["primary", "secondary", "tertiary"]),
  servicesNeeded: z.array(z.string()),
  reasoning: z.array(z.string()),
  uncertainties: z.array(z.string()),
});

const explainSchema = z.object({
  explanations: z.array(
    z.object({
      id: z.string(),
      whyItFits: z.string(),
      unknowns: z.array(z.string()),
    })
  ),
});

const REVIEW_LINE = "Prepared with CarePath decision support. Reviewed by: ________";

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body. Expected JSON." }, { status: 400 });
  }

  const input = (body ?? {}) as { caseText?: unknown; lga?: unknown };
  const caseText = typeof input.caseText === "string" ? input.caseText.trim() : "";
  const lga = typeof input.lga === "string" ? input.lga.trim() : "";

  if (!caseText) {
    return NextResponse.json(
      { error: "Please enter a case description before running the assessment." },
      { status: 400 }
    );
  }
  if (!lga) {
    return NextResponse.json({ error: "Please select an LGA." }, { status: 400 });
  }

  const centroid = centroids.find((c) => c.lga === lga);
  if (!centroid) {
    return NextResponse.json(
      { error: `Unknown LGA "${lga}". Please choose one of the 20 Lagos State LGAs.` },
      { status: 400 }
    );
  }

  const trace: TraceEntry[] = [];

  try {
    // a. Deterministic red-flag check (code)
    const redflagStart = Date.now();
    const redflags = checkRedFlags(caseText);
    trace.push({
      step: "redflags",
      model: "code",
      ms: Date.now() - redflagStart,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    });

    // b. Assessment (LLM)
    const assessMessages: ChatMessage[] = [
      {
        role: "system",
        content: [
          "You are a cautious decision-support assistant for community health workers and primary-care nurses in Lagos State, Nigeria.",
          "You DO NOT diagnose. You never name a definitive diagnosis as fact. You support triage and referral decisions only.",
          "Be cautious: when in doubt, err toward a higher urgency and a higher level of care.",
          "List explicitly what is uncertain in the uncertainties array.",
          "Return ONLY strict JSON with this exact shape:",
          '{"urgency":"emergency"|"urgent"|"routine","careLevel":"primary"|"secondary"|"tertiary","servicesNeeded":string[],"reasoning":string[],"uncertainties":string[]}',
          "urgency: how fast the patient needs to be seen. careLevel: primary = health centre/PHC, secondary = general hospital, tertiary = teaching/specialist hospital.",
          "servicesNeeded: short names of services or capabilities that would be needed (e.g. 'emergency obstetric care', 'paediatric assessment', 'intravenous fluids'), not facility names.",
          "reasoning: short bullet points explaining the triage decision. uncertainties: short bullet points on missing information or unclear findings.",
        ].join("\n"),
      },
      {
        role: "user",
        content: [
          `LGA: ${lga}`,
          `Deterministic danger-sign check: ${
            redflags.emergency ? `EMERGENCY flags matched: ${redflags.matched.join("; ")}` : "no danger signs matched"
          }`,
          "Case description from the health worker:",
          caseText,
        ].join("\n"),
      },
    ];

    const assessResult = await sendJson(assessMessages, assessmentSchema);
    trace.push({
      step: "assess",
      model: assessResult.servedModel,
      ms: assessResult.ms,
      inputTokens: assessResult.inputTokens,
      outputTokens: assessResult.outputTokens,
      costUsd: assessResult.costUsd,
    });

    const assessment = { ...assessResult.data };

    // Safety override: red flags force emergency urgency and at least secondary care.
    if (redflags.emergency) {
      if (assessment.urgency !== "emergency") {
        assessment.urgency = "emergency";
        assessment.reasoning = [
          "Danger signs were detected by the deterministic check, so urgency is forced to emergency.",
          ...assessment.reasoning,
        ];
      }
      if (assessment.careLevel === "primary") {
        assessment.careLevel = "secondary";
        assessment.reasoning = [
          "Danger signs were detected by the deterministic check, so the level of care is raised to at least secondary.",
          ...assessment.reasoning,
        ];
      }
    }

    // c. Match facilities (code)
    const matchStart = Date.now();
    const allowedLevels: Level[] =
      assessment.urgency === "emergency" || assessment.urgency === "urgent"
        ? ["secondary", "tertiary"]
        : Array.from(new Set<Level>([assessment.careLevel, "primary"]));

    const matched = facilities
      .filter(
        (f): f is Facility & { level: Level; lat: number; lng: number } =>
          f.level !== null &&
          allowedLevels.includes(f.level) &&
          f.lat !== null &&
          f.lng !== null
      )
      .map((f) => ({
        ...f,
        distanceKm: round(haversineKm(centroid, { lat: f.lat, lng: f.lng }), 1),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 3);

    trace.push({
      step: "match-facilities",
      model: "code",
      ms: Date.now() - matchStart,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    });

    // d. Explain matches (LLM)
    const explainMessages: ChatMessage[] = [
      {
        role: "system",
        content: [
          "You help a health worker understand why a shortlist of facilities fits a case.",
          "Use ONLY facts present in the facility data provided. Never invent services, equipment, staff, beds, or opening hours.",
          "Do not claim that any service is available unless it is explicitly listed in the facility data. Service availability is not in this dataset.",
          "For each facility, write ONE short sentence on why it fits (based only on level, type, ownership, LGA and distance) and a list of unknowns.",
          "Include 'Service availability not confirmed - call ahead' in unknowns for every facility.",
          "Return ONLY strict JSON with this exact shape:",
          '{"explanations":[{"id":string,"whyItFits":string,"unknowns":string[]}]}',
          "Return one explanation for every facility id provided, using the exact ids.",
        ].join("\n"),
      },
      {
        role: "user",
        content: JSON.stringify(
          {
            caseText,
            lga,
            urgency: assessment.urgency,
            careLevel: assessment.careLevel,
            servicesNeeded: assessment.servicesNeeded,
            facilities: matched.map((f) => ({
              id: f.id,
              name: f.name,
              level: f.level,
              type: f.type,
              ownership: f.ownership,
              lga: f.lga,
              distanceKm: f.distanceKm,
              source: f.source,
            })),
          },
          null,
          2
        ),
      },
    ];

    const explainResult = await sendJson(explainMessages, explainSchema);
    trace.push({
      step: "explain-matches",
      model: explainResult.servedModel,
      ms: explainResult.ms,
      inputTokens: explainResult.inputTokens,
      outputTokens: explainResult.outputTokens,
      costUsd: explainResult.costUsd,
    });

    const explanationById = new Map(
      explainResult.data.explanations.map((e) => [e.id, e] as const)
    );
    const CALL_AHEAD = "Service availability not confirmed - call ahead";

    const facilitiesOut = matched.map((f) => {
      const explanation = explanationById.get(f.id);
      const unknowns = explanation?.unknowns?.length
        ? [...explanation.unknowns]
        : [CALL_AHEAD, "Facility details have not been independently validated"];
      if (!unknowns.some((u) => /service availability/i.test(u))) {
        unknowns.unshift(CALL_AHEAD);
      }
      return {
        ...f,
        whyItFits:
          explanation?.whyItFits?.trim() ||
          `This ${f.level} facility (${f.type ?? "type unknown"}, ${f.ownership ?? "ownership unknown"}) is in ${f.lga ?? "an unknown LGA"}, about ${f.distanceKm} km from the ${lga} LGA centroid.`,
        unknowns,
      };
    });

    // e. Draft referral (LLM)
    const primaryFacility = facilitiesOut[0];
    const alternatives = facilitiesOut.slice(1, 3);

    const referralMessages: ChatMessage[] = [
      {
        role: "system",
        content: [
          "You draft referral notes for community health workers and primary-care nurses in Lagos State, Nigeria.",
          "You DO NOT diagnose. Do not state a definitive diagnosis. Write in plain, simple English suitable for a referral letter.",
          "The health worker will review, edit and approve the note before it is used.",
          "Include these sections as plain text:",
          "1. Patient summary (from the case description only; do not invent age, sex, or history)",
          "2. Reason for referral (triage reasoning, not a diagnosis)",
          "3. Urgency",
          "4. Referred-to facility, plus 2 alternatives with their LGA and level",
          "5. What the patient should bring (e.g. any available records, medicines, identification, and a contact person; keep it practical)",
          `6. End with this exact line on its own: ${REVIEW_LINE}`,
          "If information is missing, say it is not stated rather than guessing.",
          "Return plain text only, no markdown code fences.",
        ].join("\n"),
      },
      {
        role: "user",
        content: JSON.stringify(
          {
            caseText,
            lga,
            redflags,
            assessment,
            facilities: facilitiesOut.map((f) => ({
              name: f.name,
              level: f.level,
              type: f.type,
              ownership: f.ownership,
              lga: f.lga,
              distanceKm: f.distanceKm,
              unknowns: f.unknowns,
            })),
            referredTo: primaryFacilityOrNull(primaryFacility),
            alternatives: alternatives.map((f) => ({ name: f.name, lga: f.lga, level: f.level })),
            requiredClosingLine: REVIEW_LINE,
          },
          null,
          2
        ),
      },
    ];

    const referralResult = await sendMessages(referralMessages, { temperature: 0.2, maxTokens: 900 });
    trace.push({
      step: "draft-referral",
      model: referralResult.servedModel,
      ms: referralResult.ms,
      inputTokens: referralResult.inputTokens,
      outputTokens: referralResult.outputTokens,
      costUsd: referralResult.costUsd,
    });

    let referral = referralResult.data.trim();
    if (!referral.includes(REVIEW_LINE)) {
      referral = `${referral}\n\n${REVIEW_LINE}`;
    }

    const totalMs = trace.reduce((sum, t) => sum + t.ms, 0);
    const totalCostUsd = trace.reduce((sum, t) => sum + t.costUsd, 0);

    return NextResponse.json({
      redflags,
      assessment,
      facilities: facilitiesOut,
      referral,
      trace,
      totals: {
        ms: totalMs,
        costUsd: round(totalCostUsd, 6),
        costNgn: round(usdToNgn(totalCostUsd), 2),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "The assessment could not be completed. Please try again.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

function primaryFacilityOrNull(facility: (Facility & { distanceKm: number }) | undefined) {
  if (!facility) return null;
  return {
    name: facility.name,
    level: facility.level,
    type: facility.type,
    ownership: facility.ownership,
    lga: facility.lga,
    distanceKm: facility.distanceKm,
  };
}

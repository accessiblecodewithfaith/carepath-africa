Build a lean, working Next.js 14 app (App Router, TypeScript, Tailwind) in the current folder, named "carepath-africa". Ship fast, keep it simple: no database, no auth, no maps library.



PRODUCT

CarePath Africa is a decision-support tool for community health workers and primary-care nurses in Lagos State, Nigeria. It never diagnoses. Flow: the health worker types a case description and picks a Lagos LGA → the app returns urgency, level of care needed, services needed, the 3 best-matching facilities with cited evidence, and an editable referral note that the worker must review and approve. All AI runs through Fireworks Nexus Auto.



FILES TO CREATE



1\. data/facilities.json

Array of { id, name, level: "primary"|"secondary"|"tertiary", type, ownership, lga, lat, lng, source, sourceRecordId }.

For now create 12 clearly fake placeholder entries spread across Lagos LGAs, named "SAMPLE Facility 1", "SAMPLE Facility 2", etc., with source "SAMPLE DATA - replace with GRID3". Never invent real facility names.



2\. scripts/prepare-facilities.ts

Converts a GRID3 Nigeria health facilities CSV or GeoJSON (file path as CLI argument) into data/facilities.json: Lagos State only, map columns to the schema above, use null for anything unknown, never guess values. Print a summary (count by level and LGA) and the original column names. Add an npm script "prepare:facilities".



3\. data/lga-centroids.json

All 20 Lagos LGAs with approximate centroid lat/lng.



4\. lib/redflags.ts

Deterministic danger-sign rules, no AI: convulsions/seizure, unconscious/unresponsive, severe bleeding, difficulty breathing, chest pain, pregnancy with severe headache or blurred vision or swelling, infant/baby with high fever, severe dehydration. Returns { emergency: boolean, matched: string\[] }.



5\. lib/llm.ts

OpenAI-compatible client using the "openai" npm package.

Env vars: LLM\_BASE\_URL (default "https://api.fireworks.ai/inference/v1"), LLM\_API\_KEY, LLM\_MODEL (default "auto" = Fireworks Nexus Auto), USD\_PER\_M\_INPUT (default 0.5), USD\_PER\_M\_OUTPUT (default 1.5), USD\_NGN (default 1550).

Export a function that sends messages and returns { data, requestedModel, servedModel: response.model, ms, inputTokens, outputTokens, costUsd } using the response "usage" field. Support a JSON mode helper that validates output with a zod schema and retries once on invalid JSON.



6\. app/api/run/route.ts

Input: { caseText, lga }. Run these steps and log each to a "trace" array { step, model ("code" for non-AI steps), ms, inputTokens, outputTokens, costUsd }:

&#x20; a. redflags check (code).

&#x20; b. assess (LLM): strict JSON { urgency: "emergency"|"urgent"|"routine", careLevel: "primary"|"secondary"|"tertiary", servicesNeeded: string\[], reasoning: string\[], uncertainties: string\[] }. System prompt: you support health workers, you do not diagnose, be cautious, list what is uncertain. If redflags.emergency is true, force urgency "emergency" and careLevel at least "secondary".

&#x20; c. match facilities (code): filter by careLevel (emergency/urgent → secondary or tertiary; routine → matching level or primary), rank by haversine distance from the LGA centroid, take the top 3, include distanceKm.

&#x20; d. explain matches (LLM): for each facility, one sentence on why it fits and a list of "unknowns" (e.g. "Service availability not confirmed - call ahead"). Never claim a service that is not in the facility data.

&#x20; e. draft referral (LLM): plain text with patient summary, reason for referral, urgency, referred-to facility plus 2 alternatives, what the patient should bring, and the line "Prepared with CarePath decision support. Reviewed by: \_\_\_\_\_\_\_\_".

Return { redflags, assessment, facilities, referral, trace, totals: { ms, costUsd, costNgn } }.

Handle errors: empty input returns 400 with a clear message; model failures return a clean error the UI can show.



7\. app/page.tsx (single page, clean and simple)

\- Header "CarePath Africa" with subtitle "Referral decision support for health workers in Lagos".

\- Case textarea with 3 example buttons that fill it (one emergency pregnancy case, one urgent child fever case, one routine case).

\- LGA dropdown from lga-centroids.json, and an "Assess" button with a loading state.

\- Results: a red EMERGENCY banner listing matched danger signs when triggered; an assessment card with urgency, care level, services, a "Reasoning" list and an "Uncertain" list; 3 facility cards showing name, level, ownership, distance, a Google Maps link (https://www.google.com/maps?q=lat,lng), "Source: <source> · record <sourceRecordId>", and unknowns; an editable referral textarea, a checkbox "I have reviewed and edited this referral", and an "Approve \& Copy" button disabled until the box is ticked.

\- A "Run trace - routed by Fireworks Nexus Auto" panel: a table of each step with the model that served it, time, tokens and cost, plus total time and total cost in USD and NGN.

\- Error message with a Retry button if the API fails.

\- Fixed footer: "Decision support only. Not a diagnosis. The health worker makes the final decision."



8\. Project files

\- .env.example with the env vars above and empty LLM\_API\_KEY. Make sure .env.local is in .gitignore.

\- README.md: what it is, who it is for, how it uses Fireworks Nexus (built with Claude Code routed through Nexus Auto; at runtime every AI step calls model "auto" and the trace shows which model Nexus chose), setup steps, env vars, how to load GRID3 data, safety design (deterministic danger-sign check first, no diagnosis, human approval required), limitations (facility data is non-validated, service availability unknown, Lagos only, sample data until GRID3 is loaded), future work.

\- MIT LICENSE.



When done: run npm install, make sure "npm run build" passes with no type errors, fix any errors, then tell me exactly how to run it locally.


# CarePath Africa

CarePath Africa is a lean referral decision-support tool for community health workers and primary-care nurses in Lagos State, Nigeria. It never diagnoses. A health worker describes a case and selects a Lagos LGA; the app returns urgency, the level of care needed, services needed, the 3 best-matching facilities with cited evidence, and an editable referral note that the worker must review and approve.

## Who it is for

- Community health workers (CHWs) and primary-care nurses in Lagos State
- Supervisors and primary-care teams who want a transparent, auditable triage and referral aid
- Developers and researchers adapting the workflow to other states or datasets

## How it uses Fireworks Nexus

- This project was built with Claude Code routed through Fireworks Nexus Auto.
- At runtime, every AI step calls the model configured by `LLM_MODEL`, which defaults to `"auto"` (Fireworks Nexus Auto).
- The "Run trace - routed by Fireworks Nexus Auto" panel shows each step, the model that actually served it, latency, tokens, and estimated cost, plus total time and cost in USD and NGN.
- Non-AI steps (danger-sign check, facility matching) are logged in the same trace with model `code`.
- JSON-mode LLM calls are validated with zod schemas and retried once if the response is invalid JSON.

## Setup

Requires Node.js 18.17+ (Node 20+ recommended).

```bash
npm install
cp .env.example .env.local
# Edit .env.local and set LLM_API_KEY to your Fireworks API key
npm run dev
```

Open http://localhost:3000.

Production build:

```bash
npm run build
npm start
```

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `LLM_BASE_URL` | `https://api.fireworks.ai/inference/v1` | OpenAI-compatible API base URL |
| `LLM_API_KEY` | (required) | Fireworks API key |
| `LLM_MODEL` | `auto` | Model name; `auto` lets Fireworks Nexus choose |
| `USD_PER_M_INPUT` | `0.5` | Estimated USD cost per million input tokens |
| `USD_PER_M_OUTPUT` | `1.5` | Estimated USD cost per million output tokens |
| `USD_NGN` | `1550` | NGN per USD for cost display |

Copy `.env.example` to `.env.local`. `.env.local` is gitignored.

## Loading GRID3 data

The repo ships with 12 clearly fake placeholder facilities (`SAMPLE Facility 1` ... `SAMPLE Facility 12`) marked `SAMPLE DATA - replace with GRID3`. Never use the placeholders for real referrals.

To load GRID3 Nigeria health facilities data (CSV or GeoJSON):

```bash
npm run prepare:facilities -- path/to/grid3-health-facilities.csv
# or
npm run prepare:facilities -- path/to/grid3-health-facilities.geojson
```

The script:

- Filters to Lagos State only (requires a recognizable state column)
- Maps recognized columns to the facility schema (`id`, `name`, `level`, `type`, `ownership`, `lga`, `lat`, `lng`, `source`, `sourceRecordId`)
- Uses `null` for unknown or missing values and never guesses values
- Prints the original column names, the column mapping, and counts by level and LGA
- Writes `data/facilities.json`

Restart the dev server after replacing the data.

## Safety design

- **Deterministic danger-sign check first.** `lib/redflags.ts` checks for convulsions/seizure, unconscious/unresponsive, severe bleeding, difficulty breathing, chest pain, pregnancy with severe headache/blurred vision/swelling, infant/baby with fever, and severe dehydration using plain rules, before any AI runs.
- **Emergency override.** If the danger-sign check fires, the API forces urgency to `emergency` and raises the level of care to at least `secondary`.
- **No diagnosis.** Prompts instruct the model to support triage and referral, never to diagnose, to be cautious, and to list uncertainties.
- **No invented services.** Facility explanations may only use facts in the facility data; every facility lists unknowns such as "Service availability not confirmed - call ahead".
- **Human approval required.** The referral note is editable, and "Approve & Copy" stays disabled until the worker ticks "I have reviewed and edited this referral".
- **Transparent trace.** Every step records the model that served it (or `code`), time, tokens, and estimated cost.

## Limitations

- Facility data is sample/placeholder until GRID3 is loaded, and is not validated in the field.
- Service availability, staffing, capacity, and opening hours are unknown and not in the dataset.
- Lagos State only (20 LGAs).
- Distances are straight-line haversine distances from approximate LGA centroids, not travel time or road distance.
- AI outputs can be wrong or incomplete; the health worker makes the final decision.
- Cost figures are estimates based on configured per-token prices and exchange rate.

## Future work

- Load and validate real GRID3 Nigeria facility data, and add a facility data validation workflow
- Add service availability and capacity information, plus phone numbers and opening hours
- Road travel time and routing instead of straight-line distance
- Support for other Nigerian states and additional languages (e.g. Yoruba, Pidgin)
- Audit logging of approved referrals and feedback loops from health workers
- Offline/low-bandwidth mode for community health workers
- Automated evaluation suite for danger-sign rules and model outputs

## License

MIT. See `LICENSE`.

import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";

type RawRecord = Record<string, unknown>;

interface FacilityOut {
  id: string;
  name: string | null;
  level: "primary" | "secondary" | "tertiary" | null;
  type: string | null;
  ownership: string | null;
  lga: string | null;
  lat: number | null;
  lng: number | null;
  source: string;
  sourceRecordId: string | null;
}

interface ParsedInput {
  columns: string[];
  rows: RawRecord[];
  geoCoordinates?: Array<[number, number] | null>;
}

const SOURCE_BASE = "GRID3 NGA Health Facilities";

const CANDIDATES = {
  state: ["state", "statename", "statecode", "admin1name", "admin1"],
  name: ["facilityname", "name", "facility", "healthfacilityname", "hfname"],
  level: ["facilitylevel", "level", "carelevel", "facilitytier", "tier"],
  type: [
    "facilityleveloption",
    "facilitytype",
    "typeoffacility",
    "facilitycategory",
    "category",
    "type",
  ],
  ownership: [
    "ownership",
    "ownership_type",
    "operator",
    "managingauthority",
    "facilityownership",
    "owner",
    "ownershiptype",
    "sector",
  ],
  ownershipType: ["ownershiptype", "ownershipsubtype", "managingauthoritytype"],
  lga: [
    "lga",
    "lganame",
    "localgovernment",
    "localgovernmentarea",
    "localgovernmentname",
    "localgovernmentname",
    "lgacode",
  ],
  lat: ["latitude", "lat", "y", "gpsy", "gpslat", "facilitylat", "facilitylatitude"],
  lng: [
    "longitude",
    "lng",
    "lon",
    "long",
    "x",
    "gpsx",
    "gpslon",
    "gpslong",
    "facilitylng",
    "facilitylon",
    "facilitylongitude",
  ],
  id: ["globalid", "nhfruid", "objectid", "uid", "recordid", "facilityid", "id"],
  lastUpdated: ["lastupdated", "last_update", "updated"],
};

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findColumn(columns: string[], candidates: string[]): string | null {
  const byNormalized = new Map<string, string>();
  for (const col of columns) {
    const norm = normalizeKey(col);
    if (!byNormalized.has(norm)) byNormalized.set(norm, col);
  }
  for (const candidate of candidates) {
    const match = byNormalized.get(normalizeKey(candidate));
    if (match) return match;
  }
  return null;
}

function cleanString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/\u00a0/g, " ").trim();
  if (!text) return null;
  const lower = text.toLowerCase();
  if (["n/a", "na", "unknown", "null", "none", "-"].includes(lower)) return null;
  return text;
}

function parseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = cleanString(value);
  if (text === null) return null;
  const num = Number(text);
  return Number.isFinite(num) ? num : null;
}

function parseLevel(value: unknown): "primary" | "secondary" | "tertiary" | null {
  const text = cleanString(value);
  if (!text) return null;
  const lower = text.toLowerCase();
  if (/\bprimary\b/.test(lower)) return "primary";
  if (/\bsecondary\b/.test(lower)) return "secondary";
  if (/\btertiary\b/.test(lower)) return "tertiary";
  return null;
}

function parseOwnership(ownership: unknown, ownershipType: unknown): string | null {
  const base = cleanString(ownership);
  const detail = cleanString(ownershipType);
  if (base && detail) return `${base} - ${detail}`;
  return base ?? detail;
}

function parseCsv(content: string): ParsedInput {
  const parsed = Papa.parse<RawRecord>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });
  if (parsed.errors.length > 0) {
    const first = parsed.errors[0];
    console.warn(`CSV parse warning (row ${first.row ?? "?"}): ${first.message}`);
  }
  const columns = (parsed.meta.fields ?? []).filter((f): f is string => Boolean(f));
  return { columns, rows: parsed.data };
}

function parseGeoJson(content: string): ParsedInput {
  const parsed = JSON.parse(content) as {
    type?: string;
    features?: Array<{
      id?: string | number;
      properties?: Record<string, unknown> | null;
      geometry?: { type?: string; coordinates?: unknown } | null;
    }>;
  };

  if (!parsed || !Array.isArray(parsed.features)) {
    throw new Error("GeoJSON file does not contain a 'features' array.");
  }

  const columnSet = new Set<string>();
  const rows: RawRecord[] = [];
  const geoCoordinates: Array<[number, number] | null> = [];

  for (const feature of parsed.features) {
    const props: Record<string, unknown> = { ...(feature.properties ?? {}) };
    if (feature.id !== undefined && feature.id !== null && props.id === undefined) {
      props.id = feature.id;
    }
    for (const key of Object.keys(props)) columnSet.add(key);
    rows.push(props);

    let coord: [number, number] | null = null;
    const geom = feature.geometry;
    if (
      geom &&
      geom.type === "Point" &&
      Array.isArray(geom.coordinates) &&
      geom.coordinates.length >= 2
    ) {
      const lng = parseNumber(geom.coordinates[0]);
      const lat = parseNumber(geom.coordinates[1]);
      if (lat !== null && lng !== null) coord = [lng, lat];
    }
    geoCoordinates.push(coord);
  }

  return { columns: Array.from(columnSet), rows, geoCoordinates };
}

interface LgaLookup {
  canonical: Map<string, string>;
  aliases: Map<string, string>;
}

function loadLgaLookup(): LgaLookup {
  const centroidsPath = path.join(process.cwd(), "data", "lga-centroids.json");
  const canonical = new Map<string, string>();
  const aliases = new Map<string, string>();

  try {
    const centroids = JSON.parse(fs.readFileSync(centroidsPath, "utf8")) as Array<{ lga: string }>;
    for (const c of centroids) {
      canonical.set(normalizeKey(c.lga), c.lga);
    }
  } catch {
    // If centroids are unavailable, fall back to spelling fixes only.
  }

  const explicitAliases: Record<string, string> = {
    "ajeromi/ifelodun": "Ajeromi-Ifelodun",
    "amuwo odofin": "Amuwo-Odofin",
    "ibeju/lekki": "Ibeju-Lekki",
    "ifako/ijaye": "Ifako-Ijaiye",
    "ifako/ijaiye": "Ifako-Ijaiye",
    "oshodi/isolo": "Oshodi-Isolo",
  };
  for (const [alias, target] of Object.entries(explicitAliases)) {
    aliases.set(normalizeKey(alias), target);
  }

  return { canonical, aliases };
}

function normalizeLga(value: unknown, lookup: LgaLookup): string | null {
  const text = cleanString(value);
  if (!text) return null;
  const key = normalizeKey(text);
  const direct = lookup.canonical.get(key);
  if (direct) return direct;
  const aliased = lookup.aliases.get(key);
  if (aliased) {
    return lookup.canonical.get(normalizeKey(aliased)) ?? aliased;
  }
  return null;
}

function deriveVersion(rows: RawRecord[], lastUpdatedCol: string | null): string | null {
  if (!lastUpdatedCol) return null;
  let latest: string | null = null;
  for (const row of rows) {
    const value = cleanString(row[lastUpdatedCol]);
    if (!value) continue;
    if (!latest || value > latest) latest = value;
  }
  return latest;
}

function main() {
  const inputPath = process.argv[2];
  if (!inputPath) {
    console.error("Usage: npm run prepare:facilities -- <path-to-grid3-file.csv|.geojson>");
    process.exit(1);
  }

  const absoluteInput = path.resolve(process.cwd(), inputPath);
  if (!fs.existsSync(absoluteInput)) {
    console.error(`File not found: ${absoluteInput}`);
    process.exit(1);
  }

  const content = fs.readFileSync(absoluteInput, "utf8");
  const ext = path.extname(absoluteInput).toLowerCase();

  let parsed: ParsedInput;
  if (ext === ".csv") {
    parsed = parseCsv(content);
  } else if (ext === ".geojson" || ext === ".json") {
    parsed = parseGeoJson(content);
  } else {
    console.error(`Unsupported file extension "${ext}". Provide a .csv or .geojson file.`);
    process.exit(1);
  }

  console.log("Original column names:");
  for (const col of parsed.columns) console.log(`  - ${col}`);
  if (parsed.geoCoordinates) {
    console.log("  - (geometry Point coordinates are read as [lng, lat])");
  }
  console.log("");

  const cols = {
    state: findColumn(parsed.columns, CANDIDATES.state),
    name: findColumn(parsed.columns, CANDIDATES.name),
    level: findColumn(parsed.columns, CANDIDATES.level),
    type: findColumn(parsed.columns, CANDIDATES.type),
    ownership: findColumn(parsed.columns, CANDIDATES.ownership),
    ownershipType: findColumn(parsed.columns, CANDIDATES.ownershipType),
    lga: findColumn(parsed.columns, CANDIDATES.lga),
    lat: findColumn(parsed.columns, CANDIDATES.lat),
    lng: findColumn(parsed.columns, CANDIDATES.lng),
    id: findColumn(parsed.columns, CANDIDATES.id),
    lastUpdated: findColumn(parsed.columns, CANDIDATES.lastUpdated),
  };

  console.log("Mapped columns:");
  for (const [field, col] of Object.entries(cols)) {
    console.log(`  - ${field}: ${col ?? "(not found - will use null)"}`);
  }
  console.log("");

  if (!cols.state) {
    console.error(
      "No state column found. Cannot filter to Lagos State safely. Add/rename a state column and retry."
    );
    process.exit(1);
  }

  const version = deriveVersion(parsed.rows, cols.lastUpdated);
  const source = version ? `${SOURCE_BASE} (version ${version})` : SOURCE_BASE;
  const lgaLookup = loadLgaLookup();

  const out: FacilityOut[] = [];
  let lagosRows = 0;
  let unmappedLga = 0;

  parsed.rows.forEach((row, index) => {
    const state = cleanString(row[cols.state as string]);
    if (!state || !/^lagos\b/i.test(state)) return;
    lagosRows++;

    const sourceRecordId = cols.id ? cleanString(row[cols.id]) : null;
    const id = sourceRecordId
      ? `grid3-${sourceRecordId}`
      : `grid3-row-${index + 1}`;

    let lat = cols.lat ? parseNumber(row[cols.lat]) : null;
    let lng = cols.lng ? parseNumber(row[cols.lng]) : null;

    if ((lat === null || lng === null) && parsed.geoCoordinates) {
      const coord = parsed.geoCoordinates[index];
      if (coord) {
        lng = lng ?? coord[0];
        lat = lat ?? coord[1];
      }
    }

    const lga = cols.lga ? normalizeLga(row[cols.lga], lgaLookup) : null;
    if (cols.lga && cleanString(row[cols.lga]) && lga === null) unmappedLga++;

    out.push({
      id,
      name: cols.name ? cleanString(row[cols.name]) : null,
      level: cols.level ? parseLevel(row[cols.level]) : null,
      type: cols.type ? cleanString(row[cols.type]) : null,
      ownership: cols.ownership
        ? parseOwnership(
            row[cols.ownership],
            cols.ownershipType ? row[cols.ownershipType] : null
          )
        : null,
      lga,
      lat,
      lng,
      source,
      sourceRecordId,
    });
  });

  const outputPath = path.join(process.cwd(), "data", "facilities.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(out, null, 2)}\n`, "utf8");

  const missingLevel = out.filter((f) => f.level === null).length;
  const missingCoords = out.filter((f) => f.lat === null || f.lng === null).length;

  console.log(`Source: ${source}`);
  console.log(`Total rows read: ${parsed.rows.length}`);
  console.log(`Lagos State facilities written: ${lagosRows}`);
  console.log(`Missing level: ${missingLevel}`);
  console.log(`Missing coordinates (lat or lng): ${missingCoords}`);
  console.log(`Unmapped Lagos LGA values (set to null): ${unmappedLga}`);
  console.log(`Wrote: ${outputPath}`);
  console.log("");

  const byLevel = new Map<string, number>();
  const byLga = new Map<string, number>();
  for (const f of out) {
    const levelKey = f.level ?? "unknown";
    const lgaKey = f.lga ?? "unknown";
    byLevel.set(levelKey, (byLevel.get(levelKey) ?? 0) + 1);
    byLga.set(lgaKey, (byLga.get(lgaKey) ?? 0) + 1);
  }

  console.log("Count by level:");
  for (const [level, count] of Array.from(byLevel.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    console.log(`  - ${level}: ${count}`);
  }

  console.log("");
  console.log("Count by LGA:");
  for (const [lga, count] of Array.from(byLga.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    console.log(`  - ${lga}: ${count}`);
  }
}

main();

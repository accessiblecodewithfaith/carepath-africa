export interface RedFlagResult {
  emergency: boolean;
  matched: string[];
}

interface Rule {
  label: string;
  test: (text: string) => boolean;
}

const PREGNANCY = /\b(?:pregnan\w*|antenatal|expecting|gestation\w*|trimester|gravid)\b/i;
const SEVERE_HEADACHE = /\b(?:severe|worst|thunderclap)\s+headache\b|\bheadache\b[^.]*\b(?:severe|blurred vision|vision changes?)\b/i;
const BLURRED_VISION = /\bblurr?ed\s+vision\b|\bvision\s+(?:changes?|loss|problems?)\b|\bblurry\s+vision\b|\bcan(?:'|no)?t\s+see\s+(?:clearly|well)\b/i;
const SWELLING = /\bswelling\b|\bswollen\s+(?:face|hands|feet|legs|ankles)\b|\bpuffy\s+(?:face|hands)\b/i;

const INFANT = /\b(?:infant|baby|babies|newborn|neonate|neonatal|new-born)\b|\bunder\s+(?:one|1|3|6)\s+(?:month|year)s?\b|\b(?:[0-9]|1[0-2])\s*months?[- ]old\b|\b(?:[0-9]|[1-5][0-9])\s*(?:days?|weeks?)[- ]old\b/i;
const FEVER = /\bhigh\s+fever\b|\bfever\b|\btemperature\b|\bhot\s+to\s+touch\b|\bburning\s+up\b|\bpyrexi\w*/i;

const RULES: Rule[] = [
  {
    label: "Convulsions or seizure",
    test: (t) =>
      /\bconvuls\w*|\bseizur\w*|\bfebrile\s+fits?\b|\b(?:having|had|with)\s+fits?\b|\bjerking\s+(?:movements?|limbs?)\b/i.test(
        t
      ),
  },
  {
    label: "Unconscious or unresponsive",
    test: (t) =>
      /\bunconscious\w*|\bunresponsiv\w*|\bnot\s+responding\b|\bnot\s+woken\b|\bcannot\s+be\s+woken\b|\bcan(?:'|no)?t\s+(?:be\s+)?wake\b|\bwon(?:'|no)?t\s+wake\b|\bunable\s+to\s+wake\b|\bpassed\s+out\b|\bcoma\b|\bunrousable\b/i.test(
        t
      ),
  },
  {
    label: "Severe bleeding",
    test: (t) =>
      /\bsevere\s+bleed\w*|\bheavy\s+bleed\w*|\bbleeding\s+(?:heavily|a\s+lot|profusely)\b|\bprofuse\s+bleed\w*|\bha?emorrhag\w*|\blarge\s+amount\s+of\s+blood\b|\bbleeding\s+that\s+won(?:'|no)?t\s+stop\b/i.test(
        t
      ),
  },
  {
    label: "Difficulty breathing",
    test: (t) =>
      /\bdifficulty\s+breathing\b|\btrouble\s+breathing\b|\bcan(?:'|no)?t\s+breathe\b|\bunable\s+to\s+breathe\b|\bshortness\s+of\s+breath\b|\bstruggling\s+to\s+breathe\b|\bgasping\b|\blabou?red\s+breathing\b|\bbreathless\b|\bsevere\s+respiratory\s+distress\b/i.test(
        t
      ),
  },
  {
    label: "Chest pain",
    test: (t) => /\bchest\s+pain\b|\bpain\s+in\s+(?:the\s+)?chest\b|\bchest\s+tightness\b/i.test(t),
  },
  {
    label: "Pregnancy with severe headache, blurred vision, or swelling",
    test: (t) =>
      PREGNANCY.test(t) && (SEVERE_HEADACHE.test(t) || BLURRED_VISION.test(t) || SWELLING.test(t)),
  },
  {
    label: "Infant or baby with fever",
    test: (t) => INFANT.test(t) && FEVER.test(t),
  },
  {
    label: "Severe dehydration",
    test: (t) =>
      /\bsevere\s+dehydrat\w*|\bdehydrat\w*[^.]*\bsevere\b|\bsunken\s+eyes\b|\bno\s+tears\b|\bnot\s+pass(?:ing)?\s+(?:any\s+)?urine\b|\bno\s+urine\b|\bskin\s+(?:pinch|turgor)\b|\bvery\s+dry\s+(?:mouth|tongue)\b|\bdry\s+mouth\b[^.]*\bletharg\w*/i.test(
        t
      ),
  },
];

export function checkRedFlags(text: string): RedFlagResult {
  const matched: string[] = [];
  for (const rule of RULES) {
    try {
      if (rule.test(text)) matched.push(rule.label);
    } catch {
      // Never let a malformed rule block the deterministic safety check.
    }
  }
  return { emergency: matched.length > 0, matched };
}

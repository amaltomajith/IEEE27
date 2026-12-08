/** christ: CHRIST-affiliated delegates, national: non-CHRIST Indian delegates, international: foreign delegates. */
export type Region = "christ" | "national" | "international";
export type Tier = "early" | "regular";

export type FeeRow = {
  category: string;
  /** One flat rate for CHRIST-affiliated delegates, with no early bird tier; null where the category does not apply. */
  christ: number | null;
  national: Record<Tier, number>;
  international: Record<Tier, number>;
};

export const regions: { v: Region; label: string; short: string }[] = [
  { v: "christ", label: "CHRIST-Affiliated", short: "CHRIST" },
  { v: "national", label: "Non-CHRIST (INR)", short: "Non-CHRIST" },
  { v: "international", label: "Foreign (USD)", short: "Foreign" },
];

export const feeDeadlines: Record<Tier, { label: string; date: string; display: string }> = {
  early: { label: "Early Bird", date: "2027-01-15", display: "Before 15 January 2027" },
  regular: { label: "Regular", date: "2027-01-30", display: "Before 30 January 2027" },
};

// Non-CHRIST national fees include 18% GST, as in the committee's fee table (regular Attendee is 1500 as given there).
export const fees: FeeRow[] = [
  { category: "UG / PG Students", christ: 1000, national: { early: 1180, regular: 3540 }, international: { early: 100, regular: 150 } },
  { category: "Faculty / PhD Scholars", christ: 1500, national: { early: 2360, regular: 4720 }, international: { early: 200, regular: 250 } },
  { category: "Industry", christ: null, national: { early: 5900, regular: 7080 }, international: { early: 300, regular: 350 } },
  { category: "Attendee", christ: 500, national: { early: 1180, regular: 1500 }, international: { early: 150, regular: 200 } },
];

export const feeFor = (f: FeeRow, region: Region, tier: Tier): number | null =>
  region === "christ" ? f.christ : f[region][tier];

export const feeNotes = [
  "Registration fees include conference kit, access to all sessions, lunch, and refreshments.",
  "For CHRIST affiliation participants, GST is excluded.",
  "Fees for non-CHRIST national delegates include GST.",
  "Only registered participants will be provided certificates.",
];

export const accommodation =
  "Comfortable accommodation at affordable rates will be available for participants in close proximity to the conference venue. Delegates are encouraged to make their accommodation requests during the registration process to ensure availability.";

export const formatFee = (n: number, region: Region) =>
  region === "international" ? `$${n}` : `₹${n.toLocaleString("en-IN")}`;

/* Registration form (on /registration/): the categories a delegate picks, the windows, and the payment portal. */

/** What the form offers; each maps to a row of the fee table above. */
export const registrationCategories = [
  { v: "ugpg", label: "UG / PG Student", row: "UG / PG Students" },
  { v: "faculty", label: "Faculty", row: "Faculty / PhD Scholars" },
  { v: "scholar", label: "Research Scholar", row: "Faculty / PhD Scholars" },
  { v: "industry", label: "Industry Representative", row: "Industry" },
  { v: "attendee", label: "Attendee", row: "Attendee" },
] as const;
export type RegistrationCategory = (typeof registrationCategories)[number]["v"];

export type LinkKey = "christ" | "early" | "regular";

/** When each registration window is open (dates inclusive, IST). */
export const registrationWindows: Record<LinkKey, { opens: string; closes: string }> = {
  christ: { opens: "2026-12-01", closes: "2027-01-30" },
  early: { opens: "2026-12-01", closes: "2027-01-15" },
  regular: { opens: "2026-12-01", closes: "2027-01-30" },
};

/**
 * Everyone pays on one portal, South Indian Bank FeeBook. It lists other CHRIST events too, so the
 * delegate must pick the conference's own entry from its "Select Category" list (see portalCategory).
 */
export const paymentPortal = { url: "https://feebook.southindianbank.com/FeeBookUser/org?id=323", name: "South Indian Bank FeeBook" };

const PORTAL_PREFIX = "Intl. Interdisc. Conf._BBA_";
const portalGroup: Record<Region, string> = { christ: "Christites", national: "Indian", international: "Foreign" };
const portalType: Record<RegistrationCategory, string> = { ugpg: "Students", faculty: "Faculty/PhD", scholar: "Faculty/PhD", industry: "Industry", attendee: "Attendee" };

/** The exact entry to choose on the portal, as it is spelled there; null where the category is not offered (CHRIST industry). */
export function portalCategory(region: Region, category: RegistrationCategory): string | null {
  if (region === "christ" && category === "industry") return null;
  return PORTAL_PREFIX + portalGroup[region] + "_" + portalType[category];
}

const istStart = (d: string) => new Date(d + "T00:00:00+05:30").getTime();
const istEnd = (d: string) => new Date(d + "T23:59:59+05:30").getTime();

/** Which link applies right now: "soon" before any opens, "closed" after. Non-CHRIST delegates get early bird while it runs. */
export function activeLink(christ: boolean, now = Date.now()): LinkKey | "soon" | "closed" {
  const open = (k: LinkKey) => now >= istStart(registrationWindows[k].opens) && now <= istEnd(registrationWindows[k].closes);
  const keys: LinkKey[] = christ ? ["christ"] : ["early", "regular"];
  const hit = keys.find(open);
  if (hit) return hit;
  return now < istStart(registrationWindows[keys[0]].opens) ? "soon" : "closed";
}

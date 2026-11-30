import { neon } from "@neondatabase/serverless";
import { INITIAL_LEADS, type LeadRecord, type NicheId } from "@/lib/niches";

export interface UpsertLeadInput {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  need: string;
  budget: string;
  preferredTime: string;
  score: "Hot" | "Warm" | "New";
  status: "Booked" | "Qualified" | "In Chat";
  niche: NicheId;
}

const DEFAULT_BUSINESS_INFO: Record<NicheId, string> = {
  real_estate:
    "Office: Business Bay, Dubai. Timings: Mon-Sat 9 AM - 8 PM GST. 2BR Apartments in Dubai Marina start at $420,000. Off-plan payment plans: 60/40. Private viewings available daily.",
  clinic:
    "Clinic: Mayfair, London. Timings: Mon-Fri 9 AM - 6 PM, Sat 10 AM - 3 PM GMT. Invisalign starts at £2,800 (0% finance available). Dental implants from £2,200. Free 15-min initial assessment.",
  agency:
    "Studio: New York & Remote. Timings: Mon-Fri 9 AM - 6 PM EST. Custom Next.js + AI Automation packages start at $2,500. Delivery time: 2-4 weeks. Free 15-min discovery call.",
};

const memoryLeads: LeadRecord[] = [...INITIAL_LEADS];
const memoryBusinessInfo: Record<NicheId, string> = { ...DEFAULT_BUSINESS_INFO };
let tableInitialized = false;

function getSql() {
  const url = process.env.DATABASE_URL;
  return url ? neon(url) : null;
}

async function ensureTable() {
  const sql = getSql();
  if (!sql || tableInitialized) return;
  await sql`
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      whatsapp TEXT NOT NULL DEFAULT '',
      need TEXT NOT NULL DEFAULT '',
      budget TEXT NOT NULL DEFAULT '',
      preferred_time TEXT NOT NULL DEFAULT '',
      score TEXT NOT NULL DEFAULT 'New',
      status TEXT NOT NULL DEFAULT 'In Chat',
      niche TEXT NOT NULL DEFAULT 'real_estate',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS whatsapp TEXT NOT NULL DEFAULT ''`;
  await sql`
    CREATE TABLE IF NOT EXISTS business_settings (
      niche TEXT PRIMARY KEY,
      info TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  tableInitialized = true;
}

export async function getBusinessInfo(
  niche: NicheId
): Promise<{ info: string; storage: "postgres" | "memory" }> {
  const sql = getSql();
  if (!sql) {
    return { info: memoryBusinessInfo[niche] || DEFAULT_BUSINESS_INFO[niche], storage: "memory" };
  }

  await ensureTable();
  const rows = await sql`SELECT info FROM business_settings WHERE niche = ${niche} LIMIT 1`;
  if (rows.length === 0 || !rows[0].info) {
    return { info: DEFAULT_BUSINESS_INFO[niche], storage: "postgres" };
  }
  return { info: String(rows[0].info), storage: "postgres" };
}

export async function saveBusinessInfo(
  niche: NicheId,
  info: string
): Promise<"postgres" | "memory"> {
  const sql = getSql();
  if (!sql) {
    memoryBusinessInfo[niche] = info;
    return "memory";
  }

  await ensureTable();
  await sql`
    INSERT INTO business_settings (niche, info, updated_at)
    VALUES (${niche}, ${info}, NOW())
    ON CONFLICT (niche) DO UPDATE SET
      info = EXCLUDED.info,
      updated_at = NOW()
  `;
  return "postgres";
}

export async function listLeads(): Promise<{ leads: LeadRecord[]; storage: "postgres" | "memory" }> {
  const sql = getSql();
  if (!sql) {
    return { leads: memoryLeads, storage: "memory" };
  }

  await ensureTable();
  const rows = await sql`
    SELECT id, name, email, whatsapp, need, budget, preferred_time, score, status, niche, created_at
    FROM leads
    ORDER BY updated_at DESC
    LIMIT 50
  `;

  if (rows.length === 0) {
    return { leads: INITIAL_LEADS, storage: "postgres" };
  }

  const leads: LeadRecord[] = rows.map((r) => ({
    id: String(r.id),
    name: String(r.name || "Website Visitor"),
    email: String(r.email || "Pending email..."),
    whatsapp: String(r.whatsapp || ""),
    need: String(r.need || "Inquiring..."),
    budget: String(r.budget || "TBD"),
    preferredTime: String(r.preferred_time || "Not scheduled yet"),
    score: (r.score as LeadRecord["score"]) || "New",
    status: (r.status as LeadRecord["status"]) || "In Chat",
    niche: (r.niche as NicheId) || "real_estate",
    createdAt: new Date(String(r.created_at)).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
  }));

  return { leads, storage: "postgres" };
}

export async function upsertLead(input: UpsertLeadInput): Promise<"postgres" | "memory"> {
  const sql = getSql();
  if (!sql) {
    const record: LeadRecord = {
      id: input.id,
      name: input.name || "Website Visitor",
      email: input.email || "Pending email...",
      whatsapp: input.whatsapp || "",
      need: input.need || "Inquiring...",
      budget: input.budget || "TBD",
      preferredTime: input.preferredTime || "Not scheduled yet",
      score: input.score,
      status: input.status,
      niche: input.niche,
      createdAt: "Just now",
    };
    const idx = memoryLeads.findIndex((l) => l.id === input.id);
    if (idx >= 0) {
      memoryLeads[idx] = record;
    } else {
      memoryLeads.unshift(record);
    }
    return "memory";
  }

  await ensureTable();
  await sql`
    INSERT INTO leads (id, name, email, whatsapp, need, budget, preferred_time, score, status, niche, updated_at)
    VALUES (
      ${input.id},
      ${input.name || "Website Visitor"},
      ${input.email || "Pending email..."},
      ${input.whatsapp || ""},
      ${input.need || "Inquiring..."},
      ${input.budget || "TBD"},
      ${input.preferredTime || "Not scheduled yet"},
      ${input.score},
      ${input.status},
      ${input.niche},
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      whatsapp = EXCLUDED.whatsapp,
      need = EXCLUDED.need,
      budget = EXCLUDED.budget,
      preferred_time = EXCLUDED.preferred_time,
      score = EXCLUDED.score,
      status = EXCLUDED.status,
      niche = EXCLUDED.niche,
      updated_at = NOW()
  `;
  return "postgres";
}
